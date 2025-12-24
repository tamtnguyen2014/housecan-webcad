import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Point } from '../../types/RoomData';
import { ViewerConfig } from '../../constants/ViewerConfig';
import * as THREE from 'three';
import { StairType } from '../../types';
import { Category } from '../../../Services';

export class StairDrawHelper {
  private stage: Konva.Stage;
  private mainLayer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;
  private imagePath: string = '/Icon/Stair_1.png'; // Stair icon path

  // Drawing state
  private isEnabled: boolean = false;
  private previewGroup: Konva.Group | null = null;
  private previewImage: Konva.Image | null = null;
  private stairType: StairType | null = null;

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.mainLayer = mainLayer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;
  }

  /**
   * Enable stair drawing mode
   */
  enableStairDrawing(stairType?: StairType): void {
    this.isEnabled = true;
    this.stairType = stairType || {
      id: 'straight',
      category: Category.STAIR,
      name: 'Straight Stair',
      imagePath: '/Icon/Stair_1.png',
      width: 2.0, // Only used for preview size, will be replaced by image dimensions
      height: 2.0, // Only used for preview size, will be replaced by image dimensions
    };

    // Set image path if provided
    if (stairType?.imagePath) {
      this.imagePath = stairType.imagePath;
    }

    // Create preview immediately
    this.createPreviewStair();

    // Move preview to current mouse position
    const currentPos = this.getCurrentMousePosition();
    if (currentPos) {
      this.updatePreviewPosition(currentPos);
    }

    // Setup mouse event listeners
    this.setupMouseListeners();
  }

  /**
   * Disable stair drawing mode
   */
  disableStairDrawing(): void {
    this.isEnabled = false;
    this.stairType = null;
    this.clearPreview();
    this.removeMouseListeners();
  }

  /**
   * Setup mouse event listeners
   */
  private setupMouseListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown.bind(this));
    this.stage.on('mousemove', this.handleMouseMove.bind(this));
  }

  /**
   * Remove mouse event listeners
   */
  private removeMouseListeners(): void {
    this.stage.off('mousedown');
    this.stage.off('mousemove');
  }

  /**
   * Handle mouse down event
   */
  private handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void {
    if (!this.isEnabled || !this.stairType) {
      return;
    }

    e.evt.stopPropagation();
    e.evt.preventDefault();

    const pos = this.getCanvasPosition(e.evt);
    this.placeStair(pos);
  }

  /**
   * Handle mouse move event
   */
  private handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void {
    if (!this.isEnabled || !this.previewGroup) {
      return;
    }

    const pos = this.getCanvasPosition(e.evt);
    this.updatePreviewPosition(pos);
  }

  /**
   * Get current mouse position
   */
  private getCurrentMousePosition(): Point | null {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) return null;

    const transform = this.stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  /**
   * Create preview stair that follows mouse
   */
  private createPreviewStair(): void {
    if (!this.stairType) {
      return;
    }

    // Clear existing preview
    this.clearPreview();

    const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 };

    this.previewGroup = new Konva.Group({
      x: currentPos.x,
      y: currentPos.y,
      width: this.stairType.width,
      height: this.stairType.height,
      listening: false,
    });

    // Background rect with border
    const rect = new Konva.Rect({
      x: 0,
      y: 0,
      width: this.stairType.width,
      height: this.stairType.height,
      fill: undefined,
      stroke: '#dc2626',
      strokeWidth: 0.1,
      listening: false,
      draggable: false,
      name: 'stair-preview-background',
    });

    // Create image for preview
    this.previewImage = new Konva.Image({
      x: 0,
      y: 0,
      width: this.stairType.width,
      height: this.stairType.height,
      image: new Image(),
    });

    this.previewGroup.add(rect);
    this.previewGroup.add(this.previewImage);
    this.mainLayer.add(this.previewGroup);

    // Load preview image
    if (this.imagePath) {
      const img = new Image();
      img.onload = () => {
        if (this.previewImage) {
          this.previewImage.image(img);
          this.mainLayer.batchDraw();
        }
      };
      img.src = this.imagePath;
    }

    this.mainLayer.batchDraw();
  }

  /**
   * Update preview position
   */
  private updatePreviewPosition(pos: Point): void {
    if (this.previewGroup) {
      // Set position at top-left corner
      this.previewGroup.position(pos);
      this.mainLayer.batchDraw();
    }
  }

  /**
   * Place stair at clicked position
   */
  private placeStair(pos: Point): void {
    if (!this.stairType) {
      return;
    }

    console.log('[STAIR] Placing stair at:', pos);

    // Create stair data with preset dimensions
    // DoorDrawHelper dùng trực tiếp pos mà không convert, vì họ dùng stage coordinates
    const stairData = this.convertToRawStairData(
      pos,
      this.stairType?.width || 2.0,
      this.stairType?.height || 2.0
    );
    if (!stairData) {
      return;
    }

    // Emit event
    const payload = {
      stair: stairData,
      stairType: this.stairType,
      width: this.stairType.width,
      height: this.stairType.height,
    };
    
    console.log('[StairDrawHelper] [EMIT] stair-created event:', {
      stairId: stairData?.identifier || stairData?.id,
      stairName: stairData?.name,
      width: payload.width,
      height: payload.height,
      stairData: stairData
    });
    
    this.eventBus.emit('stair-created', payload);
  }

  /**
   * Convert stage coordinates to drawGroup coordinates
   */
  private convertToDrawGroupCoordinates(stagePos: Point): Point {
    // Convert Point to Konva Point
    const konvaPoint = { x: stagePos.x, y: stagePos.y };

    // Transform from stage coordinates to drawGroup coordinates
    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(konvaPoint);

    console.log('[STAIR] Coordinate conversion:', {
      stagePos,
      localPos,
    });

    return {
      x: localPos.x,
      y: localPos.y,
    };
  }

  /**
   * Get canvas position from mouse event
   */
  private getCanvasPosition(e: MouseEvent): Point {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) {
      return { x: 0, y: 0 };
    }

    const transform = this.stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  /**
   * Convert to raw stair data format
   */
  private convertToRawStairData(
    pos: Point,
    width: number,
    height: number
  ): any {
    if (!this.stairType) return null;

    const stairData = {
      identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: this.stairType.name,
      type: 'stair',
      width: width, // Meters (preset size)
      height: height, // Meters (preset size)
      x: pos.x,
      y: pos.y,
      imagePath: this.imagePath, // Save image path to stair data
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
    };

    console.log('[STAIR] Stair data created:', {
      name: stairData.name,
      imagePath: stairData.imagePath,
      x: stairData.x,
      y: stairData.y,
    });

    return stairData;
  }

  /**
   * Clear preview shape
   */
  private clearPreview(): void {
    if (this.previewGroup) {
      this.previewGroup.destroy();
      this.previewGroup = null;
    }
  }
}
