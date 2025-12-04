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
  private duplicateRoomGroups: Map<string, Konva.Group> = new Map(); // Track duplicate rooms (original room id -> duplicate group)
  private duplicateRoomEntities: Map<string, RoomEntity> = new Map(); // Track duplicate room entities (original room id -> duplicate entity)
  private firstDuplicateRoomId: string | null = null; // Track phòng duplicate đầu tiên được tạo
  private readonly CLUSTER_MODE_BACKGROUND_COLOR = '#00A5CF'; // Màu cho duplicate room khi cluster mode enabled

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
    // Ngăn drag khi cluster mode enabled
    if (this.roomClusterMode) {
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
    // Ngăn drag khi cluster mode enabled
    if (this.roomClusterMode) {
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

  private handleRoomDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    // Ngăn drag khi cluster mode enabled
    if (this.roomClusterMode) {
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
      // Kiểm tra cluster mode để quyết định có vẽ tường hay không
      const drawWalls = !this.roomClusterMode;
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
   */
  private _reRenderAllRooms(): void {
    const drawWalls = !this.roomClusterMode;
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
    
    // Xóa tất cả duplicate rooms khi clear selection
    this.duplicateRoomGroups.forEach((group) => {
      group.destroy();
    });
    this.duplicateRoomGroups.clear();
    
    // Xóa duplicate entities khỏi FloorPlan và RoomHandler
    this.duplicateRoomEntities.forEach((duplicateEntity) => {
      if (this.floorPlan) {
        this.floorPlan.entities.remove(duplicateEntity);
      }
      this.entities.remove(duplicateEntity);
    });
    this.duplicateRoomEntities.clear();
    
    // Reset first duplicate room
    this.firstDuplicateRoomId = null;
    
    const layer = this.konvaGroup?.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }


  /**
   * Xử lý click phòng trong chế độ cluster mode
   */
  private _handleRoomClusterClick(room: RoomEntity): void {
    console.log('[RoomCluster] ========== ROOM CLICKED IN CLUSTER MODE ==========');
    console.log('[RoomCluster] Room identifier:', room.identifier);
    
    // Log tất cả thông tin của phòng được chọn
    console.log('[RoomCluster] ========== ROOM INFORMATION ==========');
    console.log('[RoomCluster] Basic Info:', {
      id: room.id,
      identifier: room.identifier,
      name: room.name,
      name_en: (room as any).name_en,
      name_ja: (room as any).name_ja,
      category: room.category,
      status: room.status,
    });
    
    console.log('[RoomCluster] Visual Properties:', {
      backgroundColor: room.backgroundColor,
      wallColor: room.wallColor,
      imagePath: room.imagePath,
    });
    
    console.log('[RoomCluster] Geometry:', {
      polygon: room.polygon,
      polygonLength: room.polygon?.length || 0,
      center: room.center,
      areaSquareMeters: room.areaSquareMeters,
    });
    
    console.log('[RoomCluster] Transform:', {
      transform: room.transform.toArray(),
      rotation: room.rotation,
      scale: this.scale,
    });
    
    console.log('[RoomCluster] Group Info:', {
      hasGroup: !!room.group,
      groupId: room.group?.id(),
      groupName: room.group?.name(),
      groupPosition: room.group ? room.group.position() : null,
      groupScale: room.group ? { x: room.group.scaleX(), y: room.group.scaleY() } : null,
      groupRotation: room.group ? room.group.rotation() : null,
    });
    
    console.log('[RoomCluster] Attributes:', room.attributes || {});
    
    console.log('[RoomCluster] Entities:', {
      entitiesCount: room.entities?.items?.length || 0,
      entities: room.entities?.items || [],
    });
    
    console.log('[RoomCluster] Parent Info:', {
      parentIdentifier: room.parentIdentifier,
      hasParent: !!room.parent,
    });
    
    console.log('[RoomCluster] ================================================');
    
    // Log thông tin FloorPlan nằm trên phòng đó
    console.log('[RoomCluster] ========== FLOOR PLAN INFORMATION ==========');
    if (this.floorPlan) {
      console.log('[RoomCluster] FloorPlan Version:', this.floorPlan.version);
      console.log('[RoomCluster] FloorPlan - Total Rooms:', this.floorPlan.getRoomEntities().length);
      console.log('[RoomCluster] FloorPlan - Total Openings:', this.floorPlan.openings?.length || 0);
      console.log('[RoomCluster] FloorPlan - Total Stairs:', this.floorPlan.stairs?.length || 0);
      console.log('[RoomCluster] FloorPlan - Total Bims:', this.floorPlan.bims?.length || 0);
      console.log('[RoomCluster] FloorPlan - Total Pillars:', this.floorPlan.pillars?.length || 0);
      console.log('[RoomCluster] FloorPlan - Total Walls:', this.floorPlan.walls?.length || 0);
      console.log('[RoomCluster] FloorPlan - Total Shapes:', this.floorPlan.shapes?.length || 0);
      
      // Log thông tin các phòng khác trong FloorPlan
      const allRooms = this.floorPlan.getRoomEntities();
      console.log('[RoomCluster] FloorPlan - All Rooms:', allRooms.map((r: RoomEntity) => ({
        identifier: r.identifier,
        name: r.name,
        status: r.status,
        areaSquareMeters: r.areaSquareMeters,
      })));
      
      // Log thông tin về phòng hiện tại trong context của FloorPlan
      const currentRoomInFloorPlan = this.floorPlan.getEntityByIdentifier(room.identifier);
      if (currentRoomInFloorPlan) {
        console.log('[RoomCluster] Current Room in FloorPlan:', {
          found: true,
          identifier: currentRoomInFloorPlan.identifier,
          name: currentRoomInFloorPlan.name,
        });
      } else {
        console.log('[RoomCluster] Current Room in FloorPlan:', {
          found: false,
          message: 'Room not found in FloorPlan entities',
        });
      }
    } else {
      console.log('[RoomCluster] FloorPlan: Not available (null)');
    }
    console.log('[RoomCluster] ================================================');
    
    // Kiểm tra xem đã có duplicate room chưa
    const existingDuplicate = this.duplicateRoomEntities.get(room.identifier);
    
    if (existingDuplicate) {
      // Lần click thứ 2 vào cùng phòng: xóa duplicate và log thông tin
      console.log('[RoomCluster] Second click on same room, removing duplicate and logging...');
      this._removeDuplicateAndLog(room, existingDuplicate);
    } else if (this.firstDuplicateRoomId) {
      // Đã có duplicate đầu tiên, click vào phòng khác
      const firstDuplicateEntity = this.duplicateRoomEntities.get(this.firstDuplicateRoomId);
      
      if (firstDuplicateEntity) {
        // Kiểm tra phòng hiện tại có liền kề với duplicate đầu tiên không
        const isAdjacent = this.areRoomsAdjacent(room, firstDuplicateEntity);
        
        if (isAdjacent) {
          // Nếu liền kề: gộp phòng lại
          console.log('[RoomCluster] Room is adjacent to first duplicate, merging rooms...');
          this._mergeRooms(firstDuplicateEntity, room);
        } else {
          // Nếu không liền kề: giữ nguyên (không làm gì)
          console.log('[RoomCluster] Room is NOT adjacent to first duplicate, keeping as is...');
        }
      }
    } else {
      // Lần click đầu tiên: luôn tạo duplicate (bỏ điều kiện kiểm tra adjacent rooms)
      console.log('[RoomCluster] First click, creating duplicate...');
      
      // Tạo duplicate của phòng (không vẽ tường) và đặt ở trên cùng
      this._createRoomDuplicate(room);
      
      // Lưu phòng duplicate đầu tiên
      this.firstDuplicateRoomId = room.identifier;
    }
    
    console.log('[RoomCluster] ================================================');
  }

  /**
   * Tạo duplicate của phòng (không vẽ tường) và đặt ở trên cùng
   * Sử dụng FloorPlan.duplicateRoom để tạo RoomEntity mới với identifier mới
   */
  private _createRoomDuplicate(room: RoomEntity): void {
    console.log('[RoomCluster] Creating duplicate of room:', room.identifier);
    
    // Xóa duplicate cũ nếu đã tồn tại
    const existingDuplicate = this.duplicateRoomGroups.get(room.identifier);
    if (existingDuplicate) {
      existingDuplicate.destroy();
      this.duplicateRoomGroups.delete(room.identifier);
      console.log('[RoomCluster] Removed existing duplicate for room:', room.identifier);
    }
    
    // Sử dụng FloorPlan.duplicateRoom để tạo RoomEntity mới với identifier mới
    // FloorPlan.duplicateRoom sẽ:
    // - Tạo RoomEntity mới với identifier mới
    // - Copy tất cả thông tin từ room gốc
    // - Giữ nguyên vị trí (không offset)
    // - In thông tin chi tiết ra console
    if (!this.floorPlan) {
      console.warn('[RoomCluster] FloorPlan is not available, cannot duplicate room');
      return;
    }
    
    // Gọi FloorPlan.duplicateRoom với offset = undefined để giữ nguyên vị trí
    const duplicatedRoomEntity = this.floorPlan.duplicateRoom(room.identifier, undefined);
    
    if (!duplicatedRoomEntity) {
      console.warn('[RoomCluster] Failed to duplicate room via FloorPlan');
      return;
    }
    
    // Set màu cluster mode cho duplicate room
    duplicatedRoomEntity.backgroundColor = this.CLUSTER_MODE_BACKGROUND_COLOR;
    
    // Room đã được render bởi FloorPlan.duplicateRoomEntity
    // Nhưng cần tìm group và xóa walls, sau đó move to top
    // Tìm group của duplicated room
    const duplicatedGroup = this.konvaGroup?.findOne(`#${duplicatedRoomEntity.identifier}`);
    
    if (duplicatedGroup && duplicatedGroup instanceof Konva.Group) {
      // KHÔNG xóa walls - giữ nguyên tường đã vẽ
      // Chỉ cập nhật màu background của room shape
      const roomShape = duplicatedGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
      if (roomShape) {
        roomShape.fill(this.CLUSTER_MODE_BACKGROUND_COLOR);
      }
      
      // Disable drag cho duplicate room
      duplicatedGroup.draggable(false);
      
      // Disable transform cho duplicate room
      (duplicatedGroup as any)._preventTransform = true;
      
      // Đặt ở trên cùng (z-index cao nhất)
      duplicatedGroup.moveToTop();
      
      // Lưu reference để có thể xóa sau
      this.duplicateRoomGroups.set(room.identifier, duplicatedGroup);
      this.duplicateRoomEntities.set(room.identifier, duplicatedRoomEntity);
      
      // Batch draw để update
      this.konvaLayer?.batchDraw();
      
      console.log('[RoomCluster] Duplicate room created and moved to top:', duplicatedRoomEntity.identifier);
    } else {
      console.warn('[RoomCluster] Duplicated room group not found:', duplicatedRoomEntity.identifier);
    }
  }

  /**
   * Xóa duplicate và log thông tin phòng
   */
  private _removeDuplicateAndLog(originalRoom: RoomEntity, duplicateRoom: RoomEntity): void {
    // Log thông tin phòng duplicate trước khi xóa
    console.log('[RoomCluster] ========== REMOVING DUPLICATE ROOM ==========');
    console.log('[RoomCluster] Original Room:', {
      identifier: originalRoom.identifier,
      name: originalRoom.name,
      center: originalRoom.center,
      areaSquareMeters: originalRoom.areaSquareMeters,
      polygon: originalRoom.polygon,
      transform: originalRoom.transform.toArray(),
    });
    console.log('[RoomCluster] Duplicate Room (to be removed):', {
      identifier: duplicateRoom.identifier,
      name: duplicateRoom.name,
      center: duplicateRoom.center,
      areaSquareMeters: duplicateRoom.areaSquareMeters,
      polygon: duplicateRoom.polygon,
      transform: duplicateRoom.transform.toArray(),
    });
    console.log('[RoomCluster] ============================================');
    
    // Xóa duplicate group
    const duplicateGroup = this.duplicateRoomGroups.get(originalRoom.identifier);
    if (duplicateGroup) {
      duplicateGroup.destroy();
      this.duplicateRoomGroups.delete(originalRoom.identifier);
    }
    
    // Xóa duplicate entity khỏi FloorPlan và RoomHandler
    if (this.floorPlan) {
      this.floorPlan.entities.remove(duplicateRoom);
    }
    this.entities.remove(duplicateRoom);
    this.duplicateRoomEntities.delete(originalRoom.identifier);
    
    // Nếu đây là phòng duplicate đầu tiên, reset firstDuplicateRoomId
    if (this.firstDuplicateRoomId === originalRoom.identifier) {
      this.firstDuplicateRoomId = null;
    }
    
    // Batch draw để update
    this.konvaLayer?.batchDraw();
  }

  /**
   * Tìm các phòng liền kề với phòng được chỉ định
   */
  private _findAdjacentRooms(room: RoomEntity): RoomEntity[] {
    const adjacentRooms: RoomEntity[] = [];
    
    this.entities.items.forEach((otherRoom: RoomEntity) => {
      if (otherRoom.identifier !== room.identifier && this.areRoomsAdjacent(room, otherRoom)) {
        adjacentRooms.push(otherRoom);
      }
    });
    
    return adjacentRooms;
  }

  /**
   * Gộp phòng lại
   */
  private _mergeRooms(firstDuplicateRoom: RoomEntity, newRoom: RoomEntity): void {
    console.log('[RoomCluster] ========== MERGING ROOMS ==========');
    console.log('[RoomCluster] First Duplicate Room:', {
      identifier: firstDuplicateRoom.identifier,
      name: firstDuplicateRoom.name,
      center: firstDuplicateRoom.center,
      areaSquareMeters: firstDuplicateRoom.areaSquareMeters,
      polygon: firstDuplicateRoom.polygon,
    });
    console.log('[RoomCluster] New Room to merge:', {
      identifier: newRoom.identifier,
      name: newRoom.name,
      center: newRoom.center,
      areaSquareMeters: newRoom.areaSquareMeters,
      polygon: newRoom.polygon,
    });
    
    // Tính toán convex hull của 2 phòng để tạo polygon mới
    const poly1 = this._getRoomPolygonPoints(firstDuplicateRoom);
    const poly2 = this._getRoomPolygonPoints(newRoom);
    
    if (poly1.length === 0 || poly2.length === 0) {
      console.warn('[RoomCluster] Cannot merge: one or both rooms have no polygon');
      return;
    }
    
    // Gộp tất cả points từ 2 phòng
    const allPoints = [...poly1, ...poly2];
    
    // Tính convex hull
    const mergedPolygon = this._calculateConvexHull(allPoints);
    
    // Tính center mới
    const mergedCenter = MathUtils.calculateCenter(mergedPolygon);
    
    // Convert về local coordinates (relative to center)
    const localPolygon: Point2D[] = mergedPolygon.map((p) => ({
      x: p.x - mergedCenter.x,
      y: p.y - mergedCenter.y,
    }));
    
    // Cập nhật firstDuplicateRoom với polygon mới
    firstDuplicateRoom.setPolygon(localPolygon, true);
    firstDuplicateRoom.center = mergedCenter;
    firstDuplicateRoom.areaSquareMeters = MathUtils.calculateArea(localPolygon);
    
    // Cập nhật transform với center mới
    if (firstDuplicateRoom.transform) {
      const newTransform = new THREE.Matrix4().copy(firstDuplicateRoom.transform);
      newTransform.setPosition(mergedCenter.x, 0, mergedCenter.y);
      firstDuplicateRoom.transform = newTransform;
    }
    
    // Re-render firstDuplicateRoom
    if (firstDuplicateRoom.group) {
      firstDuplicateRoom.group.destroyChildren();
      firstDuplicateRoom.render(this.scale, false); // drawWalls = false vì cluster mode
      if (firstDuplicateRoom.group) {
        firstDuplicateRoom.group.moveToTop();
      }
    }
    
    console.log('[RoomCluster] Merged Room:', {
      identifier: firstDuplicateRoom.identifier,
      name: firstDuplicateRoom.name,
      center: mergedCenter,
      areaSquareMeters: firstDuplicateRoom.areaSquareMeters,
      polygon: localPolygon,
    });
    console.log('[RoomCluster] ====================================');
    
    // Batch draw để update
    this.konvaLayer?.batchDraw();
  }

  /**
   * Render room không vẽ tường
   */
  private _renderRoomWithoutWalls(room: RoomEntity): Konva.Group | null {
    // Trích xuất dữ liệu transform
    const transformPoints = MathUtils.applyTransform(
      room.polygon,
      room.transform
    );
    
    const roomFillColor = room.backgroundColor || ROOM_COLOR_ACTIVE;
    
    // Tạo group mới
    const group = new Konva.Group({
      id: room.identifier,
      draggable: false, // Không cho drag duplicate
      name: `${room.identifier}_room_group_duplicate`,
      listening: false, // Không lắng nghe events
    });
    
    // Tạo room shape (không vẽ tường)
    const roomShape = new Konva.Line({
      points: transformPoints.flatMap((p) => [p.x, p.y]),
      fill: roomFillColor,
      stroke: ROOM_BORDER_COLOR,
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: false,
      name: `${room.identifier}_room_shape_duplicate`,
      opacity: 0.7, // Làm mờ một chút để phân biệt với phòng gốc
    });
    group.add(roomShape);
    
    // Tính center và tạo label
    const center = MathUtils.calculateCenter(transformPoints);
    const area = room.areaSquareMeters || MathUtils.calculateArea(room.polygon);
    const labelText = this.createLabelText(room.name, area);
    
    const label = new Konva.Text({
      x: center.x,
      y: center.y,
      text: labelText,
      fontSize: 12 / this.scale,
      fontFamily: 'Arial',
      fill: '#000000',
      align: 'center',
      verticalAlign: 'middle',
      offsetX: 0,
      offsetY: 0,
      listening: false,
      name: `${room.identifier}_room_label_duplicate`,
    });
    group.add(label);
    
    return group;
  }

  /**
   * Lấy polygon points từ RoomEntity (đã transform)
   */
  private _getRoomPolygonPoints(room: RoomEntity): Point2D[] {
    // RoomEntity có property polygon, không phải method get2DPolygon()
    const polygon = room.polygon;
    if (!polygon || polygon.length === 0) {
      console.log('[RoomCluster] Room has no polygon:', {
        roomId: room.identifier,
        roomName: room.name,
        polygonLength: 0,
      });
      return [];
    }
    
    console.log('[RoomCluster] Room polygon (local):', {
      roomId: room.identifier,
      roomName: room.name,
      polygonPoints: polygon,
      polygonLength: polygon.length,
    });
    
    // Transform points từ local sang world coordinates
    // Sử dụng cách tương tự như findRoomContainingPoint
    const transformData = MathUtils.extractTransformData(room.transform.toArray());
    
    console.log('[RoomCluster] Transform data:', {
      roomId: room.identifier,
      posX: transformData.posX,
      posZ: transformData.posZ,
      rotation: transformData.rotation,
    });
    
    const transformedPoints = polygon.map((p: Point2D) => {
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
    
    console.log('[RoomCluster] Room polygon (transformed/world):', {
      roomId: room.identifier,
      roomName: room.name,
      transformedPoints: transformedPoints,
      transformedLength: transformedPoints.length,
    });
    
    return transformedPoints;
  }

  /**
   * Lấy tất cả points từ các phòng trong cluster
   */
  private _getAllClusterPoints(): Point2D[] {
    const allPoints: Point2D[] = [];
    this.selectedRoomCluster.forEach(roomId => {
      const room = this.entities.getByIdentifier(roomId) as RoomEntity | undefined;
      if (room) {
        const points = this._getRoomPolygonPoints(room);
        allPoints.push(...points);
      }
    });
    return allPoints;
  }

  /**
   * Kiểm tra xem hai phòng có liền kề nhau không
   */
  private areRoomsAdjacent(room1: RoomEntity, room2: RoomEntity): boolean {
    const poly1 = this._getRoomPolygonPoints(room1);
    const poly2 = this._getRoomPolygonPoints(room2);
    
    if (poly1.length === 0 || poly2.length === 0) return false;
    
    const THRESHOLD = 10 / (this.scale || 100);
    
    for (let i = 0; i < poly1.length; i++) {
      const p1Start = poly1[i];
      const p1End = poly1[(i + 1) % poly1.length];
      
      for (let j = 0; j < poly2.length; j++) {
        const p2Start = poly2[j];
        const p2End = poly2[(j + 1) % poly2.length];
        
        const dist1 = this._pointDistance(p1Start, p2Start);
        const dist2 = this._pointDistance(p1End, p2End);
        const dist3 = this._pointDistance(p1Start, p2End);
        const dist4 = this._pointDistance(p1End, p2Start);
        
        if ((dist1 < THRESHOLD && dist2 < THRESHOLD) || 
            (dist3 < THRESHOLD && dist4 < THRESHOLD)) {
          return true;
        }
      }
    }
    
    return false;
  }

  /**
   * Tính khoảng cách giữa hai điểm
   */
  private _pointDistance(p1: Point2D, p2: Point2D): number {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Tính toán convex hull
   */
  private _calculateConvexHull(points: Point2D[]): Point2D[] {
    if (points.length < 3) return points;
    
    let bottomPoint = points[0];
    let bottomIndex = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].y < bottomPoint.y || 
          (points[i].y === bottomPoint.y && points[i].x < bottomPoint.x)) {
        bottomPoint = points[i];
        bottomIndex = i;
      }
    }
    
    [points[0], points[bottomIndex]] = [points[bottomIndex], points[0]];
    
    const sortedPoints = points.slice(1).sort((a, b) => {
      const angleA = Math.atan2(a.y - bottomPoint.y, a.x - bottomPoint.x);
      const angleB = Math.atan2(b.y - bottomPoint.y, b.x - bottomPoint.x);
      if (angleA !== angleB) return angleA - angleB;
      const distA = this._pointDistance(a, bottomPoint);
      const distB = this._pointDistance(b, bottomPoint);
      return distA - distB;
    });
    
    const hull: Point2D[] = [bottomPoint];
    
    for (const point of sortedPoints) {
      while (hull.length > 1) {
        const p1 = hull[hull.length - 2];
        const p2 = hull[hull.length - 1];
        const cross = (p2.x - p1.x) * (point.y - p1.y) - (p2.y - p1.y) * (point.x - p1.x);
        if (cross <= 0) {
          hull.pop();
        } else {
          break;
        }
      }
      hull.push(point);
    }
    
    return hull;
  }

}