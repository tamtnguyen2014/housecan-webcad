/**
 * PointDrawingHelper.ts
 * Dùng cho: Room (point mode - vẽ polygon)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

// Constants
const SNAP_THRESHOLD = 10; // Balanced snap threshold in pixels
const WALL_SNAP_THRESHOLD = 0.1; // Balanced wall snap threshold in meters (local coordinates)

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

  private hRefLine: Konva.Line | null = null;
  private vRefLine: Konva.Line | null = null;
  private hSourceDot: Konva.Circle | null = null;
  private vSourceDot: Konva.Circle | null = null;

  enable(config: PointConfig): void {
    this.disable();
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
    this.hideReferenceLines();
    this.hideSnapIndicator();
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

    // Use the advanced snapping logic
    const snapResult = this.applyAdvancedSnap(pos);
    pos = snapResult.pos;

    this.addPoint(pos);
    this.hideReferenceLines();
    this.hideSnapIndicator();
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    let pos = this.getCanvasPosition(e.evt);

    // Use the advanced snapping logic
    const snapResult = this.applyAdvancedSnap(pos);
    pos = snapResult.pos;

    // Show snap indicator if we are snapped to something meaningful
    if (snapResult.isSnapped) {
      this.showSnapIndicator(pos);
    } else {
      this.hideSnapIndicator();
    }

    // Show reference lines if axis snapped
    this.drawReferenceLines(
      snapResult.snapX,
      snapResult.snapY,
      snapResult.sourceX,
      snapResult.sourceY
    );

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

    this.hideReferenceLines();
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

  /**
   * Complex snap calculation prioritizing:
   * 1. Specific Snap Points (Nodes)
   * 2. Wall Segments
   * 3. Axis Alignment (Horizontal/Vertical) from Point i-1
   * 4. Grid Snap
   */
  private applyAdvancedSnap(pos: Point): {
    pos: Point;
    isSnapped: boolean;
    snapX: number | null;
    snapY: number | null;
    sourceX?: Point | null;
    sourceY?: Point | null;
  } {
    let finalPos = { ...pos };
    let isSnapped = false;
    let snapX: number | null = null;
    let snapY: number | null = null;
    let sourceX: Point | null = null;
    let sourceY: Point | null = null;

    const stageScale = this.stage.scaleX() || 1;
    const AXIS_THRESHOLD = SNAP_THRESHOLD / (this.scale * stageScale);
    const INTERSECTION_THRESHOLD = 20 / (this.scale * stageScale);

    const hasSnapHandler = !!(this.snapHandler && this.snapHandler.canSnap());

    // PRIORITY 1: Snap to specific points (nodes)
    if (this.config?.getSnapPoints) {
      const snapPoints = this.config.getSnapPoints();
      if (this.points.length > 0) {
        snapPoints.push(this.points[0]);
      }

      const threshold =
        (this.config.snapThreshold || SNAP_THRESHOLD) / this.scale;
      const pointSnap = this.findNearestPoint(pos, snapPoints, threshold);

      if (pointSnap) {
        return {
          pos: pointSnap,
          isSnapped: true,
          snapX: null,
          snapY: null,
        };
      }
    }

    // Detect Axes
    const axisCandidates = [...this.points];
    if (this.config?.getSnapPoints) {
      axisCandidates.push(...this.config.getSnapPoints());
    }

    for (const p of axisCandidates) {
      const dx = Math.abs(pos.x - p.x);
      const dy = Math.abs(pos.y - p.y);

      if (snapX === null && dx < AXIS_THRESHOLD) {
        snapX = p.x;
        sourceX = p;
      }
      if (snapY === null && dy < AXIS_THRESHOLD) {
        snapY = p.y;
        sourceY = p;
      }

      if (snapX !== null && snapY !== null) break;
    }

    // Detect Walls
    let wallSnapData: { point: Point; segment: WallSegment } | null = null;
    if (this.config?.getWallSegments) {
      wallSnapData = this.findNearestSegmentSnap(
        pos,
        this.config.getWallSegments(),
        WALL_SNAP_THRESHOLD
      );
    }

    const gridSnappedMouse = hasSnapHandler
      ? (this.snapHandler.applySnapWithConversion(pos) as Point)
      : pos;

    if (wallSnapData) {
      isSnapped = true;
      const { segment: wallSeg } = wallSnapData;

      let axisIntersection: Point | null = null;
      if (snapX !== null) {
        axisIntersection = this.intersectWallWithVerticalLine(wallSeg, snapX);
      }
      if (!axisIntersection && snapY !== null) {
        axisIntersection = this.intersectWallWithHorizontalLine(wallSeg, snapY);
      }

      if (axisIntersection) {
        const dist = Math.sqrt(
          Math.pow(axisIntersection.x - pos.x, 2) +
            Math.pow(axisIntersection.y - pos.y, 2)
        );
        if (dist > INTERSECTION_THRESHOLD) {
          axisIntersection = null;
        }
      }

      if (axisIntersection) {
        finalPos = axisIntersection;
      } else {
        const projected = this.projectPointOntoSegment(
          gridSnappedMouse,
          wallSeg
        );
        finalPos = projected ?? wallSnapData.point;
        snapX = null;
        snapY = null;
      }
    } else if (snapX !== null && snapY !== null) {
      // Intersection of two reference lines is a HARD SNAP
      isSnapped = true;
      finalPos = { x: snapX, y: snapY };
    } else if (snapX !== null) {
      isSnapped = false; // Single axis alignment is PASSIVE
      finalPos = { x: snapX, y: gridSnappedMouse.y };
    } else if (snapY !== null) {
      isSnapped = false; // Single axis alignment is PASSIVE
      finalPos = { x: gridSnappedMouse.x, y: snapY };
    } else if (hasSnapHandler) {
      finalPos = gridSnappedMouse;
      isSnapped = true;
    }

    return { pos: finalPos, isSnapped, snapX, snapY, sourceX, sourceY };
  }

  private intersectWallWithVerticalLine(
    seg: WallSegment,
    x: number
  ): Point | null {
    const minX = Math.min(seg.start.x, seg.end.x);
    const maxX = Math.max(seg.start.x, seg.end.x);
    if (x < minX - 0.001 || x > maxX + 0.001) return null;

    const dx = seg.end.x - seg.start.x;
    if (Math.abs(dx) < 0.0001) return null; // Parallel to Y axis

    const dy = seg.end.y - seg.start.y;
    const t = (x - seg.start.x) / dx;
    return { x: x, y: seg.start.y + t * dy };
  }

  private intersectWallWithHorizontalLine(
    seg: WallSegment,
    y: number
  ): Point | null {
    const minY = Math.min(seg.start.y, seg.end.y);
    const maxY = Math.max(seg.start.y, seg.end.y);
    if (y < minY - 0.001 || y > maxY + 0.001) return null;

    const dy = seg.end.y - seg.start.y;
    if (Math.abs(dy) < 0.0001) return null; // Parallel to X axis

    const dx = seg.end.x - seg.start.x;
    const t = (y - seg.start.y) / dy;
    return { x: seg.start.x + t * dx, y: y };
  }

  private drawReferenceLines(
    snapX: number | null,
    snapY: number | null,
    sourceX?: Point | null,
    sourceY?: Point | null
  ): void {
    const stageScale = this.stage.scaleX() || 1;
    const lineStrokeWidth = 1 / (this.scale * stageScale);
    const lineDash = [
      4 / (this.scale * stageScale),
      4 / (this.scale * stageScale),
    ];
    const dotRadius = 4 / (this.scale * stageScale);

    if (!this.hRefLine) {
      this.hRefLine = new Konva.Line({
        stroke: '#4ade80',
        strokeWidth: lineStrokeWidth,
        dash: lineDash,
        listening: false,
        visible: false,
      });
      this.drawGroup.add(this.hRefLine);
    } else {
      this.hRefLine.strokeWidth(lineStrokeWidth);
      this.hRefLine.dash(lineDash);
    }

    if (!this.vRefLine) {
      this.vRefLine = new Konva.Line({
        stroke: '#4ade80',
        strokeWidth: lineStrokeWidth,
        dash: lineDash,
        listening: false,
        visible: false,
      });
      this.drawGroup.add(this.vRefLine);
    } else {
      this.vRefLine.strokeWidth(lineStrokeWidth);
      this.vRefLine.dash(lineDash);
    }

    // Source Dots (Debug Highlight)
    if (!this.hSourceDot) {
      this.hSourceDot = new Konva.Circle({
        radius: dotRadius,
        fill: '#fb923c', // Orange-400
        listening: false,
        visible: false,
      });
      this.drawGroup.add(this.hSourceDot);
    } else {
      this.hSourceDot.radius(dotRadius);
    }

    if (!this.vSourceDot) {
      this.vSourceDot = new Konva.Circle({
        radius: dotRadius,
        fill: '#fb923c', // Orange-400
        listening: false,
        visible: false,
      });
      this.drawGroup.add(this.vSourceDot);
    } else {
      this.vSourceDot.radius(dotRadius);
    }

    if (snapX !== null) {
      this.vRefLine.points([snapX, -10000, snapX, 10000]);
      this.vRefLine.visible(true);
      if (sourceX) {
        this.vSourceDot.position({ x: sourceX.x, y: sourceX.y });
        this.vSourceDot.visible(true);
      } else {
        this.vSourceDot.visible(false);
      }
    } else {
      this.vRefLine.visible(false);
      this.vSourceDot.visible(false);
    }

    if (snapY !== null) {
      this.hRefLine.points([-10000, snapY, 10000, snapY]);
      this.hRefLine.visible(true);
      if (sourceY) {
        this.hSourceDot.position({ x: sourceY.x, y: sourceY.y });
        this.hSourceDot.visible(true);
      } else {
        this.hSourceDot.visible(false);
      }
    } else {
      this.hRefLine.visible(false);
      this.hSourceDot.visible(false);
    }

    this.layer.batchDraw();
  }

  private hideReferenceLines(): void {
    if (this.hRefLine) this.hRefLine.visible(false);
    if (this.vRefLine) this.vRefLine.visible(false);
    if (this.hSourceDot) this.hSourceDot.visible(false);
    if (this.vSourceDot) this.vSourceDot.visible(false);
    this.layer.batchDraw();
  }
}
