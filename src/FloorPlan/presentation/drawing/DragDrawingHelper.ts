/**
 * DragDrawingHelper.ts
 * Dùng cho: Room (drag mode - vẽ rectangle)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

export interface DragConfig {
  minWidth?: number;
  minHeight?: number;
  eventName: string;
  createDataCallback: (rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }) => any;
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
    const pos = this.getCanvasPosition(e.evt);
    this.startPoint = pos;
    this.createPreviewRect(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.previewRect) return;

    const currentPos = this.getCanvasPosition(e.evt);
    this.updatePreviewRect(this.startPoint, currentPos);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.config) return;

    const currentPos = this.getCanvasPosition(e.evt);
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
    if (!this.previewRect) return;

    const width = currentPos.x - startPos.x;
    const height = currentPos.y - startPos.y;

    this.previewRect.width(Math.abs(width));
    this.previewRect.height(Math.abs(height));

    // Adjust position to maintain top-left corner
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

    this.layer.batchDraw();
  }

  private completeRectangle(startPos: Point, endPos: Point): void {
    if (!this.config) return;

    const width = endPos.x - startPos.x;
    const height = endPos.y - startPos.y;

    const rectData = {
      x: startPos.x,
      y: startPos.y,
      width: Math.abs(width),
      height: Math.abs(height),
    };

    const elementData = this.config.createDataCallback(rectData);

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
