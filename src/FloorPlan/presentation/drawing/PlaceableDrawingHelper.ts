/**
 * PlaceableDrawingHelper.ts
 * Dùng cho: Door, Stair, Window, Furniture (click to place)
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';
import { Category } from '../../../Services';
import { FittingEntity } from '../../../Optiframe/Entity';
import { SnapHandler } from '../../../Optiframe/Handler/SnapHandler';
export interface PlaceableConfig {
  category: Category;
  name: string;
  imagePath?: string;
  width: number;
  height: number;
  size?: number; // For elements like pillar (square)
  previewColor?: string;
  eventName: string;
  autoDisable?: boolean;
  createDataCallback: (pos: Point, newRotation?: number | undefined) => any;
  centerPreview?: boolean;

  // Factory function để tạo preview group - signature khác nhau cho flexibility
  // previewGroupFactory?: (
  //   width: number,
  //   height: number,
  //   size?: number,
  //   scale?: number,
  //   options?: any // Additional options for different element types
  // ) => Konva.Group;

  // // DEPRECATED: Use previewGroupFactory instead
  // customPreviewFactory?: (
  //   group: Konva.Group,
  //   currentPos: Point,
  //   width: number,
  //   height: number
  // ) => void;

  previewMoveHandler?: (
    previewGroup: Konva.Group,
    mousePosition: Point,
    context: {
      stage: Konva.Stage;
      scale: number;
    }
  ) => void;
}

export class PlaceableDrawingHelper extends BaseDrawingHelper {
  private previewGroup: Konva.Group | null = null;
  private config: PlaceableConfig | null = null;
  private fittingEntity: FittingEntity | null = null;

  enable(
    config: PlaceableConfig,
    previewGroup?: Konva.Group,
    fittingEntity?: FittingEntity
  ): void {
    if (this.config) {
      this.disable();
    }

    this.config = config;
    this.fittingEntity = fittingEntity || null;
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
    // Fix Konva warning: ensure pointer position is registered
    this.stage.on('mousedown', (e: Konva.KonvaEventObject<MouseEvent>) => {
      if (e.evt) {
        this.stage.setPointersPositions(e.evt);
      }
    });
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    // Fix Konva warning: set pointer position manually if not registered
    if (e.evt) {
      this.stage.setPointersPositions(e.evt);
    }

    const newRotation = this.previewGroup?.rotation() || 0;

    this.stopEvent(e);
    // const pos = this.getStagePosition();
    const pos = this.previewGroup?.position() || this.getStagePosition();
    if (pos) this.placeElement(pos, newRotation);
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.previewGroup) return;

    let pos = this.getStagePosition();
    if (!pos) return;
    // console.log('[PlaceableDrawingHelper] Mouse move before snap at position:', pos);
    // SNAP LOGIC HERE
    const snapHelper = this.gridHelper?.getSnapHelper();
    // console.log('[PlaceableDrawingHelper] Retrieved SnapHelper:', snapHelper);
    if (snapHelper) {
      // [SNAP BY CENTER] Snap theo tâm group using findNearestSnapPoint
      const snappedPos = snapHelper.findNearestSnapPoint(
        pos,
        snapHelper.currentGridSpacing,
        this.config?.category,
        {
          width: this.config?.width,
          height: this.config?.height,
          isEdgeSnap: false,
        }
      );
      if (snappedPos) {
        pos = snappedPos;
      }
    }
    // console.log('[PlaceableDrawingHelper] Mouse move after snap  position:', pos);

    if (this.config?.previewMoveHandler) {
      this.config?.previewMoveHandler(this.previewGroup, pos, {
        stage: this.stage,
        scale: this.scale,
      });
    } else {
      // Default behavior: position update with snap applied
      this.updatePreviewPosition(pos);
    }
  };

  handleMouseUp? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not needed for click-to-place
  };

  handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    // Not needed for click-to-place
  };

  private placeElement(pos: Point, newRotation: number): void {
    const config = this.config;
    if (!config) return;

    const elementData = config.createDataCallback(pos, newRotation);

    // Validate elementData
    if (!elementData) {
      console.warn(
        '[PlaceableDrawingHelper] createDataCallback returned null/undefined'
      );
      return;
    }

    const payload = {
      element: elementData,
      elementType: config,
    };

    console.log(
      '[FACILITY] PlaceableDrawingHelper emitting event:',
      config.eventName,
      payload
    );

    this.eventBus.emit(config.eventName, payload);

    if (config.autoDisable) {
      this.disable();
    }
  }

  private createPreview(): void {
    if (!this.config) return;

    // Nếu đã có previewGroup (từ enable), chỉ cần set vị trí và add vào layer
    if (this.previewGroup) {
      console.log('[PlaceableDrawingHelper] Using existing previewGroup', {
        hasParent: !!this.previewGroup.getParent(),
        position: this.previewGroup.position(),
        scale: { x: this.previewGroup.scaleX(), y: this.previewGroup.scaleY() },
      });

      const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 };
      this.previewGroup.position(currentPos);
      console.log(
        '[PlaceableDrawingHelper] Set preview position to:',
        currentPos
      );

      // Kiểm tra xem previewGroup đã có parent chưa
      const parent = this.previewGroup.getParent();
      if (!parent) {
        console.log('[PlaceableDrawingHelper] Adding previewGroup to layer');
        this.layer.add(this.previewGroup);
      } else {
        console.log(
          '[PlaceableDrawingHelper] previewGroup already has parent:',
          parent.getClassName()
        );
      }

      this.layer.batchDraw();
      console.log(
        '[PlaceableDrawingHelper] Preview created, layer children:',
        this.layer.children.length
      );
      return;
    }

    this.clearPreview();

    const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 };

    // Nếu có previewGroupFactory, dùng nó để tạo group
    // if (this.config.previewGroupFactory) {
    //   this.previewGroup = this.config.previewGroupFactory(
    //     this.config.width,
    //     this.config.height,
    //     this.config.size,
    //     undefined, // no scale for preview
    //     { x: currentPos.x, y: currentPos.y } // pass position as options
    //   );
    //   // Set position if factory doesn't set it
    //   if (this.previewGroup.x() === 0 && this.previewGroup.y() === 0) {
    //     this.previewGroup.position(currentPos);
    //   }
    //   console.log(
    //     'PlaceableDrawingHelper: previewGroup factory',
    //     this.previewGroup
    //   );
    // } else {
    // Fallback: tạo group cơ bản
    this.previewGroup = new Konva.Group({
      x: currentPos.x,
      y: currentPos.y,

      width: this.config.width,
      height: this.config.height,
      listening: false,
    });
    this.previewGroup.offsetX(this.config.width / 2);
    this.previewGroup.offsetY(this.config.height / 2);

    // Nếu có custom preview factory (deprecated), dùng nó để add elements
    // if (this.config.customPreviewFactory) {
    //   this.config.customPreviewFactory(
    //     this.previewGroup,
    //     currentPos,
    //     this.config.width,
    //     this.config.height
    //   );
    // }
    // }

    // Thêm previewGroup vào layer
    this.layer.add(this.previewGroup);
    this.previewGroup.position(currentPos);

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
