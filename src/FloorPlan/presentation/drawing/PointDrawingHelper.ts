/**
 * PointDrawingHelper.ts
 * Dùng cho: Room (point mode - vẽ polygon)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

// Constants
const SNAP_THRESHOLD = 20; // Default snap threshold in pixels
const WALL_SNAP_THRESHOLD = 0.4; // Wall snap threshold in meters (local coordinates)

// Type definitions
export interface WallSegment {
  start: Point;
  end: Point;
}

export interface PointConfig {
  minPoints?: number;
  eventName: string;
  createDataCallback: (points: Point[]) => any;
  getSnapPoints?: () => Point[];
  snapThreshold?: number;
  autoDisable?: boolean;
  /**
   * Returns a list of existing wall segments (start + end in floorPlanGroup local coords / meters).
   * When the cursor is within WALL_SNAP_THRESHOLD (0.4m) of any segment line, snap to the
   * nearest point on that segment instead of snapping to the grid.
   */
  getWallSegments?: () => WallSegment[];
}

export class PointDrawingHelper extends BaseDrawingHelper {
  private points: Point[] = [];
  private previewShape: Konva.Line | null = null;
  private pointShapes: Konva.Circle[] = [];
  private snapShape: Konva.Circle | null = null;
  private config: PointConfig | null = null;

  enable(config: PointConfig): void {
    this.isEnabled = true;
    this.config = config;
    this.points = [];

    this.setCursor('crosshair');
    this.setupListeners();
  }

  disable(): void {
    this.isEnabled = false;
    this.config = null;
    this.points = [];

    this.clearPreview();
    this.restoreCursor();
    this.removeListeners();
  }

  private setupListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('contextmenu', this.handleContextMenu);
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
    this.stage.off('contextmenu', this.handleContextMenu);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;

    // Only handle left mouse button (button 0)
    if (e.evt.button !== 0) return;

    this.stopEvent(e);
    let pos = this.getCanvasPosition(e.evt);
    let isSnappedToPoint = false;

    // WALL SNAP PRIORITY: Snap to existing wall line (within 0.4m)
    // If also near a grid point, snap the cursor to grid first, then re-project onto the segment
    // so the final point is both on the wall and grid-aligned.
    if (this.config?.getWallSegments) {
      const wallSegments = this.config.getWallSegments();
      const wallSnap = this.findNearestSegmentSnap(
        pos,
        wallSegments,
        WALL_SNAP_THRESHOLD
      );
      if (wallSnap) {
        // Try to align along the wall by grid-snapping the cursor and re-projecting
        if (this.snapHandler && this.snapHandler.canSnap()) {
          const gridSnappedPos = this.snapHandler.applySnapWithConversion(pos);
          const gridOnWall = this.projectPointOntoSegment(
            gridSnappedPos,
            wallSnap.segment
          );
          if (gridOnWall) {
            pos = gridOnWall;
          } else {
            pos = wallSnap.point;
          }
        } else {
          pos = wallSnap.point;
        }
        isSnappedToPoint = true;
      }
    }

    // Apply snap to specific points first (priority)
    if (!isSnappedToPoint && this.config?.getSnapPoints) {
      const snapPoints = this.config.getSnapPoints();
      if (this.points.length > 0) {
        snapPoints.push(this.points[0]);
      }

      const threshold =
        (this.config.snapThreshold || SNAP_THRESHOLD) / this.scale;
      const snapped = this.findNearestPoint(pos, snapPoints, threshold);
      if (snapped) {
        pos = snapped;
        isSnappedToPoint = true;
      }

      // Strict Mode: Only allow if snapped to point OR grid
      if (!isSnappedToPoint) {
        // Try snap to grid as fallback
        if (this.snapHandler && this.snapHandler.canSnap()) {
          pos = this.snapHandler.applySnapWithConversion(pos);
          // Allow click after grid snap
        } else {
          // No snap available, don't allow click in strict mode
          return;
        }
      }
    } else if (!isSnappedToPoint) {
      // No snapPoints config, just snap to grid if available
      if (this.snapHandler && this.snapHandler.canSnap()) {
        pos = this.snapHandler.applySnapWithConversion(pos);
      }
    }

