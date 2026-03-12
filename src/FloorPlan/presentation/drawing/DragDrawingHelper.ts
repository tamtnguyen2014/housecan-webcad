/**
 * DragDrawingHelper.ts
 * Dùng cho: Room (drag mode - vẽ rectangle)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import { GridHelper } from '../helpers/GridHelper';
import Konva from 'konva';

// Constants
const SNAP_THRESHOLD = 10; // Balanced snap threshold in pixels
const WALL_SNAP_THRESHOLD = 0.1; // Balanced wall snap threshold in meters (local coordinates)

// Type definitions
export interface WallSegment {
  start: Point;
  end: Point;
}

export interface DragConfig {
  minWidth?: number;
  minHeight?: number;
  eventName: string;
  createDataCallback: (points: { startPos: Point; endPos: Point }) => any;
  forceSquarePreview?: boolean;
  getSnapPoints?: () => Point[];
  getWallSegments?: () => { start: Point; end: Point }[];
}

export class DragDrawingHelper extends BaseDrawingHelper {
  private previewRect: Konva.Rect | null = null;
  private config: DragConfig | null = null;
  private startPoint: Point | null = null;

  private snapShape: Konva.Circle | null = null;
  private hRefLine: Konva.Line | null = null;
  private vRefLine: Konva.Line | null = null;
  private hSourceDot: Konva.Circle | null = null;
  private vSourceDot: Konva.Circle | null = null;

  enable(config: DragConfig): void {
    this.disable();
    this.isEnabled = true;
    this.config = config;

    this.setCursor('crosshair');
    this.setupListeners();
  }

  disable(): void {
    this.isEnabled = false;
    this.config = null;
    this.startPoint = null;

    this.clearPreview();
    this.hideReferenceLines();
    this.updateSnapShape({ x: 0, y: 0 }, false);
    this.restoreCursor();
    this.removeListeners();
  }

  private setupListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('mouseup', this.handleMouseUp);
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
    this.stage.off('mouseup', this.handleMouseUp);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;

    this.stopEvent(e);
    const pos = this.getCanvasPosition(e.evt);

    // Apply advanced snap
    const snapResult = this.applyAdvancedSnap(pos);
    const snappedPos = snapResult.pos;

    this.startPoint = snappedPos;
    this.createPreviewRect(snappedPos);

    // Initial reference lines
    this.drawReferenceLines(
      snapResult.snapX,
      snapResult.snapY,
      snapResult.sourceX,
      snapResult.sourceY
    );
    this.updateSnapShape(snappedPos, snapResult.isSnapped);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;

    const pos = this.getCanvasPosition(e.evt);
    const snapResult = this.applyAdvancedSnap(pos);
    const snappedPos = snapResult.pos;

    if (this.startPoint && this.previewRect) {
      this.updatePreviewRect(this.startPoint, snappedPos);
    }

    this.drawReferenceLines(
      snapResult.snapX,
      snapResult.snapY,
      snapResult.sourceX,
      snapResult.sourceY
    );
    this.updateSnapShape(snappedPos, snapResult.isSnapped);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.config) return;

    const pos = this.getCanvasPosition(e.evt);
    const snapResult = this.applyAdvancedSnap(pos);
    const currentPos = snapResult.pos;

    const width = currentPos.x - this.startPoint.x;
    const height = currentPos.y - this.startPoint.y;

    // Min size check
    const minWidth = this.config.minWidth || 0.1;
    const minHeight = this.config.minHeight || 0.1;

    if (Math.abs(width) > minWidth && Math.abs(height) > minHeight) {
      this.completeRectangle(this.startPoint, currentPos);
    }

    this.startPoint = null;
    this.clearPreview();
    this.hideReferenceLines();
    if (this.snapShape) this.snapShape.visible(false);
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not used in drag mode
  };

  /**
   * Tạo preview rectangle (hình chữ nhật nét đứt xanh lá) khi bắt đầu vẽ
   *
   * 🎯 **SNAP BEHAVIOR:**
   * - `pos` đã được snap tự động ở `handleMouseDown` qua `applySnap()`
   * - Điểm bắt đầu không sử dụng raw mouse position
   * - Luôn snap tới snapPoint gần nhất (grid intersections, endpoints, midpoints)
   * - Khi kéo chuột (`handleMouseMove`), vị trí cũng được snap liên tục
   * - Preview rect chỉ di chuyển theo các điểm đã snap, không theo raw mouse
   *
   * @param pos - Điểm bắt đầu đã được snap (not raw mouse position)
   */
  private createPreviewRect(pos: Point): void {
    const stageScale = this.stage.scaleX() || 1;
    const strokeWidth = 1 / (this.scale * stageScale);
    const dash = [4 / (this.scale * stageScale), 2 / (this.scale * stageScale)];

    this.previewRect = new Konva.Rect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      stroke: '#4ade80',
      strokeWidth: strokeWidth,
      dash: dash,
      fill: undefined,
      listening: false,
    });

    this.drawGroup.add(this.previewRect);
    this.layer.batchDraw();
  }

  private updatePreviewRect(startPos: Point, currentPos: Point): void {
    if (!this.previewRect || !this.config) return;

    const stageScale = this.stage.scaleX() || 1;
    this.previewRect.strokeWidth(1 / (this.scale * stageScale));
    this.previewRect.dash([
      4 / (this.scale * stageScale),
      2 / (this.scale * stageScale),
    ]);

    const width = currentPos.x - startPos.x;
    const height = currentPos.y - startPos.y;

    let previewWidth = Math.abs(width);
    let previewHeight = Math.abs(height);

    // Nếu forceSquarePreview = true, lấy max của width và height để tạo hình vuông
    if (this.config.forceSquarePreview) {
      const size = Math.max(previewWidth, previewHeight);
      previewWidth = size;
      previewHeight = size;

      // Với square preview, luôn bắt đầu từ startPos và mở rộng về phía mouse
      // nhưng size luôn là max của |width| và |height|
      this.previewRect.x(startPos.x + (width < 0 ? -size : 0));
      this.previewRect.y(startPos.y + (height < 0 ? -size : 0));
    } else {
      // Rectangle preview: giữ nguyên logic cũ
      if (width < 0) {
        this.previewRect.x(currentPos.x);
      } else {
        this.previewRect.x(startPos.x);
      }

      if (height < 0) {
        this.previewRect.y(currentPos.y);
      } else {
        this.previewRect.y(startPos.y);
      }
    }

    this.previewRect.width(previewWidth);
    this.previewRect.height(previewHeight);

    this.layer.batchDraw();
  }

  private completeRectangle(startPos: Point, endPos: Point): void {
    if (!this.config) return;

    const elementData = this.config.createDataCallback({ startPos, endPos });

    this.eventBus.emit(this.config.eventName, {
      element: elementData,
      elementType: this.config,
    });
  }

  private clearPreview(): void {
    if (this.previewRect) {
      this.previewRect.destroy();
      this.previewRect = null;
    }
    if (this.snapShape) {
      this.snapShape.visible(false);
    }
    this.hideReferenceLines();
  }

  /**
   * Complex snap calculation prioritizing:
   * 1. Specific Snap Points (Nodes)
   * 2. Wall Segments
   * 3. Axis Alignment (Horizontal/Vertical) from ALL nodes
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
    // Thresholds in World meters
    const AXIS_THRESHOLD = SNAP_THRESHOLD / (this.scale * stageScale);
    const INTERSECTION_THRESHOLD = 20 / (this.scale * stageScale);

    const hasSnapHandler = !!(this.snapHandler && this.snapHandler.canSnap());

    // PRIORITY 1: Snap to specific points (nodes)
    const snapPoints = this.config?.getSnapPoints
      ? this.config.getSnapPoints()
      : [];
    const threshold = SNAP_THRESHOLD / this.scale;
    const pointSnap = this.findNearestPoint(pos, snapPoints, threshold);

    if (pointSnap) {
      return {
        pos: pointSnap,
        isSnapped: true,
        snapX: null,
        snapY: null,
      };
    }

    // Detect Axes
    for (const p of snapPoints) {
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

  private findNearestPoint(
    pos: Point,
    points: Point[],
    threshold: number
  ): Point | null {
    let nearest: Point | null = null;
    let minDist = threshold;
    for (const p of points) {
      const dist = Math.sqrt(
        Math.pow(p.x - pos.x, 2) + Math.pow(p.y - pos.y, 2)
      );
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    }
    return nearest;
  }

  private findNearestSegmentSnap(
    pos: Point,
    segments: WallSegment[],
    threshold: number
  ): { point: Point; segment: WallSegment } | null {
    let nearest: { point: Point; segment: WallSegment } | null = null;
    let minDist = threshold;
    for (const seg of segments) {
      const projected = this.projectPointOntoSegment(pos, seg);
      if (projected) {
        const dist = Math.sqrt(
          Math.pow(projected.x - pos.x, 2) + Math.pow(projected.y - pos.y, 2)
        );
        if (dist < minDist) {
          minDist = dist;
          nearest = { point: projected, segment: seg };
        }
      }
    }
    return nearest;
  }

  private projectPointOntoSegment(p: Point, seg: WallSegment): Point | null {
    const dx = seg.end.x - seg.start.x;
    const dy = seg.end.y - seg.start.y;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return seg.start;
    let t = ((p.x - seg.start.x) * dx + (p.y - seg.start.y) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return { x: seg.start.x + t * dx, y: seg.start.y + t * dy };
  }

  private intersectWallWithVerticalLine(
    seg: WallSegment,
    x: number
  ): Point | null {
    const minX = Math.min(seg.start.x, seg.end.x);
    const maxX = Math.max(seg.start.x, seg.end.x);
    if (x < minX - 0.001 || x > maxX + 0.001) return null;
    const dx = seg.end.x - seg.start.x;
    if (Math.abs(dx) < 0.0001) return null;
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
    if (Math.abs(dy) < 0.0001) return null;
    const dx = seg.end.x - seg.start.x;
    const t = (y - seg.start.y) / dy;
    return { x: seg.start.x + t * dx, y: y };
  }

  private updateSnapShape(pos: Point, show: boolean): void {
    if (!this.snapShape) {
      this.snapShape = new Konva.Circle({
        x: pos.x,
        y: pos.y,
        radius: 4 / this.scale,
        stroke: '#d946ef',
        strokeWidth: 2 / this.scale,
        listening: false,
        visible: false,
      });
      this.drawGroup.add(this.snapShape);
    }
    this.snapShape.position(pos);
    this.snapShape.radius(4 / this.scale);
    this.snapShape.strokeWidth(2 / this.scale);
    this.snapShape.visible(show);
    this.layer.batchDraw();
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
