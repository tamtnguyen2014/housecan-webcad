// src/Optiframe/Handler/RoomHandler.ts
import { EntityHandler } from './EntityHandler';
import { RoomEntity } from '../Entity/RoomEntity';
import { WallEntity } from '../Entity/WallEntity';
import { RoomItem, BaseItem, Category } from '../../Services';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { Point2D, MathUtils } from '../Utils/MathUtils';
import * as THREE from 'three';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { SnapManager } from '../../FloorPlan/utils/SnapManager';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
// Constants - CHỈ dùng cho Room
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b';
const ROOM_NAME = 'room-shape';
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;

/**
 * Handler cho RoomEntity
 * Xử lý tạo RoomEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class RoomHandler extends EntityHandler<RoomEntity> {
  // ========== SINGLETON PATTERN ==========
  private static instance: RoomHandler | null = null;

  /**
   * Get singleton instance của RoomHandler
   * @returns RoomHandler instance
   */
  static getInstance(): RoomHandler {
    if (!RoomHandler.instance) {
      RoomHandler.instance = new RoomHandler();
    }
    return RoomHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (RoomHandler.instance) {
      RoomHandler.instance.clear();
      RoomHandler.instance = null;
    }
  }

  // ========== ROOM-SPECIFIC PROPERTIES ==========
  private snapManager?: SnapManager;
  private isSnapActive: boolean = false;
  private currentSnapValue: string = '1';
  private gridModule: number = ViewerConfig.GRID.DEFAULT_MODULE;
  private roomContainers: Map<string, Konva.Group> = new Map();
  private transformer: Konva.Transformer | null = null;
  private selectedRoomId: string | null = null;
  private roomsBeingUpdated: Set<string> = new Set(); // Track rooms đang được update để tránh vòng lặp
  private roomClusterMode: boolean = false;
  private selectedRoomCluster: Set<string> = new Set();
  private floorPlan: any = null; // Reference to FloorPlan
  private selectedRoomGroups: Map<string, Konva.Group> = new Map(); // Track selected rooms (room id -> konva group)
  private selectedRooms: Map<string, RoomEntity> = new Map(); // Track selected room entities (room id -> room entity)
  private firstSelectedRoomId: string | null = null; // Track phòng được select đầu tiên
  private cachedPolygonCorners: Point2D[] | null = null; // Cache polygon corners của cluster (world coordinates)
  private previewShape: Konva.Line | null = null; // Preview shape từ cachedPolygonCorners
  private readonly CLUSTER_MODE_BACKGROUND_COLOR = '#00A5CF'; // Màu cho preview shape
  private readonly ADJACENCY_THRESHOLD = 0.2; // Threshold để kiểm tra liền kề (meters)

  /**
   * Private constructor để đảm bảo chỉ có thể tạo instance qua getInstance()
   */
  private constructor() {
    super();
  }
  

  // ========== OVERRIDE setRenderingContext ==========
  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);

    // Initialize SnapManager (chỉ Room cần)
    this.snapManager = new SnapManager(
      15,
      ViewerConfig.GRID.DEFAULT_MODULE,
      scale,
      0.5
    );

    // Listen for snap events (chỉ Room cần)
    this.eventBus?.on('snap-state-changed', (isActive: boolean) => {
      this.isSnapActive = isActive;
      this.snapManager?.setEnabled(isActive);
    });

    this.eventBus?.on('snap-value-changed', (snapValue: string) => {
      this.currentSnapValue = snapValue;
      const numericValue = this.snapManager?.parseSnapValue(snapValue);
      if (numericValue !== undefined) {
        this.snapManager?.setSnapValue(numericValue);
      }
    });

    this.eventBus?.on('grid-module-changed', (module: number) => {
      this.gridModule = module;
      this.snapManager?.setGridModule(module);
    });

    // ✅ Listen for stage click to clear selection when clicking outside
    const stage = konvaLayer.getStage();
    if (stage) {
      // Remove existing listener to avoid duplicates
      stage.off('click.clearRoomSelection');
      // Add listener with namespace to allow easy removal
      stage.on('click.clearRoomSelection', (e: Konva.KonvaEventObject<MouseEvent>) => {
        // Chỉ clear nếu click vào stage/layer, không phải vào room group
        const target = e.target;
        const targetType = target.getType();
        
        // Kiểm tra xem target có phải là room group không
        // Nếu target là Group và có id, check xem id đó có trong entities không
        let isRoomGroup = false;
        if (target instanceof Konva.Group && target.id()) {
          const targetId = target.id();
          isRoomGroup = this.entities.items.some(room => room.identifier === targetId);
        }
        
        // Nếu click vào stage hoặc layer (không phải room group), clear selection
        if ((targetType === 'Stage' || targetType === 'Layer') && !isRoomGroup) {
          if (this.selectedRoomId) {
            console.log('[ROOM HANDLER] Click outside room, clearing selection');
            this.selectedRoomId = null;
            this.destroyTransformer();
            // Clear rotation control
            this.clearRotationControl('');
            this.konvaLayer?.batchDraw();
          }
        }
      });
    }
  }

  createFromJson(rawData: any, rotation: number): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(rawData); // TODO: Create SetEntityFromRawData method
    return roomEntity;
  }

  // ========== OVERRIDE RENDER ==========
  /**
   * Override render để attach event handlers cho room
   */
  render(entity: RoomEntity): void {
    // Gọi parent render để thực hiện render cơ bản
    super.render(entity);

    // Attach event handlers cho room group sau khi đã được add vào konvaGroup
    // Sử dụng setTimeout để đảm bảo group đã được add vào konvaGroup
    setTimeout(() => {
      const entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (entityGroup) {
        // Update room.group reference
        entity.group = entityGroup;
        this.setupRoomEventHandlers(entityGroup, entity);
      }
    }, 0);
  }

  // ========== IMPLEMENT ABSTRACT METHODS ==========

  validate(entity: RoomEntity): boolean {
    if (!entity.polygon || entity.polygon.length < 3) {
      console.warn('RoomEntity must have at least 3 polygon points');
      return false;
    }

    if (!entity.name || entity.name.trim() === '') {
      console.warn('RoomEntity must have a name');
      return false;
    }

    return true;
  }

  clear(): void {
    this.roomContainers.forEach(container => container.destroy());
    this.roomContainers.clear();
    
    // ✅ Remove stage click listener when clearing
    const stage = this.konvaLayer?.getStage();
    if (stage) {
      stage.off('click.clearRoomSelection');
    }
    
    // ✅ Clear selection and destroy transformer
    this.selectedRoomId = null;
    this.destroyTransformer();
  }

  // ========== ROOM-SPECIFIC METHODS (không có trong EntityHandler) ==========

  /**
   * Tìm room entity chứa một point
   * Tương tự FloorPlan.findRoomContainingPoint() nhưng tìm trong RoomEntity collection
   * @param pointX - X coordinate in stage/world space
   * @param pointY - Y coordinate in stage/world space
   * @returns RoomEntity chứa point hoặc null
   */
  findRoomContainingPoint(pointX: number, pointY: number): RoomEntity | null {
    console.log('[🔍 RoomHandler] Finding room containing point:', {
      pointX,
      pointY,
      totalRooms: this.entities.items.length,
    });

    // ✅ Log tất cả room entities để debug
    console.log('[📋 RoomHandler] All room entities:', this.entities.items.map(room => ({
      identifier: room.identifier,
      name: room.name,
      status: room.status,
      polygonLength: room.polygon?.length || 0,
      center: room.center,
      areaSquareMeters: room.areaSquareMeters,
    })));

    for (const roomEntity of this.entities.items) {
      console.log(`[🔎 RoomHandler] Checking room entity:`, {
        identifier: roomEntity.identifier,
        name: roomEntity.name,
        status: roomEntity.status,
        polygonLength: roomEntity.polygon?.length || 0,
        hasPolygon: !!roomEntity.polygon,
        center: roomEntity.center,
        areaSquareMeters: roomEntity.areaSquareMeters,
        transform: roomEntity.transform.toArray(),
      });

      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) {
        console.log(`[⏭️ RoomHandler] Skipping room ${roomEntity.identifier}:`, {
          status: roomEntity.status,
          hasPolygon: !!roomEntity.polygon,
          polygonLength: roomEntity.polygon?.length || 0,
        });
        continue;
      }

      // Transform polygon theo transform matrix của room
      const transformData = MathUtils.extractTransformData(roomEntity.transform.toArray());
      
      console.log(`[🔄 RoomHandler] Transforming polygon for room ${roomEntity.identifier}:`, {
        originalPolygon: roomEntity.polygon,
        transformData,
      });

      const transformedPolygon = roomEntity.polygon.map((p: Point2D) => {
        const radians = (transformData.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        const rotatedX = p.x * cos - p.y * sin;
        const rotatedY = p.x * sin + p.y * cos;

        return {
          x: rotatedX + transformData.posX,
          y: rotatedY + transformData.posZ,
        };
      });

      console.log(`[📍 RoomHandler] Transformed polygon for room ${roomEntity.identifier}:`, {
        transformedPolygon,
        point: { x: pointX, y: pointY },
      });

      // Check xem point có nằm trong transformed polygon không
      const isInside = MathUtils.isPointInPolygon({ x: pointX, y: pointY }, transformedPolygon);
      
      console.log(`[✅ RoomHandler] Containment check result for room ${roomEntity.identifier}:`, {
        roomName: roomEntity.name,
        roomIdentifier: roomEntity.identifier,
        isInside,
        polygonPoints: roomEntity.polygon.length,
        transformData,
        point: { x: pointX, y: pointY },
        transformedPolygon,
      });

      if (isInside) {
        console.log(`[🎯 RoomHandler] ✅ FOUND containing room:`, {
          identifier: roomEntity.identifier,
          name: roomEntity.name,
          status: roomEntity.status,
          center: roomEntity.center,
          areaSquareMeters: roomEntity.areaSquareMeters,
          polygonLength: roomEntity.polygon.length,
        });
        return roomEntity;
      } else {
        console.log(`[❌ RoomHandler] Point NOT inside room ${roomEntity.identifier} (${roomEntity.name})`);
      }
    }

    console.log('[❌ RoomHandler] No room found containing point');
    return null;
  }

  /**
   * Add RoomEntity vào collection
   */
  addEntity(roomEntity: RoomEntity): void {
    this.entities.add(roomEntity);
  }

  /**
   * Tạo RoomEntity từ polygon khi vẽ
   * CHỈ Room có method này, không phải tất cả entities
   */
  createFromPolygon(polygon: Point2D[], item: BaseItem): RoomEntity {
    if (item.category !== Category.ROOM) {
      throw new Error('Item must be a RoomItem');
    }

    const roomItem = item as RoomItem;
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(roomItem);

    // Set polygon và tính toán các properties liên quan
    roomEntity.setPolygon(polygon);

    this.entities.add(roomEntity);
    return roomEntity;
  }

  // ========== PRIVATE ROOM-SPECIFIC METHODS ==========

  private getRoomColor(room: RoomEntity): string {
    return room.backgroundColor || ROOM_COLOR_ACTIVE;
  }

  private createLabelText(name: string, area: number): string {
    const lines = [name || 'Room'];
    if (area > 0) {
      lines.push(`${area.toFixed(2)} m²`);
    }
    return lines.join('\n');
  }

  private setupRoomEventHandlers(
    containerGroup: Konva.Group,
    room: RoomEntity
  ): void {
    containerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleRoomClick(e, room);
    });

    containerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragStart(e, room);
    });

    containerGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragMove(e);
    });

    containerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragEnd(e, room);
    });

    containerGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleRoomContextMenu(e, room);
    });
  }

  private handleRoomClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity
  ): void {
    e.cancelBubble = true;
    
    // Xử lý chế độ chọn cụm phòng
    if (this.roomClusterMode) {
      this._handleRoomClusterClick(room);
      return;
    }
    
    console.log('[ROOM HANDLER] handleRoomClick called for RoomEntity:', {
      identifier: room.identifier,
      name: room.name,
      selectedRoomId: this.selectedRoomId,
    });
    
    // Toggle selection
    if (this.selectedRoomId === room.identifier) {
      this.selectedRoomId = null;
      this.destroyTransformer();
      // Xóa rotation control khi deselect room
      this.clearRotationControl(room.identifier);
      console.log('[ROOM HANDLER] Room deselected');
    } else {
      this.selectedRoomId = room.identifier;
      // Xóa rotation control cũ trước khi hiển thị transformer
      this.clearRotationControl(room.identifier);
      console.log('[ROOM HANDLER] Room selected, updating transformer');
      this.updateTransformer(room);
    }
    
    this.eventBus?.emit('room-clicked', {
      roomId: room.identifier,
      room: room
    });
  }

  private clearRotationControl(roomId: string): void {
    // Xóa rotation control nếu có
    if (this.konvaLayer) {
      const rotationControls = this.konvaLayer.find('.rotation-control-group');
      rotationControls.forEach((control) => {
        control.destroy();
      });
      this.konvaLayer.batchDraw();
    }
  }

  private updateTransformer(room: RoomEntity): void {
    // Không hiển thị transformer nếu đang ở chế độ cluster mode
    if (this.roomClusterMode) {
      this.destroyTransformer();
      return;
    }
    
    this.destroyTransformer();
    
    if (!room.group) {
      console.warn('[ROOM TRANSFORMER] Room group not found');
      return;
    }
    
    // Save initial rotation to calculate rotation delta later
    (room.group as any)._initialRotation = room.group.rotation() || 0;
    
    // Create transformer with rotation enabled
    this.transformer = new Konva.Transformer({
      nodes: [room.group],
      keepRatio: false,
      borderDash: [3, 3],
      borderStroke: '#00D9FF',
      borderStrokeWidth: 2,
      rotateEnabled: true, // Enable rotation handle
      centeredScaling: false,
      resizeEnabled: true,
      padding: 0,
      ignoreStroke: true,
      // Đảm bảo hiển thị đủ 8 handles: 4 góc + 4 cạnh
      enabledAnchors: [
        'top-left',     // Góc trên trái
        'top-center',   // Cạnh trên
        'top-right',    // Góc trên phải
        'middle-right', // Cạnh phải
        'bottom-right', // Góc dưới phải
        'bottom-center',// Cạnh dưới
        'bottom-left',  // Góc dưới trái
        'middle-left',  // Cạnh trái
      ],
      anchorSize: 8,
      anchorFill: '#00D9FF',
      anchorStroke: '#FFFFFF',
      anchorStrokeWidth: 2,
    });
    
    // Thêm event handler cho resize end
    // Xóa listener cũ nếu có để tránh duplicate
    room.group.on('transform', () => {
      if (!room.group) return;
      const scaleX = room.group.scaleX();
      const scaleY = room.group.scaleY();
      const nodes = room.group.find('.room-node');

      nodes.forEach((node) => {
        node.scale({
          x: 1 / scaleX,
          y: 1 / scaleY
        });
      });
    });
    room.group.off('transformend');

    room.group.on('transformend', (e: Konva.KonvaEventObject<Event>) => {
      console.log('[ROOM HANDLER] transformend event fired', {
        roomId: room.identifier,
        target: e.target,
      });
      this.handleRoomResizeEnd(e, room);
    });
    console.log('[ROOM HANDLER] transformend listener added to room group', {
      roomId: room.identifier,
      hasGroup: !!room.group,
    });
    
    const layer = this.konvaLayer;
    if (layer) {
      layer.add(this.transformer);
      
      // Đảm bảo transformer được force update để hiển thị handles
      this.transformer.forceUpdate();
      
      // Đảm bảo transformer ở trên cùng để hiển thị
      this.transformer.moveToTop();
      
      layer.batchDraw();
      
      // Debug: Kiểm tra bounding box của room group và transformer
      const box = room.group.getClientRect();
      const transformerBox = this.transformer.getClientRect();
      console.log('[ROOM TRANSFORMER] Transformer created and added to layer successfully', {
        roomId: room.identifier,
        groupBounds: {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        },
        transformerBounds: {
          x: transformerBox.x,
          y: transformerBox.y,
          width: transformerBox.width,
          height: transformerBox.height,
        },
        transformerNodes: this.transformer.nodes().length,
        enabledAnchors: this.transformer.enabledAnchors(),
        anchorSize: this.transformer.anchorSize(),
      });
    } else {
      console.warn('[ROOM TRANSFORMER] Layer not found, cannot add transformer');
    }
  }

  private destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  private handleRoomDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    // Cho phép drag merged room ngay cả khi cluster mode enabled
    const isMergedRoom = room.attributes?.isMergedRoom === true;
    
    // Ngăn drag khi cluster mode enabled (trừ merged room)
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      // Reset position về vị trí ban đầu
      const group = e.target as Konva.Group;
      if (group) {
        group.position({ x: 0, y: 0 });
      }
      return;
    }
    // Room-specific logic
  }

  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    // Tìm room entity từ event target
    const group = e.target as Konva.Group;
    const roomId = group.id();
    const room = this.entities.items.find(r => r.identifier === roomId);
    const isMergedRoom = room?.attributes?.isMergedRoom === true;
    
    // Ngăn drag khi cluster mode enabled (trừ merged room)
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      // Reset position về vị trí ban đầu
      if (group) {
        group.position({ x: 0, y: 0 });
      }
      return;
    }
    // Room-specific logic
  }

  private handleRoomDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    // Cho phép drag merged room ngay cả khi cluster mode enabled
    const isMergedRoom = room.attributes?.isMergedRoom === true;
    
    // Ngăn drag khi cluster mode enabled (trừ merged room)
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      // Reset position về vị trí ban đầu
      const group = e.target as Konva.Group;
      if (group) {
        group.position({ x: 0, y: 0 });
        group.getLayer()?.batchDraw();
      }
      return;
    }
    this.eventBus?.emit('room-dragged', {
      roomId: room.identifier,
      delta: { x: e.target.x(), y: e.target.y() }
    });
  }

  private handleRoomContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    room: RoomEntity
  ): void {
    e.evt.preventDefault();
    this.eventBus?.emit('room-context-menu', {
      roomId: room.identifier,
      top: e.evt.clientY,
      left: e.evt.clientX
    });
  }

  /**
   * Handle room transform end (resize and rotation)
   * Applies transform to room data and redraws the room
   */
  private handleRoomResizeEnd(
    e: Konva.KonvaEventObject<Event>,
    room: RoomEntity
  ): void {
    // Prevent infinite loop: skip if room is already being updated
    if (this.roomsBeingUpdated.has(room.identifier)) {
      return;
    }
    
    const konvaGroup = e.target as Konva.Group;
    if (!konvaGroup || !room.group || konvaGroup !== room.group) {
      return;
    }
    
    this.roomsBeingUpdated.add(room.identifier);

    try {
      // 1. Capture transform data (scale, rotation, position)
      const transformData = this.captureTransformData(konvaGroup, room);
      if (!transformData) return;
      
      const { scaleX, scaleY, rotation, rotationDelta, groupPos, roomShape } = transformData;

      // 2. Calculate transformed polygon points (scale → rotate → translate)
      const newWorldPoints = this.calculateTransformedPolygon(
        roomShape,
        scaleX,
        scaleY,
        rotation,
        groupPos
      );

      // 3. Calculate new center and convert to local coordinates
      const bbox = this.getPolygonBbox(newWorldPoints);
      const newCenter = {
        x: bbox.x + bbox.width / 2,
        y: bbox.y + bbox.height / 2,
      };
      const newLocalPolygon: Point2D[] = newWorldPoints.map((p) => ({
        x: p.x - newCenter.x,
        y: p.y - newCenter.y,
      }));

      // 4. Update RoomEntity data
      room.setPolygon(newLocalPolygon, true);
      this.updateRoomTransform(room, newCenter, rotationDelta);
      room.addExternalWalls();

      // 5. Reset Konva transforms and redraw
      this.resetKonvaTransforms(konvaGroup, room);
      konvaGroup.destroyChildren();
      
      room.group = konvaGroup;
      // Luôn vẽ tường để người dùng có thể nhìn thấy ranh giới các phòng
      const drawWalls = true;
      room.render(this.scale, drawWalls);
      this.setupRoomEventHandlers(konvaGroup, room);

      // Update transformer if room is still selected
      if (this.selectedRoomId === room.identifier) {
        this.updateTransformer(room);
      }

      this.konvaLayer?.batchDraw();

      // 6. Emit event
      const serializedPolygon = room.polygon.map(p => ({ x: p.x, y: p.y }));
      this.eventBus?.emit('room-resized', {
        roomId: room.identifier,
        newPolygon: serializedPolygon,
        newCenter: { x: newCenter.x, y: newCenter.y },
        newTransform: room.transform ? room.transform.toArray() : [],
        data: room
      });
    } finally {
      // Always remove from updating set, even if error occurs
      this.roomsBeingUpdated.delete(room.identifier);
    }
  }

  /**
   * Capture transform data from Konva group (scale, rotation, position)
   */
  private captureTransformData(
    konvaGroup: Konva.Group,
    room: RoomEntity
  ): {
    scaleX: number;
    scaleY: number;
    rotation: number;
    rotationDelta: number;
    groupPos: { x: number; y: number };
    roomShape: Konva.Line;
  } | null {
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return null;

    const scaleX = konvaGroup.scaleX();
    const scaleY = konvaGroup.scaleY();
    const rotation = konvaGroup.rotation();
    const groupPos = konvaGroup.position();
    const initialRotation = (konvaGroup as any)._initialRotation || 0;
    const rotationDelta = rotation - initialRotation;

    return {
      scaleX,
      scaleY,
      rotation,
      rotationDelta,
      groupPos,
      roomShape,
    };
  }

  /**
   * Calculate transformed polygon points with scale and rotation
   * Applies: scale → rotate → translate
   */
  private calculateTransformedPolygon(
    roomShape: Konva.Line,
    scaleX: number,
    scaleY: number,
    rotation: number,
    groupPos: { x: number; y: number }
  ): Point2D[] {
    const shapePoints = roomShape.points();
    const newWorldPoints: Point2D[] = [];
    
    // Convert rotation to radians
    const rotationRad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    for (let i = 0; i < shapePoints.length; i += 2) {
      const localX = shapePoints[i];
      const localY = shapePoints[i + 1];
      
      // Apply scale
      const scaledX = localX * scaleX;
      const scaledY = localY * scaleY;
      
      // Apply rotation around origin (0, 0)
      const rotatedX = scaledX * cos - scaledY * sin;
      const rotatedY = scaledX * sin + scaledY * cos;
      
      // Apply translation
      newWorldPoints.push({
        x: groupPos.x + rotatedX,
        y: groupPos.y + rotatedY,
      });
    }

    return newWorldPoints;
  }

  /**
   * Update room transform matrix with rotation and new center position
   */
  private updateRoomTransform(
    room: RoomEntity,
    newCenter: { x: number; y: number },
    rotationDelta: number
  ): void {
    if (!room.transform) return;

    let currentTransform = room.transform;

    // Apply rotation to transform matrix if there's a rotation delta
    if (Math.abs(rotationDelta) > 0.01) {
      const transformArray = currentTransform.toArray();
      const rotatedTransformArray = MathUtils.rotateMatrix(transformArray, rotationDelta);
      currentTransform = new THREE.Matrix4().fromArray(rotatedTransformArray);
    }

    // Update transform with new center position
    const newTransform = new THREE.Matrix4().copy(currentTransform);
    newTransform.setPosition(newCenter.x, 0, newCenter.y); // X, Y (Z in 3D = Y in 2D)
    room.transform = newTransform;

    // Update referenceOriginTransform if exists
    if (room.attributes?.referenceOriginTransform) {
      const refTransform = new THREE.Matrix4();
      refTransform.setPosition(newCenter.x, 0, newCenter.y);
      room.attributes.referenceOriginTransform = refTransform.toArray();
    }
  }

  /**
   * Reset Konva group transforms to default values
   * Rotation is reset to 0 because it's baked into transform matrix
   */
  private resetKonvaTransforms(konvaGroup: Konva.Group, room: RoomEntity): void {
    // Remove transformend listener temporarily to avoid triggering during reset
    konvaGroup.off('transformend');

    // Reset all transforms to default
    konvaGroup.id(room.identifier);
    konvaGroup.name(`${room.identifier}_room_group`);
    konvaGroup.scaleX(1);
    konvaGroup.scaleY(1);
    konvaGroup.rotation(0); // Reset rotation - it's baked into transform matrix
    konvaGroup.position({ x: 0, y: 0 });

    // Reset initial rotation for next transform
    (konvaGroup as any)._initialRotation = 0;
  }

  private getPolygonBbox(points: Point2D[]): { x: number; y: number; width: number; height: number } {
    if (points.length === 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }

    let minX = points[0].x;
    let minY = points[0].y;
    let maxX = points[0].x;
    let maxY = points[0].y;

    for (const point of points) {
      minX = Math.min(minX, point.x);
      minY = Math.min(minY, point.y);
      maxX = Math.max(maxX, point.x);
      maxY = Math.max(maxY, point.y);
    }

    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  /**
   * Set FloorPlan reference
   */
  public setFloorPlan(floorPlan: FloorPlan | null): void {
    this.floorPlan = floorPlan;
  }

  /**
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    this.roomClusterMode = enabled;
    if (enabled) {
      // Khi bật cluster mode: tắt transformer và clear selection thông thường
      this.destroyTransformer();
      this.selectedRoomId = null;
      // Disable rotate, scale và drag trên tất cả room groups
      this._updateRoomsTransformEnabled(false);
      console.log('[RoomCluster] Cluster mode enabled, transformer disabled, rotate, scale and drag disabled');
    } else {
      // Khi tắt cluster mode: clear cluster selection
      this.clearRoomClusterSelection();
      // Enable lại rotate, scale và drag trên tất cả room groups
      this._updateRoomsTransformEnabled(true);
      console.log('[RoomCluster] Cluster mode disabled, rotate, scale and drag enabled');
    }
    
    // Re-render tất cả rooms để cập nhật trạng thái vẽ tường
    this._reRenderAllRooms();
  }

  /**
   * Kiểm tra xem cluster mode có được bật hay không
   */
  public isRoomClusterModeEnabled(): boolean {
    return this.roomClusterMode;
  }

  /**
   * Re-render tất cả rooms để cập nhật trạng thái vẽ tường
   * Luôn giữ tường hiển thị ngay cả khi ở cluster mode
   */
  private _reRenderAllRooms(): void {
    // Luôn vẽ tường để người dùng có thể nhìn thấy ranh giới các phòng
    const drawWalls = true;
    console.log(`[RoomCluster] Re-rendering all rooms with drawWalls=${drawWalls}`);
    
    this.entities.items.forEach((room) => {
      if (room.group) {
        // Lưu lại position, rotation, scale trước khi re-render
        const position = room.group.position();
        const rotation = room.group.rotation();
        const scaleX = room.group.scaleX();
        const scaleY = room.group.scaleY();
        
        // Re-render room với drawWalls flag mới
        room.render(this.scale, drawWalls);
        
        // Restore position, rotation, scale
        if (room.group) {
          room.group.position(position);
          room.group.rotation(rotation);
          room.group.scaleX(scaleX);
          room.group.scaleY(scaleY);
        }
      }
    });
    
    this.konvaLayer?.batchDraw();
  }

  /**
   * Cập nhật trạng thái enable/disable rotate, scale và drag cho tất cả room groups
   */
  private _updateRoomsTransformEnabled(enabled: boolean): void {
    this.entities.items.forEach((room: RoomEntity) => {
      if (room.group) {
        if (enabled) {
          // Enable: remove prevent transform flag và listeners, enable drag
          (room.group as any)._preventTransform = false;
          room.group.off('transformstart.clusterMode');
          room.group.off('transform.clusterMode');
          room.group.off('transformend.clusterMode');
          room.group.draggable(true); // Enable drag
          
          // Đảm bảo merged room cũng được enable drag
          const isMergedRoom = room.attributes?.isMergedRoom === true;
          if (isMergedRoom) {
            console.log('[RoomCluster] Enabling drag for merged room when cluster mode disabled:', {
              roomId: room.identifier,
              roomName: room.name,
              draggable: room.group.draggable()
            });
          }
        } else {
          // Disable: set prevent transform flag, disable drag và lưu giá trị ban đầu
          (room.group as any)._preventTransform = true;
          room.group.draggable(false); // Disable drag khi cluster mode enabled
          
          // Lưu rotation và scale ban đầu nếu chưa có
          if ((room.group as any)._initialRotation === undefined) {
            (room.group as any)._initialRotation = room.group.rotation() || 0;
          }
          if ((room.group as any)._initialScaleX === undefined) {
            (room.group as any)._initialScaleX = room.group.scaleX() || 1;
          }
          if ((room.group as any)._initialScaleY === undefined) {
            (room.group as any)._initialScaleY = room.group.scaleY() || 1;
          }
          
          // Prevent transform start
          room.group.on('transformstart.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            // Lưu giá trị hiện tại trước khi transform
            (group as any)._beforeTransformRotation = group.rotation();
            (group as any)._beforeTransformScaleX = group.scaleX();
            (group as any)._beforeTransformScaleY = group.scaleY();
          });
          
          // Prevent transform (trong quá trình transform)
          room.group.on('transform.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            if ((group as any)._preventTransform) {
              // Reset về giá trị trước khi transform
              group.rotation((group as any)._beforeTransformRotation || (group as any)._initialRotation || 0);
              group.scaleX((group as any)._beforeTransformScaleX || (group as any)._initialScaleX || 1);
              group.scaleY((group as any)._beforeTransformScaleY || (group as any)._initialScaleY || 1);
            }
          });
          
          // Prevent transform end
          room.group.on('transformend.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            if ((group as any)._preventTransform) {
              // Reset về giá trị ban đầu
              group.rotation((group as any)._initialRotation || 0);
              group.scaleX((group as any)._initialScaleX || 1);
              group.scaleY((group as any)._initialScaleY || 1);
              group.getLayer()?.batchDraw();
            }
          });
        }
      }
    });
  }

  /**
   * Clear selection của cụm phòng
   */
  public clearRoomClusterSelection(): void {
    this.selectedRoomCluster.clear();
    
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    
    // Reset first selected room
    this.firstSelectedRoomId = null;
    this.cachedPolygonCorners = null;
    
    // Xóa preview shape
    this._destroyPreviewShape();
    
    const layer = this.konvaGroup?.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }


  /**
   * Xử lý click phòng trong chế độ cluster mode
   */
  private _handleRoomClusterClick(room: RoomEntity): void {
    console.log('[RoomCluster] Handling room cluster click for room:', room.identifier);
    
    // Kiểm tra xem room này đã được select chưa (click lần 2 vào cùng phòng)
    const existingSelected = this.selectedRooms.get(room.identifier);
    if (existingSelected) {
      // Lần click thứ 2 vào cùng phòng: deselect
      console.log('[RoomCluster] Room already selected, deselecting');
      this._deselectRoomFromCluster(room);
      return;
    }
    
    // Kiểm tra xem đã có cached polygon chưa (đã có phòng đầu tiên)
    const hasCachedPolygon = this.cachedPolygonCorners && this.cachedPolygonCorners.length > 0;
    
    if (!hasCachedPolygon) {
      // TRƯỜNG HỢP 1: Phòng đầu tiên - chưa có cache
      console.log('[RoomCluster] First room selected - no cache yet');
      
      // Lấy polygon points từ room.group
      const roomPolygon = room.getPolygonPoints();
      console.log('[RoomCluster] Room polygon:', room);
      if (!roomPolygon || roomPolygon.length === 0) {
        console.warn('[RoomCluster] Cannot get polygon points from room group, cannot cache', {
          roomId: room.identifier,
          hasGroup: !!room.group
        });
        return;
      }
      
      console.log('[RoomCluster] First room selected, caching polygon', {
        roomId: room.identifier,
        polygonPointCount: roomPolygon.length,
        firstPoint: roomPolygon[0]
      });
      
      // Cache polygon của phòng đầu tiên
      this.cachedPolygonCorners = [...roomPolygon];
      
      // Select room và lưu reference
      this._selectRoomForCluster(room);
      
      // Lưu phòng được select đầu tiên
      this.firstSelectedRoomId = room.identifier;
      
      // Tạo preview shape từ cache
      this._updatePreviewShape();
    } else {
      // TRƯỜNG HỢP 2: Đã có cache (đã có phòng đầu tiên), click vào phòng khác
      console.log('[RoomCluster] Second+ room selected - checking adjacency with cache');
      
      // Lấy polygon từ room.group
      const newRoomPolygon = room.getPolygonPoints();
      if (!newRoomPolygon || newRoomPolygon.length === 0) {
        console.warn('[RoomCluster] Cannot get polygon points from new room group, cannot check adjacency');
        return;
      }
      
      // Sử dụng MathUtils để kiểm tra liền kề với cachedPolygonCorners
      // cachedPolygonCorners đã được check ở trên, không thể null
      const isAdjacent = MathUtils.arePolygonsAdjacent(
        this.cachedPolygonCorners!,
        newRoomPolygon,
        this.ADJACENCY_THRESHOLD
      );
      
      if (isAdjacent) {
        // Nếu liền kề: merge polygon vào cache
        console.log('[RoomCluster] Room is adjacent, merging into cache');
        this._mergeRoomIntoCache(newRoomPolygon);
        // Select room để track
        this._selectRoomForCluster(room);
      } else {
        // Nếu không liền kề: select room này và tạo cache mới (reset)
        console.log('[RoomCluster] Room is not adjacent, resetting cache with new room');
        this._selectRoomForCluster(room);
        
        // Reset cache với polygon của phòng mới
        this.cachedPolygonCorners = [...newRoomPolygon];
        this.firstSelectedRoomId = room.identifier;
        
        // Update preview shape với polygon mới
        this._updatePreviewShape();
      }
    }
  }

  /**
   * Select room cho cluster mode - chỉ lưu reference, không đổi màu
   */
  private _selectRoomForCluster(room: RoomEntity): void {
    // Kiểm tra xem room đã được select chưa
    if (this.selectedRooms.has(room.identifier)) {
      return;
    }
    
    // Lưu reference
    this.selectedRooms.set(room.identifier, room);
    
    const roomGroup = this.konvaGroup?.findOne(`#${room.identifier}`) as Konva.Group | undefined;
    if (roomGroup) {
      this.selectedRoomGroups.set(room.identifier, roomGroup);
    }
  }

  /**
   * Deselect room từ cluster
   */
  private _deselectRoomFromCluster(room: RoomEntity): void {
    // Xóa khỏi tracking
    this.selectedRooms.delete(room.identifier);
    this.selectedRoomGroups.delete(room.identifier);
    
    // Nếu đây là phòng được select đầu tiên, reset firstSelectedRoomId và cache
    if (this.firstSelectedRoomId === room.identifier) {
      this.firstSelectedRoomId = null;
      this.cachedPolygonCorners = null;
      this._destroyPreviewShape();
    }
  }


  /**
   * Merge polygon mới vào cache
   */
  private _mergeRoomIntoCache(newRoomPolygon: Point2D[]): void {
    // Kiểm tra cache có tồn tại không
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length === 0) {
      console.warn('[RoomCluster] No cached polygon corners, cannot merge');
      return;
    }
    
    // Merge polygon: cachedPolygonCorners (world) + newRoomPolygon (world)
    const mergedPolygon = MathUtils.mergePolygons(
      this.cachedPolygonCorners,
      newRoomPolygon,
      this.ADJACENCY_THRESHOLD
    );
    
    if (mergedPolygon.length < 3) {
      console.warn('[RoomCluster] Merged polygon has less than 3 points, cannot create valid polygon');
      return;
    }
    
    // Cập nhật cache với polygon mới
    this.cachedPolygonCorners = [...mergedPolygon];
    
    // Update preview shape với polygon mới
    this._updatePreviewShape();
  }

  /**
   * Tạo hoặc update preview shape từ cachedPolygonCorners
   */
  private _updatePreviewShape(): void {
    // Xóa preview shape cũ nếu có
    this._destroyPreviewShape();
    
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length < 3) {
      console.warn('[RoomCluster] Cannot update preview shape: cachedPolygonCorners is invalid', {
        hasCache: !!this.cachedPolygonCorners,
        length: this.cachedPolygonCorners?.length
      });
      return;
    }
    
    if (!this.konvaLayer) {
      console.warn('[RoomCluster] Cannot update preview shape: konvaLayer is not set');
      return;
    }
    
    // Tạo preview shape từ cachedPolygonCorners
    const flatPoints = this.cachedPolygonCorners.flatMap((p) => [p.x, p.y]);
    console.log('[RoomCluster] Creating preview shape with points:', {
      pointCount: this.cachedPolygonCorners.length,
      flatPointsLength: flatPoints.length,
      firstPoint: this.cachedPolygonCorners[0],
      color: this.CLUSTER_MODE_BACKGROUND_COLOR,
      scale: this.scale
    });
    
    this.previewShape = new Konva.Line({
      points: flatPoints,
      fill: this.CLUSTER_MODE_BACKGROUND_COLOR,
      stroke: undefined, // Không dùng stroke để tránh làm to hơn
      strokeWidth: 0,
      closed: true,
      listening: false,
      opacity: 0.6,
      visible: true,
      name: 'room_cluster_preview_shape',
    });
    
    // Add vào konvaGroup để cùng context với room groups, sau đó move to top
    if (this.konvaGroup) {
      this.konvaGroup.add(this.previewShape);
      // Đảm bảo preview shape ở trên cùng
      this.previewShape.moveToTop();
      // Batch draw layer (không phải group)
      this.konvaLayer.batchDraw();
    } else {
      // Fallback: add vào layer nếu không có konvaGroup
      this.konvaLayer.add(this.previewShape);
      this.previewShape.moveToTop();
      this.konvaLayer.batchDraw();
    }
    
    // Debug: Kiểm tra preview shape có được add đúng không
    const shapeBounds = this.previewShape.getClientRect();
    console.log('[RoomCluster] Preview shape created and added to layer', {
      shapeId: this.previewShape.id(),
      layerChildren: this.konvaLayer.children.length,
      shapeVisible: this.previewShape.visible(),
      shapeOpacity: this.previewShape.opacity(),
      shapeBounds: {
        x: shapeBounds.x,
        y: shapeBounds.y,
        width: shapeBounds.width,
        height: shapeBounds.height
      },
      shapePoints: flatPoints.slice(0, 6) // Log 3 điểm đầu tiên
    });
  }

  /**
   * Xóa preview shape
   */
  private _destroyPreviewShape(): void {
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
      this.konvaLayer?.batchDraw();
    }
  }

  /**
   * Tạo RoomEntity mới từ cachedPolygonCorners
   * Room mới sẽ render đè lên các room cũ, và opacity của các room cũ sẽ giảm xuống
   * @returns RoomEntity mới đã được tạo và render
   */
  public createMergedRoom(): RoomEntity | null {
    // Kiểm tra cache có tồn tại không
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length < 3) {
      console.warn('[RoomCluster] Cannot create merged room: cachedPolygonCorners is invalid');
      return null;
    }

    // Kiểm tra có room nào được select không
    if (this.selectedRooms.size === 0 || !this.firstSelectedRoomId) {
      console.warn('[RoomCluster] Cannot create merged room: no rooms selected');
      return null;
    }

    // Lấy room đầu tiên để copy attributes
    const firstRoom = this.selectedRooms.get(this.firstSelectedRoomId);
    if (!firstRoom) {
      console.warn('[RoomCluster] Cannot create merged room: first selected room not found');
      return null;
    }

    console.log('[RoomCluster] Creating merged room from', this.selectedRooms.size, 'rooms');

    // Lưu danh sách room cũ và groups trước khi clear selection
    const oldRooms = new Map(this.selectedRooms);
    const oldRoomGroups = new Map(this.selectedRoomGroups);

    // Giảm opacity của các room cũ (không xóa)
    const REDUCED_OPACITY = 0.3; // Opacity cho các room cũ
    oldRooms.forEach((room, roomId) => {
      const roomGroup = oldRoomGroups.get(roomId);
      if (roomGroup) {
        // Set opacity cho toàn bộ group
        roomGroup.opacity(REDUCED_OPACITY);
        // Disable listening để không thể tương tác với room cũ
        roomGroup.listening(false);
      }
    });

    // Tạo RoomEntity mới
    const mergedRoom = new RoomEntity();
    
    // Copy attributes từ room đầu tiên
    if (firstRoom.attributes) {
      mergedRoom.attributes = { ...firstRoom.attributes };
      mergedRoom.id = firstRoom.id;
      mergedRoom.name = firstRoom.name || 'Merged Room';
      mergedRoom.category = Category.ROOM;
      mergedRoom.imagePath = firstRoom.imagePath || '';
      mergedRoom.backgroundColor = firstRoom.backgroundColor || '';
      mergedRoom.wallColor = firstRoom.wallColor || '';
      mergedRoom.status = 'active';
      
      // Cập nhật identifier mới (UUID mới)
      mergedRoom.attributes.identifier = mergedRoom.identifier;
      
      // Đánh dấu đây là merged room để cho phép drag ngay cả khi cluster mode đang bật
      mergedRoom.attributes.isMergedRoom = true;
    } else {
      // Fallback nếu không có attributes
      mergedRoom.id = firstRoom.id;
      mergedRoom.name = 'Merged Room';
      mergedRoom.category = Category.ROOM;
      mergedRoom.attributes = {
        id: firstRoom.id,
        identifier: mergedRoom.identifier,
        name: 'Merged Room',
        isMergedRoom: true // Đánh dấu đây là merged room
      };
    }

    // Set polygon từ cachedPolygonCorners (world coordinates)
    // setPolygon sẽ tự tính center và tạo transform tại center đó
    mergedRoom.setPolygon(this.cachedPolygonCorners, false);

    // Thêm room mới vào handler
    this.entities.add(mergedRoom);

    // Render room mới
    this.render(mergedRoom);

    // Đảm bảo room mới ở trên cùng (đè lên các room cũ)
    const mergedRoomGroup = mergedRoom.group;
    if (mergedRoomGroup && this.konvaGroup) {
      mergedRoomGroup.moveToTop();
      
      // Enable drag cho merged room ngay cả khi cluster mode đang bật
      // Vì merged room là room mới, cần có thể move được
      mergedRoomGroup.draggable(true);
      
      // Xóa các event listeners của cluster mode nếu có (để đảm bảo drag hoạt động)
      mergedRoomGroup.off('transformstart.clusterMode');
      mergedRoomGroup.off('transform.clusterMode');
      mergedRoomGroup.off('transformend.clusterMode');
      
      // Xóa prevent transform flag
      (mergedRoomGroup as any)._preventTransform = false;
      
      console.log('[RoomCluster] Enabled drag for merged room:', {
        roomId: mergedRoom.identifier,
        roomName: mergedRoom.name,
        draggable: mergedRoomGroup.draggable(),
        clusterModeActive: this.roomClusterMode
      });
    }

    // Batch draw để cập nhật opacity
    this.konvaLayer?.batchDraw();

    // Xóa các room đã chọn sau khi tạo mergedRoom xong
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;
    
    // Xóa preview shape
    this._destroyPreviewShape();

    console.log('[RoomCluster] Merged room created:', {
      identifier: mergedRoom.identifier,
      name: mergedRoom.name,
      polygonPoints: mergedRoom.polygon.length,
      area: mergedRoom.areaSquareMeters,
      oldRoomsCount: oldRooms.size
    });

    return mergedRoom;
  }

}