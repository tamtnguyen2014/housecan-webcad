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
  }

  createFromJson(rawData: any, rotation: number): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(rawData); // TODO: Create SetEntityFromRawData method
    return roomEntity;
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

  render(room: RoomEntity): void {
    if (!this.konvaGroup || !this.validate(room)) {
      return;
    }

    // Remove old container nếu có
    const oldContainer = this.roomContainers.get(room.identifier);
    if (oldContainer) {
      oldContainer.destroy();
    }

    const roomContainerGroup = room.render(this.scale);
    if (roomContainerGroup) {
      console.log('add room container group to konva layer', roomContainerGroup);
      
      // Setup event handlers trong RoomHandler thay vì để RoomEntity tự setup
      // Điều này đảm bảo handleRoomClick được gọi và transformer được hiển thị
      this.setupRoomEventHandlers(roomContainerGroup, room);
      
      // Lưu container vào map để quản lý
      this.roomContainers.set(room.identifier, roomContainerGroup);
      
      this.konvaLayer?.add(roomContainerGroup);
    }
  }

  renderAll(): void {
    if (!this.konvaGroup) {
      return;
    }
    this.entities.forEach(room => {
      if (this.validate(room)) {
        this.render(room);
      }
    });

    // Clear old containers
    // this.roomContainers.forEach(container => container.destroy());
    // this.roomContainers.clear();

    // // Render từng room
    // rooms.forEach(room => {
    //   if (this.validate(room)) {
    //     this.render(room);
    //   }
    // });
  }

  clear(): void {
    this.roomContainers.forEach(container => container.destroy());
    this.roomContainers.clear();
  }

  // ========== ROOM-SPECIFIC METHODS (không có trong EntityHandler) ==========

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
    this.destroyTransformer();
    
    if (!room.group) {
      console.warn('[ROOM TRANSFORMER] Room group not found');
      return;
    }
    
    // Đảm bảo transformer hiển thị 8 resize handles (4 góc + 4 cạnh)
    // enabledAnchors: mảng các anchor names để hiển thị
    // Mặc định Konva hiển thị tất cả handles, nhưng có thể set rõ ràng để đảm bảo
    this.transformer = new Konva.Transformer({
      nodes: [room.group],
      keepRatio: false,
      borderDash: [3, 3],
      borderStroke: '#00D9FF',
      borderStrokeWidth: 2,
      rotateEnabled: false,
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

  private handleRoomResizeEnd(
    e: Konva.KonvaEventObject<Event>,
    room: RoomEntity
  ): void {
    console.log('[ROOM HANDLER] handleRoomResizeEnd called', {
      roomId: room.identifier,
      target: e.target,
      roomGroup: room.group,
      isBeingUpdated: this.roomsBeingUpdated.has(room.identifier),
    });
    
    // Ngăn chặn vòng lặp vô hạn: nếu room đang được update, bỏ qua
    if (this.roomsBeingUpdated.has(room.identifier)) {
      console.log('[ROOM HANDLER] Room is being updated, skipping resize handler to prevent loop');
      return;
    }
    
    const konvaGroup = e.target as Konva.Group;
    if (!konvaGroup || !room.group || konvaGroup !== room.group) {
      console.warn('[ROOM HANDLER] handleRoomResizeEnd: Invalid group', {
        hasKonvaGroup: !!konvaGroup,
        hasRoomGroup: !!room.group,
        groupsMatch: konvaGroup === room.group,
      });
      return;
    }
    
    // Đánh dấu room đang được update
    this.roomsBeingUpdated.add(room.identifier);

    // 1. Capture Visual Transform Data
    const scaleX = konvaGroup.scaleX();
    const scaleY = konvaGroup.scaleY();
    const groupPos = konvaGroup.position();
    const oldPolygon = [...room.polygon];
    const oldCenter = { ...room.center };
    const oldTransform = room.transform ? room.transform.toArray() : [];
    
    console.log('[ROOM HANDLER] Before resize - Current state:', {
      oldPolygon: oldPolygon,
      oldCenter: oldCenter,
      oldTransform: oldTransform,
      scaleX,
      scaleY,
      groupPos,
    });

    // 2. Calculate NEW Polygon Points (Visual Bake for Polygon)
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return;
    
    const shapePoints = roomShape.points();
    const newWorldPoints: Point2D[] = [];

    for (let i = 0; i < shapePoints.length; i += 2) {
      const localX = shapePoints[i];
      const localY = shapePoints[i + 1];
      // Bake the Konva transform to get absolute World Coordinates
      const worldX = localX * scaleX + groupPos.x;
      const worldY = localY * scaleY + groupPos.y;
      newWorldPoints.push({ x: worldX, y: worldY });
    }

    // 3. Calculate New Room Center
    const bbox = this.getPolygonBbox(newWorldPoints);
    const newCenter = {
      x: bbox.x + bbox.width / 2,
      y: bbox.y + bbox.height / 2,
    };

    // 4. Convert world points to local coordinates (relative to room center)
    const newLocalPolygon: Point2D[] = newWorldPoints.map((p) => ({
      x: p.x - newCenter.x,
      y: p.y - newCenter.y,
    }));
    
    console.log('[ROOM HANDLER] Resize calculations:', {
      newWorldPoints: newWorldPoints,
      newCenter: newCenter,
      newLocalPolygon: newLocalPolygon,
    });

    // 5. Update RoomEntity polygon và center
    // Kiểm tra format của RoomEntity trước khi resize
    const beforeResizeFormat = {
      id: room.id,
      identifier: room.identifier,
      category: room.category,
      name: room.name,
      backgroundColor: room.backgroundColor,
      wallColor: room.wallColor,
      imagePath: room.imagePath,
      attributes: { ...room.attributes },
    };
    console.log('[ROOM HANDLER] Before resize - RoomEntity format:', beforeResizeFormat);
    
    // Lưu polygon ở local coordinates (relative to center)
    // Điều này đảm bảo polygon luôn ở local space, transform sẽ đưa nó về world space
    room.setPolygon(newLocalPolygon, true); // preserveTransform = true để giữ nguyên transform
    
    // Cập nhật transform để đưa center về đúng vị trí trong world coordinates
    // Giữ nguyên rotation và scale, chỉ cập nhật translation
    if (room.transform) {
      const currentTransform = room.transform;
      const newTransform = new THREE.Matrix4().copy(currentTransform);
      // Cập nhật translation để đưa center về đúng vị trí
      newTransform.setPosition(newCenter.x, 0, newCenter.y); // X, Y (Z trong 3D = Y trong 2D)
      room.transform = newTransform;
      
      // Cập nhật referenceOriginTransform nếu có
      if (room.attributes?.referenceOriginTransform) {
        const refTransform = new THREE.Matrix4();
        refTransform.setPosition(newCenter.x, 0, newCenter.y);
        const referenceOriginTransform = new Array(16);
        refTransform.toArray(referenceOriginTransform);
        room.attributes.referenceOriginTransform = referenceOriginTransform;
      }
      
      console.log('[ROOM HANDLER] Updated transform after resize:', {
        oldTranslation: { x: currentTransform.elements[12], y: currentTransform.elements[14] },
        newTranslation: { x: newCenter.x, y: newCenter.y },
        expectedCenter: newCenter,
        newTransformArray: room.transform.toArray(),
      });
    }
    
    // Center sẽ được tính lại trong createGroup() từ transformPoints (world coordinates)
    // Không cần set center ở đây vì createGroup() sẽ tính đúng sau khi apply transform
    
    console.log('[ROOM HANDLER] After setPolygon and transform update:', {
      roomPolygon: room.polygon,
      roomCenter: room.center,
      roomTransform: room.transform ? room.transform.toArray() : null,
    });
    
    // Tính lại walls từ polygon mới
    room.addExternalWalls();
    
    // Kiểm tra format của RoomEntity sau khi resize
    const afterResizeFormat = {
      id: room.id,
      identifier: room.identifier,
      category: room.category,
      name: room.name,
      backgroundColor: room.backgroundColor,
      wallColor: room.wallColor,
      imagePath: room.imagePath,
      attributes: { ...room.attributes },
    };
    console.log('[ROOM HANDLER] After resize - RoomEntity format:', afterResizeFormat);
    
    // So sánh để đảm bảo format không thay đổi
    const formatPreserved = 
      JSON.stringify(beforeResizeFormat) === JSON.stringify(afterResizeFormat);
    
    if (!formatPreserved) {
      console.warn('[ROOM HANDLER] ⚠️ Format changed during resize!', {
        before: beforeResizeFormat,
        after: afterResizeFormat,
      });
    } else {
      console.log('[ROOM HANDLER] ✅ Format preserved during resize');
    }

    // 6. Reset Visuals & Update chỉ room đã resize, không vẽ lại tất cả
    // Tạm thời remove transformend listener để tránh trigger khi reset scale/position
    konvaGroup.off('transformend');
    
    // Đảm bảo id của group luôn là identifier
    konvaGroup.id(room.identifier);
    konvaGroup.name(`${room.identifier}_room_group`);
    konvaGroup.scaleX(1);
    konvaGroup.scaleY(1);
    konvaGroup.position({ x: 0, y: 0 });

    // Xóa tất cả children cũ (room shape, walls, nodes, label)
    konvaGroup.destroyChildren();

    // Vẽ lại room với polygon và walls mới
    // Gán lại group để render vào đúng group
    room.group = konvaGroup;
    room.render(this.scale);

    // Thêm lại event handlers sau khi render lại (vì destroyChildren có thể xóa listeners)
    // Điều này sẽ add lại transformend listener
    this.setupRoomEventHandlers(konvaGroup, room);

    // Cập nhật transformer để đảm bảo nó vẫn attach vào group đã resize
    if (this.selectedRoomId === room.identifier) {
      this.updateTransformer(room);
    }

    // Chỉ batchDraw layer, không vẽ lại tất cả
    this.konvaLayer?.batchDraw();

    // 7. Emit Events
    // Serialize polygon thành plain objects để tránh circular reference
    const serializedPolygon = room.polygon.map(p => ({ x: p.x, y: p.y }));
    const payload = {
      roomId: room.identifier,
      newPolygon: serializedPolygon,
      newCenter: { x: newCenter.x, y: newCenter.y },
      newTransform: room.transform ? room.transform.toArray() : [],
    };

    // Bỏ đánh dấu room đang được update TRƯỚC KHI emit event
    // Điều này cho phép các handler khác xử lý event mà không bị block
    this.roomsBeingUpdated.delete(room.identifier);
    
    console.log('[ROOM HANDLER] Resize completed, removed from updating set');

    this.eventBus?.emit('room-resized', payload);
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
}