    this.addPoint(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    let pos = this.getCanvasPosition(e.evt);
    let isSnappedToPoint = false;

    // WALL SNAP PRIORITY: Snap to nearest point on existing wall lines (within 0.4m).
    // Grid snap is also applied along the wall direction so the point is both
    // constrained to the wall and grid-aligned.
    if (this.config?.getWallSegments) {
      const wallSegments = this.config.getWallSegments();
      const wallSnap = this.findNearestSegmentSnap(
        pos,
        wallSegments,
        WALL_SNAP_THRESHOLD
      );
      if (wallSnap) {
        if (this.snapHandler && this.snapHandler.canSnap()) {
          // Grid-snap the raw cursor, then re-project the grid point onto the wall segment
          // so the snapped position is both grid-aligned and on the wall.
          const gridSnappedPos = this.snapHandler.applySnapWithConversion(pos);
          const gridOnWall = this.projectPointOntoSegment(
            gridSnappedPos,
            wallSnap.segment
          );
          pos = gridOnWall ?? wallSnap.point;
        } else {
          pos = wallSnap.point;
        }
        isSnappedToPoint = true;
        this.showSnapIndicator(pos);
      }
    }

    // SNAP LOGIC 1: Snap to specific points (wall nodes, room nodes) - priority
    if (!isSnappedToPoint && this.config?.getSnapPoints) {
      const snapPoints = this.config.getSnapPoints();
      // Also add the start point to snap list (to close loop)
      if (this.points.length > 0) {
        snapPoints.push(this.points[0]);
      }

      const threshold =
        (this.config.snapThreshold || SNAP_THRESHOLD) / this.scale;
      const snapped = this.findNearestPoint(pos, snapPoints, threshold);

      if (snapped) {
        pos = snapped;
        isSnappedToPoint = true;
        this.showSnapIndicator(pos);
      }
    }

    // SNAP LOGIC 2: Snap to grid (if not snapped to point and snapHandler is available)
    if (!isSnappedToPoint && this.snapHandler && this.snapHandler.canSnap()) {
      pos = this.snapHandler.applySnapWithConversion(pos);
      this.showSnapIndicator(pos);
    } else if (!isSnappedToPoint) {
      this.hideSnapIndicator();
    }

    if (this.points.length === 0) return;

    const minPoints = this.config?.minPoints || 3;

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
    const minPoints = this.config?.minPoints || 3;

    // Check Close Loop (if we have at least 1 point)
    if (this.points.length > 0) {
      const first = this.points[0];
      // Check if snapped to start point (distance check)
      const dist = Math.sqrt(
        Math.pow(pos.x - first.x, 2) + Math.pow(pos.y - first.y, 2)
      );

      // Use a small epsilon since points might be exact reference or calculated values
      if (dist < 0.001) {
        if (this.points.length >= minPoints) {
          this.completePolygon();
        }
        return; // Don't add start point again
      }
    }

    this.points.push(pos);

    // Add point marker
    // const pointCircle = new Konva.Circle({
    //   x: pos.x,
    //   y: pos.y,
    //   radius: 6 / this.scale,
    //   fill: '#ef4444',
    //   stroke: '#fff',
    //   strokeWidth: 1 / this.scale,
    //   listening: false,
    // });

    // this.drawGroup.add(pointCircle);
    // this.pointShapes.push(pointCircle);

    // Wall Autocomplete Logic (minPoints=2)
    if (minPoints === 2 && this.points.length >= minPoints) {
      this.completePolygon();
      return;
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

    if (this.config?.autoDisable) {
      this.disable();
    }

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

    // Clear snap indicator
    if (this.snapShape) {
      this.snapShape.destroy();
      this.snapShape = null;
    }
  }

  /**
   * Finds the nearest point on any wall segment within `threshold` meters.
   * Returns both the snapped point and the matched segment so the caller can
   * re-project a grid-snapped cursor back onto the same segment.
   */
  private findNearestSegmentSnap(
    target: Point,
    segments: WallSegment[],
    threshold: number
  ): { point: Point; segment: WallSegment } | null {
    let best: { point: Point; segment: WallSegment } | null = null;
    let minDist = threshold; // Only accept within threshold

    for (const seg of segments) {
      const { start, end } = seg;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const lenSq = dx * dx + dy * dy;

      let closestX: number;
      let closestY: number;

      if (lenSq === 0) {
        // Degenerate segment — treat as point
        closestX = start.x;
        closestY = start.y;
      } else {
        // Clamp projection parameter to [0, 1]
        const t = Math.max(
          0,
          Math.min(
            1,
            ((target.x - start.x) * dx + (target.y - start.y) * dy) / lenSq
          )
        );
        closestX = start.x + t * dx;
        closestY = start.y + t * dy;
      }

      const dist = Math.sqrt(
        Math.pow(target.x - closestX, 2) + Math.pow(target.y - closestY, 2)
      );

      if (dist < minDist) {
        minDist = dist;
        best = { point: { x: closestX, y: closestY }, segment: seg };
      }
    }

    return best;
  }

  /**
   * Projects `point` onto `segment`, clamped to the segment endpoints.
   * Returns the projected point, or null if the segment is degenerate.
   */
  private projectPointOntoSegment(
    point: Point,
    segment: WallSegment
  ): Point | null {
    const { start, end } = segment;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;

    if (lenSq === 0) return null;

    const t = Math.max(
      0,
      Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lenSq)
    );

    return { x: start.x + t * dx, y: start.y + t * dy };
  }

  private findNearestPoint(
    target: Point,
    points: Point[],
    threshold: number
  ): Point | null {
    let nearest: Point | null = null;
    let minDist = Infinity;

    for (const p of points) {
      const dist = Math.sqrt(
        Math.pow(target.x - p.x, 2) + Math.pow(target.y - p.y, 2)
      );
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    }

    if (minDist <= threshold) {
      return nearest;
    }
    return null;
  }

  private showSnapIndicator(pos: Point): void {
    if (!this.snapShape) {
      this.snapShape = new Konva.Circle({
        radius: 5 / this.scale,
        stroke: '#E0115F',
        strokeWidth: 2 / this.scale,
        fill: 'transparent',
        listening: false,
      });
      this.drawGroup.add(this.snapShape);
    }
    this.snapShape.position({ x: pos.x, y: pos.y });
    this.snapShape.visible(true);
    this.layer.batchDraw();
  }

  private hideSnapIndicator(): void {
    if (this.snapShape) {
      this.snapShape.visible(false);
      this.layer.batchDraw();
    }
  }
}
