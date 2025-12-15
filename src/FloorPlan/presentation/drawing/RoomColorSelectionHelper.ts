/**
 * RoomColorSelectionHelper.ts
 * Helper để tạo selection box và thay đổi màu phòng khi không ở chế độ vẽ phòng
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import { EventBus } from '../../core/EventBus';
import Konva from 'konva';

export interface SelectionBoxConfig {
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  minWidth?: number;
  minHeight?: number;
}

const DEFAULT_CONFIG: Required<SelectionBoxConfig> = {
  strokeColor: '#00bcd4', // Cyan border như trong hình
  fillColor: 'rgba(0, 188, 212, 0.1)', // Cyan fill mờ
  strokeWidth: 2,
  minWidth: 5,
  minHeight: 5,
};

export class RoomColorSelectionHelper extends BaseDrawingHelper {
  private previewRect: Konva.Rect | null = null;
  private config: Required<SelectionBoxConfig>;
  private startPoint: Point | null = null;

  // Expose isEnabled for external access
  get _isEnabled(): boolean {
    return this.isEnabled;
  }

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    super(stage, layer, drawGroup, eventBus, scale);
    this.config = { ...DEFAULT_CONFIG };
  }

  enable(config?: SelectionBoxConfig): void {
    console.log('[RoomColorSelectionHelper] Enabling selection helper');
    this.isEnabled = true;
    if (config) {
      this.config = { ...DEFAULT_CONFIG, ...config };
    }

    this.setCursor('crosshair');
    this.setupListeners();
    console.log(
      '[RoomColorSelectionHelper] Selection helper enabled, isEnabled:',
      this.isEnabled
    );
  }

  disable(): void {
    console.log('[RoomColorSelectionHelper] Disabling selection helper');
    this.isEnabled = false;
    this.startPoint = null;
    this.clearPreview();
    this.removeListeners();

    // Restore cursor về default (con trỏ chuột bình thường) - gọi sau cùng để đảm bảo
    this.restoreCursor();

    // Force restore một lần nữa sau khi remove listeners
    if (this.stage && this.stage.container()) {
      const container = this.stage.container() as HTMLElement;
      if (container) {
        container.style.cursor = 'default';
        console.log(
          '[RoomColorSelectionHelper] Cursor force restored to default'
        );
      }
    }

    console.log(
      '[RoomColorSelectionHelper] Selection helper disabled, isEnabled:',
      this.isEnabled
    );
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

    // Bỏ qua nếu đang nhấn Ctrl (Ctrl + click được xử lý bởi RoomHandler)
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;
    if (isCtrlPressed) {
      return;
    }

    // Chỉ xử lý khi click vào stage (không phải vào room hoặc element khác)
    const target = e.target;

    // Nếu click vào stage thì cho phép selection
    if (target === this.stage) {
      this.stopEvent(e);
      const pos = this.getCanvasPosition(e.evt);
      this.startPoint = pos;
      this.createPreviewRect(pos);
    } else {
      // Nếu click vào element khác (room, wall, etc.), clear preview rect
      console.log(
        '[RoomColorSelectionHelper] Clicked on element, clearing preview'
      );
      this.clearPreview();
      this.startPoint = null;

      // Emit event để FloorPlanViewer restore màu phòng
      this.eventBus.emit('room-color-selection-element-clicked', {
        target: target,
        timestamp: Date.now(),
      });
    }
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint || !this.previewRect) return;

    const currentPos = this.getCanvasPosition(e.evt);
    this.updatePreviewRect(this.startPoint, currentPos);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.startPoint) return;

    // Bỏ qua nếu đang nhấn Ctrl (Ctrl + click được xử lý bởi RoomHandler)
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;
    if (isCtrlPressed) {
      this.startPoint = null;
      this.clearPreview();
      return;
    }

    const currentPos = this.getCanvasPosition(e.evt);
    const width = currentPos.x - this.startPoint.x;
    const height = currentPos.y - this.startPoint.y;

    // Min size check
    const minWidth = this.config.minWidth / this.scale;
    const minHeight = this.config.minHeight / this.scale;

    if (Math.abs(width) > minWidth && Math.abs(height) > minHeight) {
      this.completeSelection(this.startPoint, currentPos);
    }

    this.startPoint = null;
    this.clearPreview();
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not used
  };

  private createPreviewRect(pos: Point): void {
    this.previewRect = new Konva.Rect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      stroke: this.config.strokeColor,
      strokeWidth: this.config.strokeWidth / this.scale,
      fill: this.config.fillColor,
      dash: [5 / this.scale, 5 / this.scale],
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

  private completeSelection(startPos: Point, endPos: Point): void {
    // Tính toán selection box
    const minX = Math.min(startPos.x, endPos.x);
    const maxX = Math.max(startPos.x, endPos.x);
    const minY = Math.min(startPos.y, endPos.y);
    const maxY = Math.max(startPos.y, endPos.y);

    const selectionBox = {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };

    // Emit event để xử lý trong FloorPlanViewer
    this.eventBus.emit('room-color-selection-complete', {
      selectionBox,
      timestamp: Date.now(),
    });
  }

  private clearPreview(): void {
    if (this.previewRect) {
      this.previewRect.destroy();
      this.previewRect = null;
    }
    this.layer.batchDraw();
  }

  // Public method để clear preview từ bên ngoài
  public clearPreviewPublic(): void {
    this.clearPreview();
    this.startPoint = null;
  }
}
