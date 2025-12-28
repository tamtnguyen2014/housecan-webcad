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
    this.stage.content.removeEventListener('contextmenu', this.preventDefaultMenu);
  }

  // Helper to prevent system context menu
  private preventDefaultMenu = (e: Event) => {
    e.preventDefault();
  };

  private getOrthoPosition(currentPos: Point, lastPoint: Point): Point {
    const dx = Math.abs(currentPos.x - lastPoint.x);
    const dy = Math.abs(currentPos.y - lastPoint.y);

    // Snap to the axis with the larger delta
    if (dx > dy) {
      return { x: currentPos.x, y: lastPoint.y };
    } else {
      return { x: lastPoint.x, y: currentPos.y };
    }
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
      pos = this.getOrthoPosition(pos, lastPoint);
    }

    this.addPoint(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    let pos = this.getCanvasPosition(e.evt);
    const minPoints = this.config?.minPoints || 3;

    // Apply ortho constraint if enabled
    if (this.config?.isOrtho && this.points.length > 0) {
      const lastPoint = this.points[this.points.length - 1];
      pos = this.getOrthoPosition(pos, lastPoint);
    }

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
    this.cursorShapes.forEach(shape => shape.destroy());
    this.cursorShapes = [];
  }
}
