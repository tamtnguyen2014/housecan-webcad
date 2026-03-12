// src/FloorPlan/helpers/RoomDrawHelper.ts
import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import * as THREE from 'three';
import { Point } from '../../types';
import { DragConfig } from '../drawing/DragDrawingHelper';
import { PointConfig } from '../drawing/PointDrawingHelper';

// Lấy Snap logic dùng chung
import { SnapHelper } from './SnapHelper';

// Flow mới: Imports cho RoomHandler và RoomEntity
import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';
import { WallHandler } from '../../../Optiframe/Handler/WallHandler';
import { RoomItem, Category } from '../../../Services';
import { Point2D, MathUtils } from '../../../Optiframe/Utils/MathUtils';
import { RoomEntity } from '../../../Optiframe/Entity/RoomEntity';
import { convertItemToType } from '../../../Optiframe/Utils/TypeUtils';
import { RoomData } from '../../types';
import { CreateEntityCommand } from '../../../Manager/Command/CreateEntityCommand';
import { Invoker } from '../../../Manager/Command/Invoker';

// Type definitions
export enum DrawMode {
  NONE = 'none',
  DRAG = 'drag', // Kéo thả - vẽ rectangle
  POINT = 'point', // Chấm điểm - vẽ polygon
  ROOF = 'roof', // Chấm điểm - vẽ mái
}

export interface RoomDrawConfig {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  previewOpacity: number;
  pointRadius: number;
  pointColor: string;
  minPoints: number;
}

import { ViewerConfig } from '../../constants/ViewerConfig';

const DEFAULT_CONFIG: RoomDrawConfig = {
  fillColor: '#4ade80',
  strokeColor: ViewerConfig.COLORS.WALL,
  strokeWidth: 3,
  previewOpacity: 0.8,
  pointRadius: 6,
  pointColor: '#ef4444',
  minPoints: 3,
};

export interface CreatedRoomPayload {
  mode: DrawMode;
  polygon: Point[];
  rawRoomData: any; // Flow cũ (bắt buộc để backward compatibility)
  roomEntity?: RoomEntity; // Flow mới (optional, ưu tiên nếu có)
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
    // console.log('[ROOM DRAW ENABLE]')
    // console.log('  Stage:', this.stage)
    // console.log('  DrawGroup:', this.drawGroup)
    // console.log('  DrawGroup children:', this.drawGroup.children.length)

    this.currentMode = mode;
    this.isDrawing = false;
    this.startPoint = null;
    this.points = [];
    this.clearPreview();

    // Set cursor to crosshair for drawing
    if (this.stage && this.stage.container()) {
      this.stage.container().style.cursor = 'crosshair';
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

    // console.log('[MOUSE DOWN]')
    // console.log('  DrawGroup children:', this.drawGroup.children.length)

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
    // console.log('[START DRAG MODE]')
    // console.log('  DrawGroup children before:', this.drawGroup.children.length)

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

    // console.log('  DrawGroup children after:', this.drawGroup.children.length)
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
      console.log('[ROOM] Polygon has insufficient points');
      return;
    }

    // console.log('[COMPLETE DRAWING]')
    // console.log('  DrawGroup children before clear:', this.drawGroup.children.length)

    const rawRoomData = this.convertToRawRoomData(polygon);

    const payload: CreatedRoomPayload = {
      mode: this.currentMode,
      polygon,
      rawRoomData,
    };

    // Log một lần duy nhất trước khi emit
    if (payload.roomEntity) {
      console.log('[📤 EMIT] Emitting room-drawn (FLOW MỚI):', {
        mode: payload.mode,
        roomEntityIdentifier: payload.roomEntity.identifier,
        roomEntityName: payload.roomEntity.name,
        backgroundColor: payload.roomEntity.backgroundColor,
        wallColor: payload.roomEntity.wallColor,
      });
    } else {
      console.log('[📤 EMIT] Emitting room-drawn (FLOW CŨ):', {
        mode: payload.mode,
        hasRawRoomData: !!payload.rawRoomData,
      });
    }

    this.eventBus.emit('room-drawn', payload);

    // Clear drawing state
    this.clearPreview();
    this.points = [];
    this.isDrawing = false;
    this.startPoint = null;

