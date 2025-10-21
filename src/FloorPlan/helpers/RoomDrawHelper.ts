// src/FloorPlan/helpers/RoomDrawHelper.ts
import Konva from 'konva';
import { EventBus } from '../core/EventBus';
import * as THREE from 'three';

export enum DrawMode {
  NONE = 'none',
  DRAG = 'drag', // Kéo thả - vẽ rectangle
  POINT = 'point', // Chấm điểm - vẽ polygon
}

interface Point {
  x: number;
  y: number;
}

interface RoomDrawConfig {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  previewOpacity: number;
  pointRadius: number;
  pointColor: string;
  minPoints: number;
}

const DEFAULT_CONFIG: RoomDrawConfig = {
  fillColor: '#4ade80',
  strokeColor: '#16a34a',
  strokeWidth: 3,
  previewOpacity: 0.8,
  pointRadius: 6,
  pointColor: '#ef4444',
  minPoints: 3,
};

export interface CreatedRoomPayload {
  mode: DrawMode;
  polygon: Point[];
  rawRoomData: any;
}

export class RoomDrawHelper {
  private stage: Konva.Stage;
  private layer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;
  private config: RoomDrawConfig;

  // Drawing state
  private currentMode: DrawMode = DrawMode.NONE;
  private isDrawing: boolean = false;
  private startPoint: Point | null = null;
  private points: Point[] = [];
  private previewShape: Konva.Shape | null = null;
  private pointShapes: Konva.Circle[] = [];

