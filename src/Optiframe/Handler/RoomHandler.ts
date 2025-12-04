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
  private clusterOutlines: Konva.Line[] = [];
  private clusterOutlineGroup: Konva.Group | null = null;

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
    // Room-specific logic
  }

  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    // Room-specific logic
  }

  private handleRoomDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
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
      room.render(this.scale);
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
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    this.roomClusterMode = enabled;
    if (enabled) {
      // Khi bật cluster mode: tắt transformer và clear selection thông thường
      this.destroyTransformer();
      this.selectedRoomId = null;
      console.log('[RoomCluster] Cluster mode enabled, transformer disabled');
    } else {
      // Khi tắt cluster mode: clear cluster selection
      this.clearRoomClusterSelection();
      console.log('[RoomCluster] Cluster mode disabled');
    }
  }

  /**
   * Clear selection của cụm phòng
   */
  public clearRoomClusterSelection(): void {
    this.selectedRoomCluster.clear();
    this._removeClusterOutline();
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
    
    // Mỗi lần click vào phòng, chỉ vẽ outline bao quanh phòng đó
    // Không cần kiểm tra adjacency hay mở rộng cluster
    const outlinePoints = this._getRoomPolygonPoints(room);
    if (outlinePoints.length > 0) {
      console.log('[RoomCluster] Drawing outline for room:', room.name, 'polygon points:', outlinePoints.length);
      this._drawClusterOutline(outlinePoints);
      // Lưu phòng được chọn (để có thể dùng sau này nếu cần)
      this.selectedRoomCluster.clear();
      this.selectedRoomCluster.add(room.identifier);
    } else {
      console.warn('[RoomCluster] Room has no polygon points');
    }
    
    console.log('[RoomCluster] ================================================');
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

  /**
   * Vẽ outline của cụm phòng
   */
  private _drawClusterOutline(outlinePoints: Point2D[]): void {
    if (outlinePoints.length < 3) {
      console.warn('[RoomCluster] Outline points < 3, cannot draw outline');
      return;
    }
    
    // Xóa outline cũ trước khi vẽ mới
    this._removeClusterOutline();
    
    if (!this.clusterOutlineGroup) {
      this.clusterOutlineGroup = new Konva.Group({
        name: 'room-cluster-outline-group',
        listening: false,
      });
      
      // Thêm vào konvaGroup (groups.rooms) thay vì konvaLayer để cùng coordinate system với rooms
      if (this.konvaGroup) {
        this.konvaGroup.add(this.clusterOutlineGroup);
        this.clusterOutlineGroup.moveToTop();
        console.log('[RoomCluster] Created cluster outline group and added to konvaGroup');
      } else {
        console.error('[RoomCluster] Cannot get konvaGroup, cannot draw outline');
        return;
      }
    }
    
    const flatPoints = outlinePoints.flatMap(p => [p.x, p.y]);
    console.log('[RoomCluster] ========== DRAWING CLUSTER OUTLINE ==========');
    console.log('[RoomCluster] Outline points (Point2D[]):', outlinePoints);
    console.log('[RoomCluster] Outline flat points (number[]):', flatPoints);
    console.log('[RoomCluster] Outline points count:', outlinePoints.length);
    console.log('[RoomCluster] First few points:', outlinePoints.slice(0, 3));
    
    // Tăng strokeWidth để dễ thấy hơn (tối thiểu 3 pixels)
    const strokeWidth = Math.max(3, 4 / (this.scale || 100));
    const outlineColor = '#66FFFF';
    
    console.log('[RoomCluster] Outline style:', {
      stroke: outlineColor,
      strokeWidth: strokeWidth,
      scale: this.scale,
    });
    
    const newOutline = new Konva.Line({
      points: flatPoints,
      stroke: outlineColor,
      strokeWidth: strokeWidth,
      fill: 'transparent',
      closed: true,
      listening: false,
      dash: [5, 5],
      name: 'room-cluster-outline',
      opacity: 1,
      visible: true,
      globalCompositeOperation: 'source-over', // Đảm bảo vẽ đúng cách
    });
    
    console.log('[RoomCluster] Konva.Line created:', {
      points: newOutline.points(),
      stroke: newOutline.stroke(),
      strokeWidth: newOutline.strokeWidth(),
      visible: newOutline.visible(),
      opacity: newOutline.opacity(),
      closed: newOutline.closed(),
    });
    
    this.clusterOutlines.push(newOutline);
    
    if (this.clusterOutlineGroup) {
      this.clusterOutlineGroup.add(newOutline);
      
      // Đảm bảo outline ở trên cùng trong group
      newOutline.moveToTop();
      
      // Force redraw - sử dụng layer từ group
      const layer = this.clusterOutlineGroup.getLayer();
      if (layer) {
        // Đảm bảo cluster outline group ở trên cùng trong konvaGroup
        if (this.konvaGroup) {
          // Tìm tất cả room groups và move cluster group lên trên chúng
          const roomGroups = this.konvaGroup.find('.room_group');
          if (roomGroups.length > 0) {
            // Move cluster group lên trên tất cả room groups
            this.clusterOutlineGroup.moveToTop();
          }
        }
        
        // Force redraw
        layer.batchDraw();
        
        console.log('[RoomCluster] ========== OUTLINE ADDED SUCCESSFULLY ==========');
        console.log('[RoomCluster] Total outlines:', this.clusterOutlines.length);
        console.log('[RoomCluster] Outline shape properties:', {
          stroke: newOutline.stroke(),
          strokeWidth: newOutline.strokeWidth(),
          pointsCount: flatPoints.length / 2,
          points: newOutline.points(),
          visible: newOutline.visible(),
          opacity: newOutline.opacity(),
          x: newOutline.x(),
          y: newOutline.y(),
          position: newOutline.position(),
          width: newOutline.width(),
          height: newOutline.height(),
        });
        console.log('[RoomCluster] Cluster outline group:', {
          name: this.clusterOutlineGroup.name(),
          childrenCount: this.clusterOutlineGroup.children.length,
          visible: this.clusterOutlineGroup.visible(),
          zIndex: this.clusterOutlineGroup.zIndex(),
        });
        console.log('[RoomCluster] KonvaGroup info:', {
          childrenCount: this.konvaGroup?.children.length || 0,
          hasClusterGroup: !!this.konvaGroup?.findOne('.room-cluster-outline-group'),
          clusterGroupIndex: this.konvaGroup ? this.konvaGroup.children.indexOf(this.clusterOutlineGroup) : -1,
        });
        console.log('[RoomCluster] ================================================');
      } else {
        console.error('[RoomCluster] Cannot get layer from group');
      }
    }
  }

  /**
   * Xóa tất cả outline của cụm phòng
   */
  private _removeClusterOutline(): void {
    // Xóa tất cả outline lines
    this.clusterOutlines.forEach(outline => {
      try {
        if (outline && outline.getParent()) {
          outline.destroy();
        }
      } catch (e) {
        // Outline đã bị destroy rồi, bỏ qua
      }
    });
    this.clusterOutlines = [];
    
    // Xóa children của group nhưng giữ lại group để tái sử dụng
    if (this.clusterOutlineGroup) {
      this.clusterOutlineGroup.destroyChildren();
    }
  }
}