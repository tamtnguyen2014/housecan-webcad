/**
 * DragDrawingHelper.ts
 * Dùng cho: Room (drag mode - vẽ rectangle)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

// Type definitions
export interface DragConfig {
  minWidth?: number;
  minHeight?: number;
  eventName: string;
  createDataCallback: (points: { startPos: Point; endPos: Point }) => any;
  forceSquarePreview?: boolean; // Nếu true, preview sẽ luôn là hình vuông (lấy max của width và height)
}

export class DragDrawingHelper extends BaseDrawingHelper {
  private previewRect: Konva.Rect | null = null;
  private config: DragConfig | null = null;
  private startPoint: Point | null = null;

  enable(config: DragConfig): void {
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
    let pos = this.getCanvasPosition(e.evt);

    // Apply snap to start point
    pos = this.applySnap(pos);

    console.log('[MOUSE DOWN] pos:', pos, 'snapActive:', this.isSnapActive);
    this.startPoint = pos;
    this.createPreviewRect(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.previewRect) return;

    let currentPos = this.getCanvasPosition(e.evt);

    // Apply snap to current position để 4 đỉnh của rectangle đều nằm trên snap points
    currentPos = this.applySnap(currentPos);

    this.updatePreviewRect(this.startPoint, currentPos);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.config) return;

    let currentPos = this.getCanvasPosition(e.evt);

    // Apply snap to final position
    currentPos = this.applySnap(currentPos);

    console.log(
      '[MOUSE UP] currentPos:',
      currentPos,
      'snapActive:',
      this.isSnapActive
    );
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
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not used in drag mode
  };

  private createPreviewRect(pos: Point): void {
    this.previewRect = new Konva.Rect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      stroke: '#4ade80',
      strokeWidth: 0.1,
      dash: [0.1, 0.05],
      fill: undefined,
      listening: false,
    });

    this.drawGroup.add(this.previewRect);
    this.layer.batchDraw();
  }

  private updatePreviewRect(startPos: Point, currentPos: Point): void {
    if (!this.previewRect || !this.config) return;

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
  }
}
