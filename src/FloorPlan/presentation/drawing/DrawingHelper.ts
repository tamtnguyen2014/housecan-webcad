/**
 * DrawingHelper.ts
 * Unified drawing helper - quản lý tất cả drawing modes
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { PlaceableDrawingHelper } from './PlaceableDrawingHelper';
import { DragDrawingHelper } from './DragDrawingHelper';
import { PointDrawingHelper } from './PointDrawingHelper';
import { Point } from './BaseDrawingHelper';

export enum DrawMode {
  CLICK_TO_PLACE = 'click-to-place', // Door, Stair, Window
  DRAG = 'drag', // Room drag mode
  POINT = 'point', // Room point mode
}

export interface DrawingConfig {
  mode: DrawMode;
  elementType?: string;
  [key: string]: any;
}

export class DrawingHelper {
  private stage: Konva.Stage;
  private layer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  // Composition: chứa 3 helpers
  private placeableHelper: PlaceableDrawingHelper;
  private dragHelper: DragDrawingHelper;
  private pointHelper: PointDrawingHelper;

  // Current state
  private currentMode: DrawMode | null = null;
  private currentConfig: DrawingConfig | null = null;

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.layer = layer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;

    // Initialize all helpers
    this.placeableHelper = new PlaceableDrawingHelper(
      stage,
      layer,
      drawGroup,
      eventBus,
      scale
    );
    this.dragHelper = new DragDrawingHelper(
      stage,
      layer,
      drawGroup,
      eventBus,
      scale
    );
    this.pointHelper = new PointDrawingHelper(
      stage,
      layer,
      drawGroup,
      eventBus,
      scale
    );
  }

  /**
   * Enable drawing with mode and config
   */
  enable(config: DrawingConfig): void {
    this.disable(); // Disable current mode

    this.currentMode = config.mode;
    this.currentConfig = config;

    switch (config.mode) {
      case DrawMode.CLICK_TO_PLACE:
        this.enablePlaceable(config);
        break;

      case DrawMode.DRAG:
        this.enableDrag(config);
        break;

      case DrawMode.POINT:
        this.enablePoint(config);
        break;

      default:
        console.warn(`Unknown draw mode: ${config.mode}`);
    }
  }

  /**
   * Disable all drawing
   */
  disable(): void {
    this.placeableHelper.disable();
    this.dragHelper.disable();
    this.pointHelper.disable();

    this.currentMode = null;
    this.currentConfig = null;
  }

  /**
   * Get current mode
   */
  getCurrentMode(): DrawMode | null {
    return this.currentMode;
  }

  /**
   * Check if currently drawing
   */
  isDrawing(): boolean {
    return this.currentMode !== null;
  }

  // ========================================
  // PRIVATE METHODS
  // ========================================

  /**
   * Enable click-to-place mode (Door, Stair, Window...)
   */
  private enablePlaceable(config: DrawingConfig): void {
    this.placeableHelper.enable({
      name: config.name || 'Element',
      imagePath: config.imagePath,
      width: config.width || 100,
      height: config.height || 100,
      previewColor: config.previewColor,
      eventName: config.eventName || 'element-created',
      createDataCallback:
        config.createDataCallback ||
        ((pos) => ({
          identifier: `element_${Date.now()}`,
          type: config.elementType || 'element',
          x: pos.x,
          y: pos.y,
        })),
    });
  }

  /**
   * Enable drag mode (Room - rectangle)
   */
  private enableDrag(config: DrawingConfig): void {
    this.dragHelper.enable({
      minWidth: config.minWidth || 0.1,
      minHeight: config.minHeight || 0.1,
      eventName: config.eventName || 'room-created',
      createDataCallback:
        config.createDataCallback ||
        ((rect) => ({
          mode: 'drag',
          polygon: this.convertRectToPolygon(rect),
          rawRoomData: {
            identifier: `room_${Date.now()}`,
            name: config.name || 'Room',
            type: 'room',
            polygon: this.convertRectToPolygon(rect),
          },
        })),
    });
  }

  /**
   * Enable point mode (Room - polygon)
   */
  private enablePoint(config: DrawingConfig): void {
    this.pointHelper.enable({
      minPoints: config.minPoints || 3,
      eventName: config.eventName || 'room-created',
      createDataCallback:
        config.createDataCallback ||
        ((points) => ({
          mode: 'point',
          polygon: points,
          rawRoomData: {
            identifier: `room_${Date.now()}`,
            name: config.name || 'Room',
            type: 'room',
            polygon: points,
          },
        })),
    });
  }

  /**
   * Convert rectangle to polygon
   */
  private convertRectToPolygon(rect: {
    x: number;
    y: number;
    width: number;
    height: number;
  }): Point[] {
    const { x, y, width, height } = rect;

    return [
      { x, y },
      { x: x + width, y },
      { x: x + width, y: y + height },
      { x, y: y + height },
      { x, y }, // Close polygon
    ];
  }
}
