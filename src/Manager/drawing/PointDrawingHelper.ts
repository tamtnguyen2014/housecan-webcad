/**
 * PointDrawingHelper.ts
 * Dùng cho: Room (point mode - vẽ polygon)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point2D } from '../../Optiframe/Utils/MathUtils';
import Konva from 'konva';

// Type definitions
export interface PointConfig {
  minPoints?: number;
  eventName: string;
  createDataCallback: (points: Point2D[]) => any;
}

export class PointDrawingHelper extends BaseDrawingHelper {
  protected points: Point2D[] = [];
  protected previewShape: Konva.Line | null = null;
  protected pointShapes: Konva.Circle[] = [];
  protected config: PointConfig | null = null;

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
    const pos = this.getCurrentMousePoint();
    if (pos) {
      this.addPoint(pos);
    }
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (this.points.length === 0) return;

    const pos = this.getCurrentMousePoint();
    if (!pos) return;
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

  private addPoint(pos: Point2D): void {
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

  protected updatePreviewLine(currentPos: Point2D): void {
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
}
