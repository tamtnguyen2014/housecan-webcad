/**
 * PointDrawingHelper.ts
 * Dùng cho: Room (point mode - vẽ polygon)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

// Type definitions
export interface PointConfig {
  minPoints?: number;
  eventName: string;
  createDataCallback: (points: Point[]) => any;
  isOrtho?: boolean;
}

export class PointDrawingHelper extends BaseDrawingHelper {
  private points: Point[] = [];
  private previewShape: Konva.Line | null = null;
  private pointShapes: Konva.Circle[] = [];
  private config: PointConfig | null = null;
  private cursorShapes: Konva.Shape[] = []; // Custom cursor shapes (crosshair)

  enable(config: PointConfig): void {
    this.isEnabled = true;
    this.config = config;
    this.points = [];

    this.points = [];

    // Hide system cursor, use custom cursor
    this.setCursor('none');
    this.setupListeners();
  }

  disable(): void {
    this.isEnabled = false;
    this.config = null;
    this.points = [];

    this.clearPreview();
    this.clearCustomCursor();
    this.restoreCursor();
    this.removeListeners();
  }

  private setupListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('contextmenu', this.handleContextMenu);
    this.stage.content.addEventListener('contextmenu', this.preventDefaultMenu);
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
    this.stage.off('contextmenu', this.handleContextMenu);
    this.stage.content.removeEventListener(
      'contextmenu',
      this.preventDefaultMenu
    );
  }

  // Helper to prevent system context menu
  private preventDefaultMenu = (e: Event) => {
    e.preventDefault();
  };

  // Strict Ortho (Original behavior)
  // Always snaps to X or Y axis based on larger delta
  private getSmartOrthoPosition(currentPos: Point, lastPoint: Point): Point {
    const dx = Math.abs(currentPos.x - lastPoint.x);
    const dy = Math.abs(currentPos.y - lastPoint.y);

    // Snap to the axis with the larger delta
    if (dx > dy) {
      return { x: currentPos.x, y: lastPoint.y };
    } else {
      return { x: lastPoint.x, y: currentPos.y };
    }
  }

  // Calculate snap position to align with start point (p0)
  // Ensures perpendicular or collinear closing relative to first segment (p0-p1)
  private getClosingGuideSnap(
    currentPos: Point,
    p0: Point,
    p1: Point
  ): Point | null {
    const dx = currentPos.x - p0.x;
    const dy = currentPos.y - p0.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < 1e-6) return null;

    // Vector of first segment
    const v1 = { x: p1.x - p0.x, y: p1.y - p0.y };
    const angle1 = Math.atan2(v1.y, v1.x); // radians

    // Vector from p0 to current mouse position
    const angleCurrent = Math.atan2(dy, dx); // radians

    // Difference in angles
    let angleDiff = ((angleCurrent - angle1) * 180) / Math.PI;
    // Normalize to -180 to 180
    while (angleDiff > 180) angleDiff -= 360;
    while (angleDiff < -180) angleDiff += 360;

    // We want angleDiff to be close to 0, 90, 180, -90
    const TOLERANCE = 5;

    // Check 0 or 180 (Collinear)
    const isCollinear =
      Math.abs(angleDiff) <= TOLERANCE ||
      Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE;

    // Check 90 or -90 (Perpendicular)
    const isPerpendicular = Math.abs(Math.abs(angleDiff) - 90) <= TOLERANCE;

    if (isCollinear || isPerpendicular) {
      // Find the closest point on the ideal line
      // Which ideal line? The one defined by p0 and the target angle.

      // Let's project currentPos onto the lines defined by p0 and standard orthogonal axes relative to v1.
      // But simplifying:
      // If we are close to perpendicular/collinear alignment relative to p0-p1,
      // we snap to the line passing through p0 with that alignment.

      // Calculate projected point:
      // We want to snap 'currentPos' to a line passing through p0 with specific angle.
      // Which angle?
      let targetAngle = angle1; // default collinear 0
      if (Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE)
        targetAngle = angle1 + Math.PI;
      else if (Math.abs(angleDiff - 90) <= TOLERANCE)
        targetAngle = angle1 + Math.PI / 2;
      else if (Math.abs(angleDiff + 90) <= TOLERANCE)
        targetAngle = angle1 - Math.PI / 2;

      // Now we have targetAngle. Snap currentPos to the line (p0, targetAngle)
      // Line equation: P = p0 + t * (cos(targetAngle), sin(targetAngle))
      // Vector V = (cos, sin)
      // Vector P0_M = currentPos - p0
      // t = dot(P0_M, V)

      const vx = Math.cos(targetAngle);
      const vy = Math.sin(targetAngle);

      const t = dx * vx + dy * vy;

      return {
        x: p0.x + t * vx,
        y: p0.y + t * vy,
      };
    }

    return null;
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;

    // Only handle left mouse button (button 0)
    if (e.evt.button !== 0) return;

    this.stopEvent(e);
    let pos = this.getCanvasPosition(e.evt);

    // Apply ortho constraint if enabled and there are previous points
    if (this.config?.isOrtho && this.points.length > 0) {
      const lastPoint = this.points[this.points.length - 1];
      pos = this.getSmartOrthoPosition(pos, lastPoint);

      // Also apply guide snap logic on click to ensure what you see is what you get
      if (this.points.length >= 2) {
        const guideSnap = this.getClosingGuideSnap(
          pos,
          this.points[0],
          this.points[1]
        );
        if (guideSnap) {
          pos = guideSnap;
        }
      }
    }

    this.addPoint(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    let pos = this.getCanvasPosition(e.evt);
    const minPoints = this.config?.minPoints || 3;

    // 1. Calculate Smart Ortho (relative to last point)
    // Only applies if user attempts to move ~90 degrees (+-5) relative to axes
    let smartPos = pos;
    if (this.config?.isOrtho && this.points.length > 0) {
      const lastPoint = this.points[this.points.length - 1];
      smartPos = this.getSmartOrthoPosition(pos, lastPoint);
    }

    // 2. Check Guide Snap (relative to p0)
    // Prioritize this if valid, as it helps closing the polygon correctly
    if (this.config?.isOrtho && this.points.length >= 2) {
      const guideSnap = this.getClosingGuideSnap(
        pos,
        this.points[0],
        this.points[1]
      );
      if (guideSnap) {
        // If guide snap is found, use it.
        // Note: Guide snap makes the vector (pn-p0) valid.
        // But we should also check if (pn-lastPoint) is somewhat valid strictly speaking?
        // For now, prioritize closing correctness (p0 alignment) over local segment orthogonality,
        // because closing is the hardest part.
        smartPos = guideSnap;
      }
    }

    pos = smartPos;

    // Always update custom cursor to snapped position
    this.updateCustomCursor(pos);

    if (this.points.length === 0) return;

    // Preview luôn hiển thị khi di chuyển chuột (trừ khi đã complete)
    // Với wall (minPoints=2): sẽ tự động complete khi đủ 2 điểm nên không cần preview sau đó
    // Với room/polygon (minPoints>=3): preview luôn hiển thị để user thấy polygon sẽ như thế nào
    if (minPoints === 2 && this.points.length >= minPoints) {
      // Wall mode: không preview nếu đã đủ điểm (vì sẽ tự động complete)
      return;
    }

    // Room/polygon mode: luôn preview
    this.updatePreviewLine(pos);
  };

  handleMouseUp? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not needed
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not used
  };

  handleContextMenu = (e: Konva.KonvaEventObject<PointerEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    e.evt.preventDefault();

    const minPoints = this.config.minPoints || 3;

    if (this.points.length >= minPoints) {
      this.completePolygon();
    }
  };

  private addPoint(pos: Point): void {
    this.points.push(pos);

    // Add point marker
    const pointCircle = new Konva.Circle({
      x: pos.x,
      y: pos.y,
      radius: 6 / this.scale,
      fill: '#ef4444',
      stroke: '#fff',
      strokeWidth: 1 / this.scale,
      listening: false,
    });

    this.drawGroup.add(pointCircle);
    this.pointShapes.push(pointCircle);

    const minPoints = this.config?.minPoints || 3;

    // CHỈ tự động complete cho wall (minPoints = 2)
    // Room và các polygon khác (minPoints >= 3) vẫn cần context menu để complete
    if (minPoints === 2 && this.points.length >= minPoints) {
      // Wall mode: tự động complete khi có đủ 2 điểm
      this.completePolygon();
      return;
    }

    // Room/polygon mode: KHÔNG tự động complete, chờ context menu

    // Update preview line (nếu chưa đủ điểm)
    if (this.points.length >= 1) {
      // Preview sẽ được update trong handleMouseMove
    }

    this.layer.batchDraw();
  }

  private updatePreviewLine(currentPos: Point): void {
    if (this.points.length === 0) return;

    const minPoints = this.config?.minPoints || 3;
    const previewPoints = [...this.points, currentPos];

    // Nếu minPoints = 2 (wall mode), chỉ vẽ line từ điểm đầu đến chuột (không closed)
    // Nếu minPoints > 2 (polygon mode), vẽ polygon với closed = true
    const isLineMode = minPoints === 2;

    if (this.previewShape) {
      this.previewShape.destroy();
    }

    this.previewShape = new Konva.Line({
      points: previewPoints.flatMap((p) => [p.x, p.y]),
      stroke: isLineMode ? '#4ade80' : '#4ade80',
      strokeWidth: isLineMode ? 0.2 : 0.1,
      dash: isLineMode ? [0.1, 0.05] : [0.1, 0.05],
      fill: isLineMode ? undefined : 'rgba(74, 222, 128, 0.1)',
      listening: false,
      closed: !isLineMode, // Không closed cho line mode (wall)
    });

    this.drawGroup.add(this.previewShape);
    this.layer.batchDraw();
  }

  private completePolygon(): void {
    if (!this.config || this.points.length < (this.config.minPoints || 3))
      return;

    // VALIDATION: Check closing angle for Ortho Polygon mode
    if (this.config.isOrtho && this.points.length >= 3) {
      const p0 = this.points[0];
      const p1 = this.points[1];
      const pn = this.points[this.points.length - 1];

      // Vector outgoing from p0 to p1 (First segment direction)
      const v1 = { x: p1.x - p0.x, y: p1.y - p0.y };
      // Vector outgoing from p0 to pn (Closing segment direction reversed)
      // Or vector from pn to p0 (Closing direction)
      // Let's check alignment of the segments meeting at p0.
      // Segment 1: p0-p1. Segment n: pn-p0.
      // Vector A = p1 - p0
      // Vector B = pn - p0
      const A = { x: p1.x - p0.x, y: p1.y - p0.y };
      const B = { x: pn.x - p0.x, y: pn.y - p0.y };

      // Consider small epsilon for float comparison
      const EPSILON = 1e-3;

      const dotProd = A.x * B.x + A.y * B.y;
      const crossProd = A.x * B.y - A.y * B.x;

      // Condition 1: Perpendicular (90 degrees). Dot product should be 0.
      const isPerpendicular = Math.abs(dotProd) < EPSILON;

      // Condition 2: Collinear (0 or 180 degrees). Cross product should be 0.
      const isCollinear = Math.abs(crossProd) < EPSILON;

      console.log('[PointDrawingHelper] Check closing geometry:', {
        p0,
        p1,
        pn,
        v1: A,
        v2: B,
        dotProd,
        crossProd,
        isPerpendicular,
        isCollinear,
      });

      if (!isPerpendicular && !isCollinear) {
        console.warn(
          '[PointDrawingHelper] Cannot complete: Closing segment must be 90 or 180 degrees to the first segment.'
        );
        // Optional: Provide visual feedback (e.g. flash cursor red)
        return;
      }
    }

    const elementData = this.config.createDataCallback(this.points);

    this.eventBus.emit(this.config.eventName, {
      element: elementData,
      elementType: this.config,
    });

    // Clear state
    this.points = [];
    this.clearPreview();
  }

  private clearPreview(): void {
    // Clear point markers
    this.pointShapes.forEach((circle) => circle.destroy());
    this.pointShapes = [];

    // Clear preview line
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
    }
  }

  private updateCustomCursor(pos: Point): void {
    // Clear old cursor
    this.clearCustomCursor();

    const size = 15 / this.scale; // Size in local units

    // Draw Crosshair (Plus sign)
    const hLine = new Konva.Line({
      points: [pos.x - size, pos.y, pos.x + size, pos.y],
      stroke: '#000000',
      strokeWidth: 2 / this.scale,
      listening: false,
    });

    const vLine = new Konva.Line({
      points: [pos.x, pos.y - size, pos.x, pos.y + size],
      stroke: '#000000',
      strokeWidth: 2 / this.scale,
      listening: false,
    });

    // Add white outline for visibility
    const hLineBg = new Konva.Line({
      points: [pos.x - size, pos.y, pos.x + size, pos.y],
      stroke: '#ffffff',
      strokeWidth: 4 / this.scale,
      listening: false,
    });

    const vLineBg = new Konva.Line({
      points: [pos.x, pos.y - size, pos.x, pos.y + size],
      stroke: '#ffffff',
      strokeWidth: 4 / this.scale,
      listening: false,
    });

    this.drawGroup.add(hLineBg);
    this.drawGroup.add(vLineBg);
    this.drawGroup.add(hLine);
    this.drawGroup.add(vLine);

    this.cursorShapes.push(hLineBg, vLineBg, hLine, vLine);
    this.layer.batchDraw();
  }

  private clearCustomCursor(): void {
    this.cursorShapes.forEach((shape) => shape.destroy());
    this.cursorShapes = [];
  }
}