    // console.log('  DrawGroup children after clear:', this.drawGroup.children.length)
  }

  /**
   * Convert polygon to RawRoomData format
   */
  private convertToRawRoomData(polygon: Point[]): any {
    // For new room, transform should be at origin (0, 0)
    // The polygon points will be relative to this origin

    // Create transform matrix (identity matrix with translation at origin)
    const transform = new THREE.Matrix4();
    transform.setPosition(0, 0, 0); // Origin at (0, 0, 0)

    // Convert transform to array
    const transformArray = new Array(16);
    transform.toArray(transformArray);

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
      key: this.selectedRoomType?.key || undefined, // Save room key for color mapping
      menuId: this.selectedRoomType?.id || undefined, // Save menu ID from room_menu.json (e.g., '10017')
      background_color: this.selectedRoomType?.background_color || undefined, // Save background color from menu JSON
      wall_color: this.selectedRoomType?.wall_color || undefined, // Save wall color from menu JSON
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
      const angle = -Math.atan2(end.y - start.y, end.x - start.x);

      // Create wall transform
      // NOTE: makeRotationY() tạo rotation matrix và thay thế toàn bộ matrix,
      // nên phải gọi makeRotationY() TRƯỚC setPosition()
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY(angle);
      wallTransform.setPosition(centerX, 0, -centerY);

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
/// thiennhan start
/**
 * Create drag config for room drawing
 * Used by DragDrawingHelper
 * ✅ Updated: Hỗ trợ cả roomItem (flow mới) và roomType (flow cũ)
 */
export function createDragRoomConfig(
  roomItemOrType?: RoomItem | any
): DragConfig {
  return {
    eventName: 'room-drawn',
    getWallSegments: () => SnapHelper.getArchitecturalWallSegments(),
    getSnapPoints: () => SnapHelper.getArchitecturalSnapPoints(),
    createDataCallback: ({ startPos, endPos }) => {
      // Convert 2 points to polygon (rectangle)
      const polygon: Point[] = [
        { x: startPos.x, y: startPos.y },
        { x: endPos.x, y: startPos.y },
        { x: endPos.x, y: endPos.y },
        { x: startPos.x, y: endPos.y },
      ];

      // ✅ Flow mới: Tạo RoomEntity nếu có roomItem
      let roomEntity: RoomEntity | undefined;
      const roomHandler = RoomHandler.getInstance();
      const polygon2D: Point2D[] = polygon.map((p) => ({ x: p.x, y: p.y }));

      if (
        roomItemOrType &&
        'category' in roomItemOrType &&
        roomItemOrType.category === Category.ROOM
      ) {
        const roomItem = roomItemOrType as RoomItem;
        const params = { polygon: polygon2D, item: roomItem };

        const command = new CreateEntityCommand(
          roomHandler,
          params,
          (h: any, p) => h.createFromPolygon(p.polygon, p.item)
        );
        Invoker.getInstance().setCommand(command);
        Invoker.getInstance().executeCommand();

        roomEntity = command.getEntity();
      } else {
        // Fallback for old flow or no item
      }

      // ⚠️ Flow cũ: Tạo rawRoomData
      const roomType =
        roomItemOrType && 'category' in roomItemOrType
          ? convertItemToType(roomItemOrType as RoomItem)
          : roomItemOrType;
      const rawRoomData = convertToRawRoomData(polygon, roomType);

      // Return data
      return {
        mode: DrawMode.DRAG,
        polygon,
        rawRoomData,
        roomEntity,
        element: roomEntity || rawRoomData,
      };
    },
  };
}

/**
 * Create point config for room drawing
 * Used by PointDrawingHelper
 * ✅ Updated: Hỗ trợ cả roomItem (flow mới) và roomType (flow cũ)
 */
export function createPointRoomConfig(
  roomItemOrType?: RoomItem | any
): PointConfig {
  return {
    minPoints: 3,
    eventName: 'room-drawn',
    getWallSegments: () => SnapHelper.getArchitecturalWallSegments(),
    getSnapPoints: () => SnapHelper.getArchitecturalSnapPoints(),
    createDataCallback: (points: Point[]) => {
      // ✅ Flow mới: Tạo RoomEntity nếu có roomItem
      let roomEntity: RoomEntity | undefined;
      const roomHandler = RoomHandler.getInstance();
      const polygon2D: Point2D[] = points.map((p) => ({ x: p.x, y: p.y }));

      if (
        roomItemOrType &&
        'category' in roomItemOrType &&
        roomItemOrType.category === Category.ROOM
      ) {
        const roomItem = roomItemOrType as RoomItem;
        const params = { polygon: polygon2D, item: roomItem };

        const command = new CreateEntityCommand(
          roomHandler,
          params,
          (h: any, p) => h.createFromPolygon(p.polygon, p.item)
        );
        Invoker.getInstance().setCommand(command);
        Invoker.getInstance().executeCommand();

        roomEntity = command.getEntity();
      }

      // ⚠️ Flow cũ: Tạo rawRoomData
      const roomType =
        roomItemOrType && 'category' in roomItemOrType
          ? convertItemToType(roomItemOrType as RoomItem)
          : roomItemOrType;
      const rawRoomData = convertToRawRoomData(points, roomType);

      return {
        mode: DrawMode.POINT,
        polygon: points,
        rawRoomData,
        roomEntity,
        element: roomEntity || rawRoomData,
      };
    },
  };
}

/**
 * Create point config for roof drawing
 */
export function createPointRoofConfig(
  getSnapPoints?: () => Point[]
): PointConfig {
  return {
    minPoints: 3,
    eventName: 'roof-drawn',
    getSnapPoints: getSnapPoints,
    snapThreshold: 15,
    createDataCallback: (points: Point[]) => {
      console.log('[ROOF DRAWN] points:', points);
      return {
        mode: DrawMode.ROOF,
        polygon: points,
        overhang: 2, // Mặc định overhang
      };
    },
  };
}

/**
 * Convert polygon to RawRoomData format
 */
function convertToRawRoomData(polygon: Point[], roomType?: any): any {
  // For new room, transform should be at origin (0, 0)
  // The polygon points will be relative to this origin

  // Create transform matrix (identity matrix with translation at origin)
  const transform = new THREE.Matrix4();
  transform.setPosition(0, 0, 0); // Origin at (0, 0, 0)

  // Convert transform to array
  transform.elements[6] = -1;
  const transformArray = new Array(16);
  transform.toArray(transformArray);

  // Create walls from polygon
  const walls = createWallsFromPolygon(polygon);

  return {
    identifier: `room_${Date.now()}`,
    category: { room: {} },
    story: 'default',
    parentIdentifier: null,
    transform: transformArray,
    name: roomType?.name || 'New Room',
    key: roomType?.key || undefined, // Save room key for color mapping
    background_color: (roomType as any)?.background_color || undefined, // Save background color from menu JSON
    wall_color: (roomType as any)?.wall_color || undefined, // Save wall color from menu JSON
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
function createWallsFromPolygon(polygon: Point[]): any[] {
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
    const angle = -Math.atan2(end.y - start.y, end.x - start.x);

    // Create wall transform
    // NOTE: makeRotationY() tạo rotation matrix và thay thế toàn bộ matrix,
    // nên phải gọi makeRotationY() TRƯỚC setPosition()
    const wallTransform = new THREE.Matrix4();
    wallTransform.makeRotationY(angle);
    wallTransform.setPosition(centerX, 0, -centerY);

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
 * Room type color mapping based on key
 * Maps room keys from SidebarLeft to background colors
 */
// export const ROOM_TYPE_COLOR_MAP: Record<string, string> = {
//   bedroom: '#e3f2fd', // Light Blue - 洋室
//   japanese: '#e8f5e8', // Light Green - 和室
//   entrance: '#e1f5fe', // Light Cyan - 玄関
//   porch: '#f3e5f5', // Light Purple - ポーチ
//   garage: '#efebe9', // Light Brown - ガレージ
//   living: '#fff9c4', // Light Yellow - リビング
//   dining: '#fff8e1', // Light Cream - ダイニング
//   kitchen: '#fff3e0', // Light Orange - キッチン
//   living_dining: '#d4edda', // Light Mint - リビングダイニング
//   living_dining_kitchen: '#ffeaa7', // Light Gold - LDK
//   bathroom: '#c8e6c9', // Light Green 2 - 浴室
//   toilet: '#a5d6a7', // Medium Light Green - トイレ
//   washroom: '#e0f2f1', // Light Teal - 洗面所
//   corridor: '#f5f5f5', // Light Gray - 廊下
//   balcony: '#bbdefb', // Medium Light Blue - バルコニー
//   tokonoma: '#fff59d', // Light Amber - 床の間
//   engawa: '#e1bee7', // Medium Light Purple - 縁側
//   loft: '#fce4ec', // Light Pink - 吹き抜け
//   storage: '#e0e0e0', // Medium Light Gray - 収納
//   earth_floor: '#d7ccc8', // Medium Light Brown - 土間

// };

// /**
//  * Get room color based on room key
//  * @param roomKey - The room key (e.g., 'bedroom', 'kitchen', etc.)
//  * @returns Color string or null if not found
//  */
// export function getRoomTypeColor(roomKey: string | undefined): string | null {
//   // This function is kept for backward compatibility
//   // But now colors should come from background_color in menu JSON
//   // Only use this as fallback if background_color is not available
//   if (!roomKey) return null;

//   // Try exact key match first (e.g., "10011_room")
//   const exactMatch = ROOM_TYPE_COLOR_MAP[roomKey.toLowerCase()];
//   if (exactMatch) return exactMatch;

//   // Try to extract base key from format "10011_room" -> "living_dining_kitchen"
//   // This handles keys from menu JSON like "10011_room"
//   const keyParts = roomKey.toLowerCase().split('_');
//   if (keyParts.length >= 2) {
//     // For keys like "10011_room", try to map based on ID
//     // Map common room IDs to their color names
//     const roomIdMappings: Record<string, string> = {
//       '10002': 'bedroom', // Western Style Room
//       '10003': 'japanese', // Japanese Style Room
//       '10004': 'entrance', // Entrance
//       '10005': 'porch', // Porch
//       '10006': 'garage', // Garage
//       '10007': 'living', // Living Room
//       '10008': 'dining', // Dining Room
//       '10009': 'kitchen', // Kitchen
//       '10010': 'living_dining', // Living & Dining
//       '10011': 'living_dining_kitchen', // LDK
//       '10012': 'bathroom', // Bathroom
//       '10013': 'toilet', // Toilet
//       '10014': 'washroom', // Washroom
//       '10015': 'corridor', // Corridor
//       '10016': 'balcony', // Balcony
//       '10017': 'tokonoma', // Tokonoma
//       '10018': 'engawa', // Engawa
//       '10019': 'loft', // Loft
//       '10020': 'storage', // Storage
//       '10021': 'earth_floor', // Earth Floor
//     };

//     const roomId = keyParts[0];
//     const mappedKey = roomIdMappings[roomId];
//     if (mappedKey) {
//       return ROOM_TYPE_COLOR_MAP[mappedKey] || null;
//     }
//   }

//   return null;
// }
/**
 * Filters out collinear points from a list of points.
 * Keeps only corner points (where the direction changes significantly).
 */
function filterCollinearPoints(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const result: Point[] = [];
  const epsilon = 1e-4;

  for (let i = 0; i < points.length; i++) {
    const prev = points[(i - 1 + points.length) % points.length];
    const curr = points[i];
    const next = points[(i + 1) % points.length];

    // Normalize vectors
    const v1 = { x: curr.x - prev.x, y: curr.y - prev.y };
    const v2 = { x: next.x - curr.x, y: next.y - curr.y };

    const mag1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
    const mag2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

    if (mag1 < 0.001 || mag2 < 0.001) {
      result.push(curr);
      continue;
    }

    // Dot product of normalized vectors
    const dot = (v1.x * v2.x + v1.y * v2.y) / (mag1 * mag2);

    // If absolute dot is close to 1, vectors are in same or opposite direction (collinear)
    if (Math.abs(Math.abs(dot) - 1) > epsilon) {
      result.push(curr);
    }
  }
  return result;
}