  // Room type information
  private selectedRoomType: any = null;

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number = 1
  ) {
    this.stage = stage;
    this.layer = layer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;
    this.config = { ...DEFAULT_CONFIG };
  }

  /**
   * Enable drawing mode
   */
  public enable(mode: DrawMode): void {
    console.log('RoomDrawHelper: Enabling drawing mode:', mode);
    this.currentMode = mode;
    this.isDrawing = false;
    this.startPoint = null;
    this.points = [];
    this.clearPreview();

    // Set cursor to crosshair for drawing
    if (this.stage && this.stage.container()) {
      this.stage.container().style.cursor = 'crosshair';
      console.log('RoomDrawHelper: Cursor set to crosshair');
    }

    // Add event listeners
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('mouseup', this.handleMouseUp);
    this.stage.on('dblclick', this.handleDblClick);
  }

  /**
   * Disable drawing mode
   */
  public disable(): void {
    console.log('RoomDrawHelper: Disabling drawing mode');
    this.currentMode = DrawMode.NONE;
    this.isDrawing = false;
    this.startPoint = null;
    this.points = [];
    this.clearPreview();

    // Reset cursor to default
    if (this.stage && this.stage.container()) {
      this.stage.container().style.cursor = 'default';
      console.log('RoomDrawHelper: Cursor reset to default');
    }

    // Remove event listeners
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
    this.stage.off('mouseup', this.handleMouseUp);
    this.stage.off('dblclick', this.handleDblClick);
  }

  /**
   * Handle mouse down
   */
  private handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (this.currentMode === DrawMode.NONE) return;

    // Stop event propagation and prevent default to prevent interference
    e.evt.stopPropagation();
    e.evt.preventDefault();

    const pos = this.getCanvasPosition(e);
    if (!pos) return;

    console.log('RoomDrawHelper: Mouse down at', pos);

    if (this.currentMode === DrawMode.DRAG) {
      this.startDragMode(pos);
    } else if (this.currentMode === DrawMode.POINT) {
      this.addPoint(pos);
    }
  };

  /**
   * Handle mouse move
   */
  private handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (this.currentMode === DrawMode.NONE) return;

    // Stop event propagation and prevent default to prevent interference
    e.evt.stopPropagation();
    e.evt.preventDefault();

    const pos = this.getCanvasPosition(e);
    if (!pos) return;

    if (this.currentMode === DrawMode.DRAG && this.isDrawing) {
      this.updateDragPreview(pos);
    } else if (this.currentMode === DrawMode.POINT && this.points.length > 0) {
      this.updatePointPreview(pos);
    }
  };

  /**
   * Handle mouse up
   */
  private handleMouseUp = (): void => {
    if (this.currentMode === DrawMode.DRAG && this.isDrawing) {
      this.completeDragMode();
    }
  };

  /**
   * Handle double click
   */
  private handleDblClick = (): void => {
    if (
      this.currentMode === DrawMode.POINT &&
      this.points.length >= this.config.minPoints
    ) {
      this.completePointMode();
    }
  };

  /**
   * Get canvas position from mouse event
   */
  private getCanvasPosition(
    e: Konva.KonvaEventObject<MouseEvent>
  ): Point | null {
    const stage = e.target.getStage();
    if (!stage) {
      console.log('RoomDrawHelper: getCanvasPosition - no stage');
      return null;
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) {
      console.log('RoomDrawHelper: getCanvasPosition - no pointer position');
      return null;
    }

    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  // ========== DRAG MODE METHODS ==========

  /**
   * Start drag mode
   */
  private startDragMode(pos: Point): void {
    console.log('RoomDrawHelper: Starting drag mode at', pos);
    this.isDrawing = true;
    this.startPoint = pos;

    this.previewShape = new Konva.Rect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      fill: this.config.fillColor,
      stroke: this.config.strokeColor,
      strokeWidth: this.config.strokeWidth / this.scale,
      opacity: this.config.previewOpacity,
      listening: false,
    });

    this.drawGroup.add(this.previewShape);
    this.layer.batchDraw();
    console.log(
      'RoomDrawHelper: Preview rectangle created and added to drawGroup'
    );
  }

  /**
   * Update drag preview
   */
  private updateDragPreview(currentPos: Point): void {
    if (
      !this.startPoint ||
      !this.previewShape ||
      !(this.previewShape instanceof Konva.Rect)
    ) {
      console.log(
        'RoomDrawHelper: updateDragPreview - missing startPoint or previewShape'
      );
      return;
    }

    const width = currentPos.x - this.startPoint.x;
    const height = currentPos.y - this.startPoint.y;

    this.previewShape.width(width);
    this.previewShape.height(height);
    this.layer.batchDraw();
  }

  /**
   * Complete drag mode
   */
  private completeDragMode(): void {
    if (
      !this.startPoint ||
      !this.previewShape ||
      !(this.previewShape instanceof Konva.Rect)
    ) {
      return;
    }

    const rect = this.previewShape;
    const polygon: Point[] = [
      { x: rect.x(), y: rect.y() },
      { x: rect.x() + rect.width(), y: rect.y() },
      { x: rect.x() + rect.width(), y: rect.y() + rect.height() },
      { x: rect.x(), y: rect.y() + rect.height() },
    ];

    console.log('RoomDrawHelper: Drag mode completed, polygon:', polygon);
    this.completeDrawing(polygon);
  }

  // ========== POINT MODE METHODS ==========

  /**
   * Add point in point mode
   */
  private addPoint(pos: Point): void {
    console.log('RoomDrawHelper: Adding point at', pos);
    this.points.push(pos);

    // Create point visual indicator
    const pointShape = new Konva.Circle({
      x: pos.x,
      y: pos.y,
      radius: this.config.pointRadius / this.scale,
      fill: this.config.pointColor,
      stroke: '#ffffff',
      strokeWidth: 2 / this.scale,
      listening: false,
    });

    this.pointShapes.push(pointShape);
    this.drawGroup.add(pointShape);

    // Update preview polygon
    this.updatePointPreview(pos);
    this.layer.batchDraw();
  }

  /**
   * Update point preview
   */
  private updatePointPreview(currentPos: Point): void {
    if (this.points.length === 0) return;

    // Clear existing preview
    if (this.previewShape) {
      this.previewShape.destroy();
    }

    // Create preview polygon
    const previewPoints = [...this.points, currentPos];
    if (previewPoints.length >= 2) {
      this.previewShape = new Konva.Line({
        points: previewPoints.flatMap((p) => [p.x, p.y]),
        stroke: this.config.strokeColor,
        strokeWidth: this.config.strokeWidth / this.scale,
        opacity: this.config.previewOpacity,
        closed: false,
        listening: false,
      });

      this.drawGroup.add(this.previewShape);
      this.layer.batchDraw();
    }
  }

  /**
   * Complete point mode
   */
  private completePointMode(): void {
    if (this.points.length < this.config.minPoints) {
      console.log('RoomDrawHelper: Not enough points for polygon');
      return;
    }

    console.log('RoomDrawHelper: Point mode completed, polygon:', this.points);
    this.completeDrawing(this.points);
  }

  // ========== COMMON METHODS ==========

  /**
   * Complete drawing and emit event
   */
  private completeDrawing(polygon: Point[]): void {
    if (polygon.length < this.config.minPoints) {
      console.log('RoomDrawHelper: Polygon has insufficient points');
      return;
    }

    const rawRoomData = this.convertToRawRoomData(polygon);
    console.log(
      'RoomDrawHelper: Raw room data transform:',
      rawRoomData.transform
    );
    console.log('RoomDrawHelper: Raw room data:', rawRoomData);
    const payload: CreatedRoomPayload = {
      mode: this.currentMode,
      polygon,
      rawRoomData,
    };

    console.log(
      'RoomDrawHelper: Emitting room-drawn event with payload:',
      payload
    );
    this.eventBus.emit('room-drawn', payload);

    // Clear drawing state
    this.clearPreview();
    this.points = [];
    this.isDrawing = false;
    this.startPoint = null;
  }

  /**
   * Convert polygon to RawRoomData format
   */
  private convertToRawRoomData(polygon: Point[]): any {
    // For new room, transform should be at origin (0, 0)
    // The polygon points will be relative to this origin
    console.log('RoomDrawHelper: Creating new room transform at origin (0, 0)');
    console.log('  Polygon points:', polygon);

    // Create transform matrix (identity matrix with translation at origin)
    const transform = new THREE.Matrix4();
    transform.setPosition(0, 0, 0); // Origin at (0, 0, 0)

    // Convert transform to array
    const transformArray = new Array(16);
    transform.toArray(transformArray);

    console.log('RoomDrawHelper: Transform matrix for new room:');
    console.log('  Transform array:', transformArray);
    console.log(
      '  transform[12] (X position):',
      transformArray[12],
      '(should be 0)'
    );
    console.log(
      '  transform[13] (Y position):',
      transformArray[13],
      '(should be 0)'
    );
    console.log(
      '  transform[14] (Z position):',
      transformArray[14],
      '(should be 0)'
    );

    // Create walls from polygon
    const walls = this.createWallsFromPolygon(polygon);
    console.log('room type: ', this.selectedRoomType);
    console.log('room name: ', this.selectedRoomType?.name);
    console.log('room color: ', this.selectedRoomType?.color);
    console.log('room id: ', this.selectedRoomType?.id);

    return {
      identifier: `room_${Date.now()}`,
      category: { room: {} },
      story: 'default',
      parentIdentifier: null,
      transform: transformArray,
      name: this.selectedRoomType?.name || 'New Room',
      floors: [
        {
          identifier: `floor_${Date.now()}`,
          category: { floor: {} },
          story: 'default',
          parentIdentifier: `room_${Date.now()}`,
          transform: transformArray,
          dimensions: [0, 0, 0], // Floor doesn't need specific dimensions
          polygonCorners: polygon.map((p) => [p.x, p.y, 0]), // Convert to 3D coordinates
        },
      ],
      walls: walls,
    };
  }

  /**
   * Create walls from polygon points
   */
  private createWallsFromPolygon(polygon: Point[]): any[] {
    const walls = [];

    for (let i = 0; i < polygon.length; i++) {
      const start = polygon[i];
      const end = polygon[(i + 1) % polygon.length];

      // Calculate wall center
      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;

      // Calculate wall length
      const length = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2);

      // Calculate rotation angle
      const angle = Math.atan2(end.y - start.y, end.x - start.x);

      // Create wall transform
      const wallTransform = new THREE.Matrix4();
      wallTransform.setPosition(centerX, 0, centerY);
      wallTransform.makeRotationY(angle);

      const wallTransformArray = new Array(16);
      wallTransform.toArray(wallTransformArray);

      walls.push({
        identifier: `wall_${Date.now()}_${i}`,
        category: { wall: {} },
        story: 'default',
        parentIdentifier: `room_${Date.now()}`,
        transform: wallTransformArray,
        dimensions: [length, 3000, 200], // [length, height, thickness] as array
      });
    }

    return walls;
  }

  /**
   * Clear preview shapes
   */
  private clearPreview(): void {
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
    }

    this.pointShapes.forEach((shape) => shape.destroy());
    this.pointShapes = [];

    this.layer.batchDraw();
  }

  /**
   * Undo last point (for point mode)
   */
  public undoLastPoint(): void {
    if (this.currentMode === DrawMode.POINT && this.points.length > 0) {
      this.points.pop();

      if (this.pointShapes.length > 0) {
        const lastShape = this.pointShapes.pop();
        lastShape?.destroy();
      }

      // Update preview
      if (this.points.length > 0) {
        const lastPoint = this.points[this.points.length - 1];
        this.updatePointPreview(lastPoint);
      } else {
        this.clearPreview();
      }

      this.layer.batchDraw();
    }
  }

  /**
   * Cancel current drawing
   */
  public cancelDrawing(): void {
    this.clearPreview();
    this.points = [];
    this.isDrawing = false;
    this.startPoint = null;
  }

  /**
   * Finish drawing (for point mode)
   */
  public finishDrawing(): void {
    if (
      this.currentMode === DrawMode.POINT &&
      this.points.length >= this.config.minPoints
    ) {
      this.completePointMode();
    }
  }

  /**
   * Get current drawing mode
   */
  public getCurrentMode(): DrawMode {
    return this.currentMode;
  }

  /**
   * Set room type for drawing
   */
  public setRoomType(roomType: any): void {
    this.selectedRoomType = roomType;
    console.log('RoomDrawHelper: Room type set to:', roomType);
  }

  /**
   * Get current room type
   */
  public getRoomType(): any {
    return this.selectedRoomType;
  }

  /**
   * Check if currently drawing
   */
  public isCurrentlyDrawing(): boolean {
    return this.isDrawing || this.points.length > 0;
  }

  /**
   * Get current points count
   */
  public getPointsCount(): number {
    return this.points.length;
  }
}
