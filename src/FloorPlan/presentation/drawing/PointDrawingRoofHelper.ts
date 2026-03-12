/**
 * PointDrawingRoofHelper.ts
 * Dedicated helper for Roof drawing (point mode)
 * Handles Point-to-Point drawing on mainRoofLayer
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';
import { WallEntity } from '../../../Optiframe/Entity/WallEntity';
import { ViewerConfig } from '../../constants/ViewerConfig';

// Type definitions - reusing PointConfig or defining specific roof config if needed
// For now we reuse the structure for compatibility but can extend it
export interface PointRoofConfig {
  minPoints?: number;
  eventName: string;
  createDataCallback: (points: Point[]) => any;
  isOrtho?: boolean;
  // Sync từ UI (left sidebar): grid mm + snap ratio (e.g. "1/2")
  gridModuleMm?: number;
  snapValue?: string;
}

export class PointDrawingRoofHelper {
  private stage: Konva.Stage;
  private layer: Konva.Layer; // Specific layer for roof drawing (mainRoofLayer)
  private eventBus: EventBus;
  private scale: number = 100; // Default scale

  private isEnabled: boolean = false;
  private points: Point[] = [];
  private previewShape: Konva.Line | null = null;
  private pointShapes: Konva.Circle[] = [];
  private config: PointRoofConfig | null = null;
  private cursorShapes: Konva.Shape[] = []; // Custom cursor shapes (crosshair)

  private floorPlanGroup: Konva.Group | null = null; // Reference for coordinate conversion
  private wallSnapTolerance: number = 30; // pixels (line + endpoint snap)
  private snapIndicator: Konva.Circle | null = null;
  private snapPoint: Point | null = null;
  private snapIndicatorType: 'wall' | 'grid' | null = null;

  // Grid snap (1/2, 1/4...) settings - dùng chung snap-value-changed
  private gridModuleMm: number = ViewerConfig.GRID.DEFAULT_MODULE;
  private snapValueRatio: number = 1 / 2; // default đồng bộ với GridHelper
  private gridSnapTolerancePx: number = ViewerConfig.RENDERING.NODE_TOLERANCE;

  private onSnapValueChanged = (snapValue: string) => {
    this.snapValueRatio = this.parseSnapValue(snapValue);
  };

  private onGridSizeChanged = (gridModule: number) => {
    if (typeof gridModule === 'number' && !Number.isNaN(gridModule)) {
      this.gridModuleMm = gridModule;
    }
  };

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    eventBus: EventBus,
    scale: number,
    floorPlanGroup?: Konva.Group
  ) {
    this.stage = stage;
    this.layer = layer; // This should be the mainRoofLayer passed from Viewer
    this.eventBus = eventBus;
    this.scale = scale;
    if (floorPlanGroup) this.floorPlanGroup = floorPlanGroup;
  }

  // --- Public API ---

  enable(config: PointRoofConfig): void {
    this.isEnabled = true;
    this.config = config;
    this.points = [];

    // Ưu tiên lấy giá trị từ config để tránh case load page chưa emit event
    if (
      typeof config.gridModuleMm === 'number' &&
      !Number.isNaN(config.gridModuleMm)
    ) {
      this.gridModuleMm = config.gridModuleMm;
    }
    if (typeof config.snapValue === 'string' && config.snapValue.trim()) {
      this.snapValueRatio = this.parseSnapValue(config.snapValue);
    }

    // Hide system cursor, use custom cursor
    this.setCursor('none');
    this.setupListeners();
    window.addEventListener('keydown', this.handleKeyDown);

    // Lắng nghe snap value (1/2, 1/4...) và grid size từ UI
    this.eventBus.on('snap-value-changed', this.onSnapValueChanged);
    this.eventBus.on('grid-size-changed', this.onGridSizeChanged);
    // Một số màn emit theo tên cũ
    this.eventBus.on('grid-module-changed', this.onGridSizeChanged as any);

    // Nếu user chưa đổi (chưa emit event), lấy giá trị gần nhất từ history để sync default UI
    const history = this.eventBus.getHistory(50);
    const snapEvt = history.find((h) => h.name === 'snap-value-changed');
    if (snapEvt?.data != null) {
      this.onSnapValueChanged(String(snapEvt.data));
    }
    const gridEvt = history.find((h) => h.name === 'grid-size-changed');
    const gridModuleEvt = history.find((h) => h.name === 'grid-module-changed');
    const gridData = (gridEvt?.data ?? gridModuleEvt?.data) as unknown;
    if (typeof gridData === 'number') {
      this.onGridSizeChanged(gridData);
    } else if (typeof gridData === 'string') {
      const parsed = parseInt(gridData, 10);
      if (!Number.isNaN(parsed)) this.onGridSizeChanged(parsed);
    }
    console.log(
      '[PointDrawingRoofHelper] Enabled on layer:',
      this.layer.name()
    );
  }

  disable(): void {
    this.isEnabled = false;
    this.config = null;
    this.points = [];

    this.clearPreview();
    this.clearSnapIndicator();
    this.clearCustomCursor();
    this.restoreCursor();
    this.removeListeners();
    window.removeEventListener('keydown', this.handleKeyDown);

    this.eventBus.off('snap-value-changed', this.onSnapValueChanged);
    this.eventBus.off('grid-size-changed', this.onGridSizeChanged);
    this.eventBus.off('grid-module-changed', this.onGridSizeChanged as any);
    this.layer.batchDraw();
    console.log('[PointDrawingRoofHelper] Disabled');
  }

  updateScale(newScale: number): void {
    this.scale = newScale;
    // Redraw artifacts if needed (cursor size, point size etc)
  }

  // --- Internal Logic ---

  private getCanvasPosition(evt: MouseEvent): Point {
    const transform = this.stage.getAbsoluteTransform().copy();
    transform.invert();
    const pos = this.stage.getPointerPosition();
    if (!pos) return { x: 0, y: 0 };
    return transform.point(pos);
  }

  private setCursor(cursor: string): void {
    if (this.stage.container()) {
      this.stage.container().style.cursor = cursor;
    }
  }

  private restoreCursor(): void {
    this.setCursor('default');
  }

  private stopEvent(e: Konva.KonvaEventObject<Event>): void {
    e.evt.preventDefault();
    e.evt.stopPropagation();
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

  private preventDefaultMenu = (e: Event) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (!this.isEnabled) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      this.points = [];
      this.clearPreview();
      this.clearSnapIndicator();
    }
  };

  // --- Geometry Logic (Copied/Adapted from PointDrawingHelper) ---

  // Strict Ortho (Original behavior)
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

  private parseSnapValue(snapValue: string): number {
    const raw = (snapValue || '').trim().replace(',', '.');
    if (!raw) return 1 / 2;
    if (raw.includes('/')) {
      const [numerator, denominator] = raw.split('/').map(Number);
      if (!denominator) return 1;
      return numerator / denominator;
    }
    const asNumber = Number(raw);
    return Number.isFinite(asNumber) && asNumber > 0 ? asNumber : 1 / 2;
  }

  private getGridSnap(currentPos: Point): Point | null {
    // Đồng bộ với GridHelper: grid visual size (px) = gridModule(mm) / 10
    // incrementPx = (gridModuleMm / 10) * snapValueRatio
    // (tương đương (gridModuleMm/1000) * scale(=100) * snapValueRatio khi 1m=100px)
    const incrementPx = (this.gridModuleMm / 10) * this.snapValueRatio;
    if (!incrementPx || incrementPx <= 0) return null;

    const snapped: Point = {
      x: Math.round(currentPos.x / incrementPx) * incrementPx,
      y: Math.round(currentPos.y / incrementPx) * incrementPx,
    };

    const dx = snapped.x - currentPos.x;
    const dy = snapped.y - currentPos.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist <= this.gridSnapTolerancePx ? snapped : null;
  }

  /**
   * Snap point to nearest wall midpoint (external walls of rooms)
   * Coordinates: work entirely in canvas/world space (same as pos in handlers)
   */
  private getWallMidpointSnap(currentPos: Point): Point | null {
    const roomHandler = RoomHandler.getInstance?.();
    if (!roomHandler) return null;

    const externalWalls: WallEntity[] = roomHandler.getExternalWalls
      ? roomHandler.getExternalWalls()
      : [];
    if (!externalWalls || externalWalls.length === 0) return null;

    let nearestPoint: Point | null = null;
    let minDist = this.wallSnapTolerance;

    // Prepare transform to convert model (meters) -> canvas pixels
    let toCanvas: ((p: Point) => Point) | null = null;
    if (this.floorPlanGroup) {
      const transform = this.floorPlanGroup.getTransform().copy();
      toCanvas = (p: Point) => transform.point(p);
    } else {
      // Fallback: mimic logic in completePolygon (inverse direction)
      toCanvas = (p: Point) => ({
        x: p.x * this.scale,
        y: -p.y * this.scale,
      });
    }

    externalWalls.forEach((wall) => {
      if (!wall) return;
      // Ensure wall world geometry is up to date
      const { startPoint, endPoint } = wall.calculateWallPoint
        ? wall.calculateWallPoint()
        : { startPoint: wall.startPoint, endPoint: wall.endPoint };

      // Convert endpoints sang canvas
      const startCanvas = toCanvas!(startPoint as Point);
      const endCanvas = toCanvas!(endPoint as Point);

      // 1) Ưu tiên snap vào endpoint nếu đủ gần
      const endpointCandidates: Point[] = [startCanvas, endCanvas];
      endpointCandidates.forEach((p) => {
        const dx = p.x - currentPos.x;
        const dy = p.y - currentPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < minDist) {
          minDist = dist;
          nearestPoint = p;
        }
      });

      // 2) Nếu chưa có endpoint nào trong tolerance, cho phép snap dọc theo line
      //    (projection lên đoạn tường)
      if (!nearestPoint) {
        const ab = {
          x: endCanvas.x - startCanvas.x,
          y: endCanvas.y - startCanvas.y,
        };
        const ap = {
          x: currentPos.x - startCanvas.x,
          y: currentPos.y - startCanvas.y,
        };

        const abLenSq = ab.x * ab.x + ab.y * ab.y;
        if (abLenSq < 1e-6) return;

        let t = (ap.x * ab.x + ap.y * ab.y) / abLenSq;
        t = Math.max(0, Math.min(1, t));

        const proj: Point = {
          x: startCanvas.x + ab.x * t,
          y: startCanvas.y + ab.y * t,
        };

        const dx = proj.x - currentPos.x;
        const dy = proj.y - currentPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < minDist) {
          minDist = dist;
          nearestPoint = proj;
        }
      }
    });

    return nearestPoint;
  }

  private showSnapIndicator(position: Point): void {
    if (!this.layer) return;

    if (this.snapIndicator) {
      this.snapIndicator.position(position);
      this.snapIndicator.show();
    } else {
      this.snapIndicatorType = 'wall';
      this.snapIndicator = new Konva.Circle({
        x: position.x,
        y: position.y,
        radius: 6,
        fill: '#ffffff',
        stroke: '#ef4444',
        strokeWidth: 2,
        listening: false,
        opacity: 0.9,
      });
      this.layer.add(this.snapIndicator);
    }
    this.layer.batchDraw();
  }

  private showGridSnapIndicator(position: Point): void {
    if (!this.layer) return;

    if (this.snapIndicator && this.snapIndicatorType === 'grid') {
      this.snapIndicator.position(position);
      this.snapIndicator.show();
      this.layer.batchDraw();
      return;
    }

    if (this.snapIndicator) {
      this.snapIndicator.destroy();
      this.snapIndicator = null;
    }

    this.snapIndicatorType = 'grid';
    this.snapIndicator = new Konva.Circle({
      x: position.x,
      y: position.y,
      radius: 5,
      fill: '#ffffff',
      stroke: '#64748b',
      strokeWidth: 2,
      listening: false,
      opacity: 0.85,
    });
    this.layer.add(this.snapIndicator);
    this.layer.batchDraw();
  }

  private clearSnapIndicator(): void {
    if (this.snapIndicator) {
      this.snapIndicator.hide();
      this.layer.batchDraw();
    }
    this.snapPoint = null;
    this.snapIndicatorType = null;
  }

  private getClosingGuideSnap(
    currentPos: Point,
    p0: Point,
    p1: Point
  ): Point | null {
    const dx = currentPos.x - p0.x;
    const dy = currentPos.y - p0.y;
    const dist = Math.sqrt(dx * dx + dy * dy);

    if (dist < 1e-6) return null;

    const v1 = { x: p1.x - p0.x, y: p1.y - p0.y };
    const angle1 = Math.atan2(v1.y, v1.x); // radians
    const angleCurrent = Math.atan2(dy, dx); // radians

    let angleDiff = ((angleCurrent - angle1) * 180) / Math.PI;
    while (angleDiff > 180) angleDiff -= 360;
    while (angleDiff < -180) angleDiff += 360;

    const TOLERANCE = 5;
    const isCollinear =
      Math.abs(angleDiff) <= TOLERANCE ||
      Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE;
    const isPerpendicular = Math.abs(Math.abs(angleDiff) - 90) <= TOLERANCE;

    if (isCollinear || isPerpendicular) {
      let targetAngle = angle1;
      if (Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE)
        targetAngle = angle1 + Math.PI;
      else if (Math.abs(angleDiff - 90) <= TOLERANCE)
        targetAngle = angle1 + Math.PI / 2;
      else if (Math.abs(angleDiff + 90) <= TOLERANCE)
        targetAngle = angle1 - Math.PI / 2;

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

  // --- Handlers ---

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;
    if (e.evt.button !== 0) return; // Only left click

    this.stopEvent(e);
    let pos = this.getCanvasPosition(e.evt);

    // Nếu đang có snapPoint thì ưu tiên dùng, không cần di chuyển chuột thật
    const wallSnap = this.snapPoint || this.getWallMidpointSnap(pos);
    if (wallSnap) {
      pos = wallSnap;
    }

    // Apply ortho logic
    if (this.config?.isOrtho && this.points.length > 0) {
      const lastPoint = this.points[this.points.length - 1];
      pos = this.getSmartOrthoPosition(pos, lastPoint);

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

    // Snap theo grid subdivision (1/2, 1/4...) chỉ sau khi đã fail wall snap
    if (!wallSnap) {
      const gridSnap = this.getGridSnap(pos);
      if (gridSnap) {
        pos = gridSnap;
      }
    }

    this.addPoint(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;
    // Note: Do not stop propagation here to allow other hover effects if needed,
    // but usually while drawing we want to consume events.
    // this.stopEvent(e);

    let pos = this.getCanvasPosition(e.evt);

    // Wall midpoint snap (preview) - tạo "point" riêng để snap
    const wallSnap = this.getWallMidpointSnap(pos);
    this.snapPoint = wallSnap;
    let drawPos = pos;

    if (wallSnap) {
      this.showSnapIndicator(wallSnap);
      drawPos = wallSnap;
    } else {
      this.clearSnapIndicator();

      if (this.config?.isOrtho) {
        // Ortho Snap Preview (fallback nếu không có wall snap)
        let smartPos = pos;
        if (this.points.length > 0) {
          const lastPoint = this.points[this.points.length - 1];
          smartPos = this.getSmartOrthoPosition(pos, lastPoint);
        }

        // Guide Snap Preview
        if (this.points.length >= 2) {
          const guideSnap = this.getClosingGuideSnap(
            pos,
            this.points[0],
            this.points[1]
          );
          if (guideSnap) {
            smartPos = guideSnap;
          }
        }
        drawPos = smartPos;
      }

      // Grid snap (1/2, 1/4...) sau các snap ưu tiên (tường/ortho)
      const gridSnap = this.getGridSnap(drawPos);
      if (gridSnap) {
        this.showGridSnapIndicator(gridSnap);
        drawPos = gridSnap;
      }
    }

    this.updateCustomCursor(drawPos);

    if (this.points.length > 0) {
      this.updatePreviewLine(drawPos);
    }
  };

  handleContextMenu = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;
    e.evt.preventDefault();

    const minPoints = this.config.minPoints || 3;
    if (this.points.length >= minPoints) {
      this.completePolygon();
    }
  };

  // --- Drawing Actions ---

  private addPoint(pos: Point): void {
    this.points.push(pos);

    // Draw point marker on layer
    const pointCircle = new Konva.Circle({
      x: pos.x,
      y: pos.y,
      radius: 5, // Pixels
      fill: '#ef4444',
      stroke: '#fff',
      strokeWidth: 1, // Pixels
      listening: false,
    });

    this.layer.add(pointCircle);
    this.pointShapes.push(pointCircle);
    this.layer.batchDraw();
  }

  private updatePreviewLine(currentPos: Point): void {
    if (this.points.length === 0) return;

    const previewPoints = [...this.points, currentPos];

    if (this.previewShape) {
      this.previewShape.destroy();
    }

    this.previewShape = new Konva.Line({
      points: previewPoints.flatMap((p) => [p.x, p.y]),
      stroke: '#ef4444',
      strokeWidth: 2, // Pixels
      fill: 'rgba(239, 68, 68, 0.1)',
      listening: false,
      closed: true, // Always show closed polygon preview for roof
      dash: undefined,
    });

    this.layer.add(this.previewShape);
    this.layer.batchDraw();
  }

  private completePolygon(): void {
    if (!this.config || this.points.length < (this.config.minPoints || 3))
      return;

    // VALIDATION (Same as existing helper)
    if (this.config.isOrtho && this.points.length >= 3) {
      // ... Validation logic can be added here if needed to enforce 90 degree corners
      // For now, assume user knows what they are doing or relying on visual snaps
    }

    // Convert points to Model Space
    let modelPoints: Point[] = [];

    if (this.floorPlanGroup) {
      // Use floorPlanGroup relative transform (relative to mainLayer/Stage)
      // We want to transform from Screen/Layer (where 'p' is) -> Model (Local of floorPlanGroup)
      // 'p' is already in Stage/Layer coordinates (getCanvasPosition does stage.getAbsoluteTransform().invert())
      // So we only need to invert the floorPlanGroup's OWN transform, not the absolute one.
      const transform = this.floorPlanGroup.getTransform().copy();
      transform.invert();

      modelPoints = this.points.map((p) => transform.point(p));
      console.log(
        '[PointDrawingRoofHelper] Converted points using floorPlanGroup relative transform:',
        modelPoints
      );
    } else {
      // Fallback manual conversion (not recommended if group moving)
      // Assuming simple scale down and Y flip
      modelPoints = this.points.map((p) => ({
        x: p.x / this.scale,
        y: -p.y / this.scale,
      }));
      console.warn(
        '[PointDrawingRoofHelper] Converted points using fallback scale:',
        modelPoints
      );
    }

    const elementData = this.config.createDataCallback(modelPoints);

    // Emit event with payload
    this.eventBus.emit(this.config.eventName, {
      element: elementData,
      elementType: this.config,
    });

    // Reset
    this.points = [];
    this.clearPreview();
    // Do NOT disable automatically? The user might want to draw multiple roofs?
    // Original helper does not disable, giving continuous drawing mode.
    // However, usually we might want to clear points.
  }

  private clearPreview(): void {
    this.pointShapes.forEach((circle) => circle.destroy());
    this.pointShapes = [];
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
    }
    this.layer.batchDraw();
  }

  private updateCustomCursor(pos: Point): void {
    this.clearCustomCursor();

    const size = 15; // Pixels

    // Draw Crosshair
    const hLine = new Konva.Line({
      points: [pos.x - size, pos.y, pos.x + size, pos.y],
      stroke: '#000000',
      strokeWidth: 2,
      listening: false,
    });

    const vLine = new Konva.Line({
      points: [pos.x, pos.y - size, pos.x, pos.y + size],
      stroke: '#000000',
      strokeWidth: 2,
      listening: false,
    });

    // White outline for contrast
    const hLineBg = new Konva.Line({
      points: [pos.x - size, pos.y, pos.x + size, pos.y],
      stroke: '#ffffff',
      strokeWidth: 4,
      listening: false,
    });

    const vLineBg = new Konva.Line({
      points: [pos.x, pos.y - size, pos.x, pos.y + size],
      stroke: '#ffffff',
      strokeWidth: 4,
      listening: false,
    });

    this.layer.add(hLineBg, vLineBg, hLine, vLine);
    this.cursorShapes.push(hLineBg, vLineBg, hLine, vLine);
    this.layer.batchDraw();
  }

  private clearCustomCursor(): void {
    this.cursorShapes.forEach((shape) => shape.destroy());
    this.cursorShapes = [];
  }
}
