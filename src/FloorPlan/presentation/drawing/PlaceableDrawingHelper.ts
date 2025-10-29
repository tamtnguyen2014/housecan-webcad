/**
 * PlaceableDrawingHelper.ts
 * Dùng cho: Door, Stair, Window, Furniture (click to place)
 */

import { BaseDrawingHelper, Point } from './BaseDrawingHelper';
import Konva from 'konva';

export interface PlaceableConfig {
  name: string;
  imagePath?: string;
  width: number;
  height: number;
  previewColor?: string;
  eventName: string;
  createDataCallback: (pos: Point) => any;
  previewGroupFactory?: (
    pos: Point,
    width: number,
    height: number
  ) => Konva.Group;
  customPreviewFactory?: (
    group: Konva.Group,
    currentPos: Point,
    width: number,
    height: number
  ) => void;
}

export class PlaceableDrawingHelper extends BaseDrawingHelper {
  private previewGroup: Konva.Group | null = null;
  private config: PlaceableConfig | null = null;

  enable(config: PlaceableConfig, previewGroup?: Konva.Group): void {
    if (this.config) {
      this.disable();
    }

    this.config = config;
    this.isEnabled = true;

    // Nếu có previewGroup được truyền vào, sử dụng nó
    if (previewGroup) {
      this.previewGroup = previewGroup;
    }

    this.setupListeners();
    this.createPreview();
  }

  disable(): void {
    this.isEnabled = false;
    this.config = null;

    this.clearPreview();
    this.restoreCursor();
    this.removeListeners();
  }

  private setupListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    this.stopEvent(e);
    const pos = this.getStagePosition();
    if (pos) this.placeElement(pos);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.previewGroup) return;

    const pos = this.getStagePosition();
    if (pos) this.updatePreviewPosition(pos);
  };

  handleMouseUp? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not needed for click-to-place
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not needed for click-to-place
  };

  private placeElement(pos: Point): void {
    if (!this.config) return;

    const elementData = this.config.createDataCallback(pos);

    this.eventBus.emit(this.config.eventName, {
      element: elementData,
      elementType: this.config,
    });
  }

  private createPreview(): void {
    if (!this.config) return;

    // Nếu đã có previewGroup (từ enable), chỉ cần set vị trí
    if (this.previewGroup) {
      console.log('🎯 PlaceableDrawingHelper: Using existing previewGroup');

      const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 };
      this.previewGroup.position(currentPos);

      // Kiểm tra xem previewGroup đã có parent chưa
      const parent = this.previewGroup.getParent();
      if (!parent) {
        console.log('📍 PlaceableDrawingHelper: Adding previewGroup to layer');
        this.layer.add(this.previewGroup);
      } else {
        console.log(
          '📍 PlaceableDrawingHelper: previewGroup already has parent:',
          parent.getClassName()
        );
      }

      this.layer.batchDraw();
      return;
    }

    this.clearPreview();

    const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 };

    // Nếu có previewGroupFactory, dùng nó để tạo group
    if (this.config.previewGroupFactory) {
      this.previewGroup = this.config.previewGroupFactory(
        currentPos,
        this.config.width,
        this.config.height
      );
    } else {
      // Fallback: tạo group cơ bản
      this.previewGroup = new Konva.Group({
        x: currentPos.x,
        y: currentPos.y,
        width: this.config.width,
        height: this.config.height,
        listening: false,
      });

      // Nếu có custom preview factory, dùng nó để add elements
      if (this.config.customPreviewFactory) {
        this.config.customPreviewFactory(
          this.previewGroup,
          currentPos,
          this.config.width,
          this.config.height
        );
      }
    }

    // Thêm previewGroup vào layer
    this.layer.add(this.previewGroup);
    this.layer.batchDraw();
  }

  private updatePreviewPosition(pos: Point): void {
    if (this.previewGroup) {
      this.previewGroup.position(pos);
      this.layer.batchDraw();
    }
  }

  private clearPreview(): void {
    if (this.previewGroup) {
      this.previewGroup.destroy();
      this.previewGroup = null;
    }
  }
}
