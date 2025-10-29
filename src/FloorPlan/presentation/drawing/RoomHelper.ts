/**
 * RoomHelper.ts
 * Room drawing helper - sử dụng composition để combine Drag và Point mode
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Room } from '../../domain/models/FloorPlan';
import { DragDrawingHelper } from './DragDrawingHelper';
import { PointDrawingHelper } from './PointDrawingHelper';
import { Point } from './BaseDrawingHelper';

export enum RoomDrawMode {
  DRAG = 'drag',
  POINT = 'point',
}

export interface CreatedRoomPayload {
  mode: RoomDrawMode;
  polygon: Point[];
  rawRoomData: any;
}

export class RoomHelper {
  private stage: Konva.Stage;
  private layer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  private currentMode: RoomDrawMode | null = null;
  private selectedRoomType: any = null;

  // Composition: sử dụng 2 helpers
  private dragHelper: DragDrawingHelper;
  private pointHelper: PointDrawingHelper;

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

    // Initialize helpers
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

    // Setup callbacks
    this.setupCallbacks();
  }

  /**
   * Enable room drawing with specific mode and room type
   */
  enable(mode: RoomDrawMode, roomType?: any): void {
    // Disable current mode
    this.disable();

    this.currentMode = mode;
    this.selectedRoomType = roomType;

    if (mode === RoomDrawMode.DRAG) {
      // Enable drag mode
      this.dragHelper.enable({
        minWidth: 0.1,
        minHeight: 0.1,
        eventName: 'room-created',
        createDataCallback: (rect) =>
          this.createRoomData('drag', this.convertRectToPolygon(rect)),
      });
    } else if (mode === RoomDrawMode.POINT) {
      // Enable point mode
      this.pointHelper.enable({
        minPoints: 3,
        eventName: 'room-created',
        createDataCallback: (points) => this.createRoomData('point', points),
      });
    }
  }

  /**
   * Disable room drawing
   */
  disable(): void {
    this.currentMode = null;
    this.selectedRoomType = null;
    this.dragHelper.disable();
    this.pointHelper.disable();
  }

  /**
   * Get current mode
   */
  getCurrentMode(): RoomDrawMode | null {
    return this.currentMode;
  }

  /**
   * Check if currently drawing
   */
  isCurrentlyDrawing(): boolean {
    return this.currentMode !== null;
  }

  /**
   * Set room type
   */
  setRoomType(roomType: any): void {
    this.selectedRoomType = roomType;
  }

  /**
   * Finish drawing (for point mode)
   */
  finishDrawing(): void {
    // Placeholder - pointHelper sẽ tự handle dblclick
  }

  /**
   * Setup callbacks for helpers
   */
  private setupCallbacks(): void {
    // Drag helper sẽ emit event trực tiếp
    // Point helper sẽ emit event trực tiếp
    // EventBus sẽ handle ở nơi khác
  }

  /**
   * Create room data from polygon
   */
  private createRoomData(
    mode: 'drag' | 'point',
    polygon: Point[]
  ): CreatedRoomPayload {
    // Calculate center
    const center = this.calculatePolygonCenter(polygon);

    // Create room data
    const rawRoomData = {
      identifier: `room_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: this.selectedRoomType?.name || 'Room',
      type: 'room',
      polygon: polygon,
      center: center,
      transform: new Array(16).fill(0),
      ...(this.selectedRoomType && {
        roomType: this.selectedRoomType.id,
        fillColor: this.selectedRoomType.color,
        icon: this.selectedRoomType.icon,
      }),
    };

    return {
      mode: mode as RoomDrawMode,
      polygon,
      rawRoomData,
    };
  }

  /**
   * Calculate polygon center
   */
  private calculatePolygonCenter(points: Point[]): Point {
    if (points.length === 0) return { x: 0, y: 0 };

    const sum = points.reduce(
      (acc, p) => ({
        x: acc.x + p.x,
        y: acc.y + p.y,
      }),
      { x: 0, y: 0 }
    );

    return {
      x: sum.x / points.length,
      y: sum.y / points.length,
    };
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
