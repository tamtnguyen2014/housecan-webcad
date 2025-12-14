import { EntityHandler } from './EntityHandler';
import { RoomEntity, WallEntity } from '../Entity';
import { RoomNode } from '../Entity/RoomEntity';
import { RoomItem, BaseItem, Category } from '../../Services';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { Point2D, MathUtils, convertEntityToJson } from '../Utils';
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
const ROOM_NAME = 'room_shape';
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;

/**
 * Handler cho RoomEntity
 */
export class RoomHandler extends EntityHandler<RoomEntity> {
  private static instance: RoomHandler | null = null;

  static getInstance(): RoomHandler {
    if (!RoomHandler.instance) {
      RoomHandler.instance = new RoomHandler();
    }
    return RoomHandler.instance;
  }

  static resetInstance(): void {
    if (RoomHandler.instance) {
      RoomHandler.instance.clear();
      RoomHandler.instance = null;
    }
  }
  private snapManager?: SnapManager;
  private isSnapActive: boolean = false;
  private currentSnapValue: string = '1';
  private gridModule: number = ViewerConfig.GRID.DEFAULT_MODULE;
  private transformer: Konva.Transformer | null = null;
  private selectedRoomId: string | null = null;
  private roomsBeingUpdated: Set<string> = new Set();
  private roomClusterMode: boolean = false;
  private selectedRoomCluster: Set<string> = new Set();
  private floorPlan: any = null;
  private selectedRoomGroups: Map<string, Konva.Group> = new Map();
  private selectedRooms: Map<string, RoomEntity> = new Map();
  private nodeDragState: Map<string, { polygonIndex: number; initialPoint: Point2D }> = new Map();
  private firstSelectedRoomId: string | null = null;
  private cachedPolygonCorners: Point2D[] | null = null;
  private previewShape: Konva.Line | null = null;
  private readonly CLUSTER_MODE_BACKGROUND_COLOR = '#00A5CF';
  private readonly ADJACENCY_THRESHOLD = 0.2;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  // (getInstance, resetInstance, constructor đã được định nghĩa ở trên)

  // ============================================================================
  // Rendering Context Setup
  // ============================================================================

  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);

    this.snapManager = new SnapManager(
      15,
      ViewerConfig.GRID.DEFAULT_MODULE,
      scale,
      0.5
    );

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

    const stage = konvaLayer.getStage();
    if (stage) {
      stage.off('click.clearRoomSelection');
      stage.on('click.clearRoomSelection', (e: Konva.KonvaEventObject<MouseEvent>) => {
        const target = e.target;
        const targetType = target.getType();
        
        let isRoomGroup = false;
        if (target instanceof Konva.Group && target.id()) {
          const targetId = target.id();
          isRoomGroup = this.entities.items.some(room => room.identifier === targetId);
        }
        
        if ((targetType === 'Stage' || targetType === 'Layer') && !isRoomGroup) {
          if (this.selectedRoomId) {
            this.selectedRoomId = null;
            this.destroyTransformer();
            this.clearRotationControl('');
            this.konvaLayer?.batchDraw();
          }
        }
      });
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): RoomEntity {
    const roomEntity = new RoomEntity();
    this.addEntity(roomEntity);
    return roomEntity;
  }

  getEntity(identifier: string): RoomEntity | null {
    return this.entities.getByIdentifier(identifier) as RoomEntity | null;
  }

  createFromJson(rawData: any, rotation: number): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(rawData);
    return roomEntity;
  }

  createFromItem(item: RoomItem): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(item);
    return roomEntity;
  }

  render(entity: RoomEntity): void {
    // Gọi entity.render() với drawWalls = true để đảm bảo walls được vẽ
    const entityGroup = entity.render(this.scale, true);
    
    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();
      
      if (currentParent !== this.konvaGroup) {
        this.konvaGroup?.add(entityGroup);
      }
      
      this.konvaLayer?.batchDraw();
    }

    setTimeout(() => {
      const entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (entityGroup) {
        entity.group = entityGroup;
        this.setupRoomEventHandlers(entityGroup, entity);
      }
    }, 0);
  }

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
    const stage = this.konvaLayer?.getStage();
    if (stage) {
      stage.off('click.clearRoomSelection');
    }
    
    this.selectedRoomId = null;
    this.destroyTransformer();
  }

  addEntity(roomEntity: RoomEntity): void {
    this.entities.add(roomEntity);
  }

  /**
   * Tạo RoomEntity từ polygon khi vẽ
   */
  createFromPolygon(polygon: Point2D[], item: BaseItem): RoomEntity {
    if (item.category !== Category.ROOM) {
      throw new Error('Item must be a RoomItem');
    }

    const roomItem = item as RoomItem;
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(roomItem);
    roomEntity.setPolygon(polygon,false, roomEntity.transform, roomEntity.transform);

    this.entities.add(roomEntity);
    console.log('roomEntity', roomEntity);
    return roomEntity;
  }


  // ============================================================================
  // Room Containment
  // ============================================================================

  /**
   * Tìm room entity chứa một point
   */
  findRoomContainingPoint(pointX: number, pointY: number): RoomEntity | null {
    for (const roomEntity of this.entities.items) {
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) {
        continue;
      }

      const transformData = MathUtils.extractTransformData(roomEntity.transform.toArray());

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

      const isInside = MathUtils.isPointInPolygon({ x: pointX, y: pointY }, transformedPolygon);

      if (isInside) {
        return roomEntity;
      }
    }

    return null;
  }

  // ============================================================================
  // Room Selection & Transformer
  // ============================================================================

  private clearRotationControl(roomId: string): void {
    if (this.konvaLayer) {
      const rotationControls = this.konvaLayer.find('.rotation-control-group');
      rotationControls.forEach((control) => {
        control.destroy();
      });
      this.konvaLayer.batchDraw();
    }
  }

  

  // ============================================================================
  // Room Interaction Events
  // ============================================================================

  private setupRoomEventHandlers(
    containerGroup: Konva.Group,
    room: RoomEntity
  ): void {
    containerGroup.off('click');
    containerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleRoomClick(e, room);
    });

    containerGroup.off('dragstart');
    containerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragStart(e, room);
    });

    containerGroup.off('dragmove');
    containerGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragMove(e);
    });

    containerGroup.off('dragend');
    containerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleRoomDragEnd(e, room);
    });

    containerGroup.off('contextmenu');
    containerGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleRoomContextMenu(e, room);
    });

    // Setup node event handlers
    this.setupNodeEventHandlers(containerGroup, room);
  }

  // ============================================================================
  // Node Drag Handlers
  // ============================================================================

  /**
   * Setup event handlers cho room nodes (Konva.Circle)
   */
  private setupNodeEventHandlers(
    containerGroup: Konva.Group,
    room: RoomEntity
  ): void {
    // Tìm tất cả nodes có class 'room-node'
    const nodes = containerGroup.find('.room-node');
    
    nodes.forEach((node) => {
      const circle = node as Konva.Circle;
      const nodeId = circle.id();
      
      if (!nodeId) {
        console.warn('[RoomHandler.setupNodeEventHandlers] Node has no id');
        return;
      }

      // Remove existing handlers to avoid duplicates
      circle.off('click');
      circle.off('dragstart');
      circle.off('dragmove');
      circle.off('dragend');

      // Click handler
      circle.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
        e.cancelBubble = true; // Prevent room click event
        this.handleNodeClick(e, room, nodeId);
      });

      // Drag handlers
      circle.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragStart(e, room, nodeId);
      });

      circle.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragMove(e, room, nodeId);
      });

      circle.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragEnd(e, room, nodeId);
      });
    });
  }

  /**
   * Handle node click event
   */
  private handleNodeClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity,
    nodeId: string
  ): void {
    const node = room.getNodeById(nodeId);
    
    if (!node) {
      console.warn(`[RoomHandler.handleNodeClick] Node not found: ${nodeId}`);
      return;
    }

    // Lấy các walls liên quan
    const relatedWalls = room.wallEntities.filter(wall => 
      node.wallIds.includes(wall.identifier)
    );

    // Log ra màn hình
    console.log('=== Node Click Event ===');
    console.log('Node ID:', nodeId);
    console.log('Node:', node);
    console.log('Node Point:', node.point);
    console.log('Related Wall IDs:', node.wallIds);
    console.log('Related Walls:', relatedWalls);
    console.log('========================');
  }

  /**
   * Handle node drag start event
   */
  private handleNodeDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity,
    nodeId: string
  ): void {
    const node = room.getNodeById(nodeId);
    if (!node) {
      console.warn(`[RoomHandler.handleNodeDragStart] Node not found: ${nodeId}`);
      return;
    }

    // Tìm polygon index từ node point ban đầu
    const polygonIndex = this._findPolygonPointIndex(room, node.point);
    if (polygonIndex === -1) {
      console.warn(`[RoomHandler.handleNodeDragStart] Cannot find polygon index for node: ${nodeId}`);
      return;
    }

    // Lưu state vào RoomHandler để dùng trong drag move và drag end
    this.nodeDragState.set(nodeId, {
      polygonIndex: polygonIndex,
      initialPoint: { ...node.point }
    });

    console.log('[RoomHandler.handleNodeDragStart] Node drag started:', {
      nodeId,
      polygonIndex,
      initialPoint: node.point
    });
  }

  /**
   * Handle node drag move event
   */
  private handleNodeDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity,
    nodeId: string
  ): void {
    const node = room.getNodeById(nodeId);
    if (!node) {
      console.warn(`[RoomHandler.handleNodeDragMove] Node not found: ${nodeId}`);
      return;
    }

    // Lấy polygonIndex từ state đã lưu khi drag start
    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) {
      console.warn(`[RoomHandler.handleNodeDragMove] No drag state for node: ${nodeId}`);
      return;
    }

    const circle = e.target as Konva.Circle;
    const currentPosition = circle.position();
    const polygonIndex = dragState.polygonIndex;

    // Convert world position về local coordinates
    const localPoint = MathUtils.applyInverseTransform(currentPosition, room.transform);
    
    // Update polygon point với local coordinates (chỉ update nếu polygonIndex hợp lệ)
    if (polygonIndex > -1) {
      room.polygon[polygonIndex] = { x: localPoint.x, y: localPoint.y };
    }
    
    // Update node point
    node.point = { x: currentPosition.x, y: currentPosition.y };

    // Update area
    room.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(room.polygon);

    // Update connected walls real-time
    this._updateConnectedWalls(room, node);

    // Recalculate room center
    const newBbox = this._getPolygonBbox(room.polygon);
    room.center = {
      x: newBbox.x + newBbox.width / 2,
      y: newBbox.y + newBbox.height / 2,
    };
  }

  /**
   * Handle node drag end event
   */
  private handleNodeDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity,
    nodeId: string
  ): void {
    const node = room.getNodeById(nodeId);
    if (!node) {
      console.warn(`[RoomHandler.handleNodeDragEnd] Node not found: ${nodeId}`);
      return;
    }

    // Lấy polygonIndex từ state đã lưu khi drag start
    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) {
      console.warn(`[RoomHandler.handleNodeDragEnd] No drag state for node: ${nodeId}`);
      return;
    }

    const circle = e.target as Konva.Circle;
    const newPosition = circle.position();
    const polygonIndex = dragState.polygonIndex;

    // Xóa state sau khi dùng
    this.nodeDragState.delete(nodeId);

    // Convert world position về local coordinates
    const localPoint = MathUtils.applyInverseTransform(newPosition, room.transform);

    // Final update polygon point với local coordinates (chỉ update nếu polygonIndex hợp lệ)
    if (polygonIndex > -1) {
      room.polygon[polygonIndex] = { x: localPoint.x, y: localPoint.y };
    }
    
    // Update node point
    node.point = { x: newPosition.x, y: newPosition.y };

    // Update area
    room.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(room.polygon);

    // Recalculate room center
    const newBbox = this._getPolygonBbox(room.polygon);
    room.center = {
      x: newBbox.x + newBbox.width / 2,
      y: newBbox.y + newBbox.height / 2,
    };

    // Re-render room để đảm bảo consistency
    if (room.group) {
      room.group.destroyChildren();
      room.render(this.scale, true);
      this.setupRoomEventHandlers(room.group, room);
    }

    this.konvaLayer?.batchDraw();

    // Log ra màn hình
    console.log('=== Node Drag End Event ===');
    console.log('Node ID:', nodeId);
    console.log('Polygon Index:', polygonIndex);
    console.log('New Position (world):', newPosition);
    console.log('New Position (local):', localPoint);
    console.log('Updated Polygon:', room.polygon);
    console.log('Updated Center:', room.center);
    console.log('Related Wall IDs:', node.wallIds);
    console.log('==========================');

    // Emit event
    this.eventBus?.emit('room-node-dragged', {
      roomId: room.identifier,
      nodeId: nodeId,
      polygonIndex: polygonIndex,
      newPosition: newPosition,
      newPolygon: room.polygon,
      newCenter: room.center,
      data: convertEntityToJson(room)
    });
  }

  /**
   * Tìm polygon point index từ node point
   * Node point phải match với một polygon point (đã transform) trong tolerance
   * @returns Polygon point index nếu tìm thấy, -1 nếu không tìm thấy
   */
  private _findPolygonPointIndex(room: RoomEntity, nodePoint: Point2D): number {
    const tolerance = 0.1;
    const worldPolygon = MathUtils.applyTransform(room.polygon, room.transform);
    
    for (let i = 0; i < worldPolygon.length; i++) {
      const distance = MathUtils.calculateDistance(nodePoint, worldPolygon[i]);
      if (distance <= tolerance) {
        return i;
      }
    }
    
    return -1;
  }

  /**
   * Update connected walls khi node được drag
   * Update dựa vào node.wallIds thay vì polygonIndex
   * wall.startPoint và wall.endPoint đã là world coordinates (từ sortWallsByPolygonOrder)
   */
  private _updateConnectedWalls(room: RoomEntity, node: RoomNode): void {
    if (!room.group) {
      console.warn('[RoomHandler._updateConnectedWalls] Room group not found');
      return;
    }

    // Lấy initialPoint từ state đã lưu trong RoomHandler
    const dragState = this.nodeDragState.get(node.id);
    if (!dragState) {
      console.warn(`[RoomHandler._updateConnectedWalls] No drag state for node: ${node.id}`);
      return;
    }

    const tolerance = 0.1;
    const initialPoint = dragState.initialPoint; // Vị trí ban đầu của node
    const newNodePoint = node.point; // Vị trí mới của node (đã được update)

    // Loop qua tất cả walls liên quan đến node này
    for (const wallId of node.wallIds) {
      const wall = room.wallEntities.find(w => w.identifier === wallId);
      if (!wall) {
        console.warn(`[RoomHandler._updateConnectedWalls] Wall not found: ${wallId}`);
        continue;
      }

      // wall.startPoint và wall.endPoint đã là world coordinates (không cần transform)
      // So sánh với initialPoint (vị trí ban đầu) để xác định node match với startPoint hay endPoint
      const distanceToStart = MathUtils.calculateDistance(initialPoint, wall.startPoint);
      const distanceToEnd = MathUtils.calculateDistance(initialPoint, wall.endPoint);
      
      // Debug log để hiểu vấn đề
      if (distanceToStart > tolerance && distanceToEnd > tolerance) {
        console.warn(`[RoomHandler._updateConnectedWalls] Node point does not match wall endpoints for wall: ${wallId}`, {
          initialPoint,
          wallStartPoint: wall.startPoint,
          wallEndPoint: wall.endPoint,
          distanceToStart,
          distanceToEnd,
          tolerance
        });
      }
      
      if (distanceToStart <= tolerance) {
        // Node match với startPoint → update startPoint với vị trí mới
        wall.startPoint = newNodePoint;
      } else if (distanceToEnd <= tolerance) {
        // Node match với endPoint → update endPoint với vị trí mới
        wall.endPoint = newNodePoint;
      } else {
        // Không match, skip wall này
        // Có thể node này không phải endpoint của wall này (ví dụ: internal wall chỉ match 1 điểm)
        continue;
      }

      // Recalculate wall properties
      const centerX = (wall.startPoint.x + wall.endPoint.x) / 2;
      const centerY = (wall.startPoint.y + wall.endPoint.y) / 2;
      const length = Math.sqrt(
        Math.pow(wall.endPoint.x - wall.startPoint.x, 2) + 
        Math.pow(wall.endPoint.y - wall.startPoint.y, 2)
      );
      const angle = (-Math.atan2(wall.endPoint.y - wall.startPoint.y, wall.endPoint.x - wall.startPoint.x) * 180) / Math.PI;

      wall.center = { x: centerX, y: centerY };
      wall.length = length;
      wall.rotation = angle;

      // Update transform
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY((angle * Math.PI) / 180);
      wallTransform.setPosition(centerX, 0, -centerY);
      wall.transform = wallTransform;

      // Sau khi update wall, update lại initialPoint trong dragState để các walls khác có thể so sánh với vị trí mới
      // Nhưng chỉ update nếu wall được update thành công (không skip)
      // Điều này đảm bảo các walls khác có thể so sánh với vị trí mới của node
      if (dragState) {
        dragState.initialPoint = { ...newNodePoint };
      }

      // Update Konva wall line real-time
      const wallLine = room.group.findOne(`#${wallId}`) as Konva.Line;
      if (wallLine) {
        const newPoints = [
          wall.startPoint.x, wall.startPoint.y,
          wall.endPoint.x, wall.endPoint.y
        ];
        wallLine.points(newPoints);
        console.log(`[RoomHandler._updateConnectedWalls] Updated wall ${wallId} with points:`, newPoints);
      } else {
        console.warn(`[RoomHandler._updateConnectedWalls] Wall line not found for wallId: ${wallId}`);
        // Debug: list all wall IDs in group
        const allWalls = room.group.find('Line');
        console.log(`[RoomHandler._updateConnectedWalls] Available wall IDs in group:`, 
          allWalls.map(w => ({ id: w.id(), name: w.name() }))
        );
      }
    }

    // Update room shape với transformed polygon
    const transformedPolygon = MathUtils.applyTransform(room.polygon, room.transform);
    const roomShape = room.group.findOne(`#${room.identifier}_room_shape`) as Konva.Line;
    if (roomShape) {
      roomShape.points(transformedPolygon.flatMap((p) => [p.x, p.y]));
    }

    // Dùng this.konvaLayer thay vì room.group.getLayer() để đảm bảo render đúng
    this.konvaLayer?.batchDraw();
  }

  /**
   * Helper method để tính bbox của polygon
   */
  private _getPolygonBbox(polygon: Point2D[]): { x: number; y: number; width: number; height: number } {
    if (polygon.length === 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }

    let minX = polygon[0].x;
    let minY = polygon[0].y;
    let maxX = polygon[0].x;
    let maxY = polygon[0].y;

    for (const point of polygon) {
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

  private handleRoomClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity
  ): void {
    e.cancelBubble = true;
    
    if (this.roomClusterMode) {
      this._handleRoomClusterClick(room);
      return;
    }
    
    if (this.selectedRoomId === room.identifier) {
      this.selectedRoomId = null;
      this.destroyTransformer();
      this.clearRotationControl(room.identifier);
    } else {
      this.selectedRoomId = room.identifier;
      this.clearRotationControl(room.identifier);
      this.updateTransformer(room);
    }
    
    this.eventBus?.emit('room-clicked', {
      roomId: room.identifier,
      roomData: convertEntityToJson(room)
    });
  }

  private handleRoomDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    const isMergedRoom = room.attributes?.isMergedRoom === true;
    
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      const group = e.target as Konva.Group;
      if (group) {
        group.position({ x: 0, y: 0 });
      }
      return;
    }
  }

  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    const group = e.target as Konva.Group;
    const roomId = group.id();
    const room = this.entities.items.find(r => r.identifier === roomId);
    const isMergedRoom = room?.attributes?.isMergedRoom === true;
    
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      if (group) {
        group.position({ x: 0, y: 0 });
      }
      return;
    }
  }

  private handleRoomDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    const isMergedRoom = room.attributes?.isMergedRoom === true;
    
    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      const group = e.target as Konva.Group;
      if (group) {
        group.position({ x: 0, y: 0 });
        group.getLayer()?.batchDraw();
      }
      return;
    }
    
    const deltaX = e.target.x();
    const deltaY = e.target.y();

    // Only update if there was actual movement
    if (Math.abs(deltaX) < 0.01 && Math.abs(deltaY) < 0.01) {
      return;
    }
    
    const currentTransform = room.transform.toArray();
    currentTransform[12] += deltaX;
    currentTransform[14] += deltaY;  // Negate because transform matrix uses negated Y
    room.transform.fromArray(currentTransform);

    const walls = room.wallEntities;
    if (walls && walls.length > 0) {
      walls.forEach(wall => {
        
        const wallTransformArr = wall.transform.toArray();
        wallTransformArr[12] += deltaX;
        wallTransformArr[14] -= deltaY;  // Negate because transform matrix uses negated Y
        wall.transform.fromArray(wallTransformArr);

        wall.center.x += deltaX;
        wall.center.y += deltaY;  // Wall positions are in Konva coordinate space (not negated)

        wall.startPoint.x += deltaX;
        wall.startPoint.y += deltaY;  // Wall positions are in Konva coordinate space (not negated)

        wall.endPoint.x += deltaX;
        wall.endPoint.y += deltaY;  // Wall positions are in Konva coordinate space (not negated)
      });
    }

    // Reset group position and re-render to bake transform into shape
    const konvaGroup = e.target as Konva.Group;
    konvaGroup.position({ x: 0, y: 0 });
    konvaGroup.destroyChildren();
    
    room.group = konvaGroup;
    room.render(this.scale, true);
    this.setupRoomEventHandlers(konvaGroup, room);
    
    this.konvaLayer?.batchDraw();
    this.transformer?.forceUpdate()
    this.eventBus?.emit('room-dragged', {
      roomData: convertEntityToJson(room),
      wallsData: walls?.map(wall=>{return convertEntityToJson(wall)}),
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
      left: e.evt.clientX,
      roomData:convertEntityToJson(room),
    });
  }
  private updateTransformer(room: RoomEntity): void {
    if (this.roomClusterMode) {
      this.destroyTransformer();
      return;
    }
    
    this.destroyTransformer();
    
    if (!room.group) {
      console.warn('[ROOM TRANSFORMER] Room group not found');
      return;
    }
    
    (room.group as any)._initialRotation = room.group.rotation() || 0;
    
    this.transformer = new Konva.Transformer({
      nodes: [room.group],
      keepRatio: false,
      borderDash: [3, 3],
      borderStroke: '#00D9FF',
      borderStrokeWidth: 2,
      rotateEnabled: true,
      centeredScaling: false,
      resizeEnabled: true,
      padding: 0,
      ignoreStroke: true,
      enabledAnchors: [
        'top-left',
        'top-center',
        'top-right',
        'middle-right',
        'bottom-right',
        'bottom-center',
        'bottom-left',
        'middle-left',
      ],
      anchorSize: 8,
      anchorFill: '#00D9FF',
      anchorStroke: '#FFFFFF',
      anchorStrokeWidth: 2,
    });
    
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
      
      // Counter-scale text labels to maintain their size during resize
      const textNodes = room.group.find('Text');
      textNodes.forEach((textNode) => {
        textNode.scale({
          x: 1 / scaleX,
          y: -1 / scaleY
        });
      });
    });
    room.group.off('transformend');
    
    room.group.on('transformend', (e: Konva.KonvaEventObject<Event>) => {
      
      this.handleRoomResizeEnd(e, room);
    });
    
    const layer = this.konvaLayer;
    if (layer) {
      layer.add(this.transformer);
      this.transformer.forceUpdate();
      this.transformer.moveToTop();
      layer.batchDraw();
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
  private handleRoomResizeEnd(
    e: Konva.KonvaEventObject<Event>,
    room: RoomEntity
  ): void {
    const konvaGroup = e.target as Konva.Group;
    if (!konvaGroup || !room.group || konvaGroup !== room.group) {
      return;
    }

    try {
      
      const transform = konvaGroup.getTransform();

      const walls = room.wallEntities;
      
      walls.forEach(wall => {
        const newStart = transform.point(wall.startPoint);
        const newEnd = transform.point(wall.endPoint);

        wall.startPoint = newStart;
        wall.endPoint = newEnd;
        
        wall.center = {
          x: (newStart.x + newEnd.x) / 2,
          y: (newStart.y + newEnd.y) / 2
        };
        
        wall.length = Math.sqrt(
          Math.pow(newEnd.x - newStart.x, 2) + Math.pow(newEnd.y - newStart.y, 2)
        );

        const angleDeg = (-Math.atan2(newEnd.y - newStart.y, newEnd.x - newStart.x) * 180) / Math.PI;
        
        const wallTransform = new THREE.Matrix4();
        wallTransform.makeRotationY((angleDeg * Math.PI) / 180);
        wallTransform.setPosition(wall.center.x, 0, -wall.center.y);
        
        wall.transform = wallTransform;
      });

      const transformData = this.captureTransformData(konvaGroup, room);
      if (!transformData) return;

      const { scaleX, scaleY, rotation, rotationDelta, groupPos, roomShape } = transformData;

      const newWorldPoints = this.calculateTransformedPolygon(
        roomShape,
        scaleX,
        scaleY,
        rotation,
        groupPos
      );

      const bbox = this.getPolygonBbox(newWorldPoints);
      const newCenter = {
        x: bbox.x + bbox.width / 2,
        y: bbox.y + bbox.height / 2,
      };

      const currentTransformData = MathUtils.extractTransformData(room.transform.toArray());
      const newTotalRotation = currentTransformData.rotation + rotationDelta;
      
      const rad = (newTotalRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const newLocalPolygon: Point2D[] = newWorldPoints.map((p) => {
        const dx = p.x - newCenter.x;
        const dy = p.y - newCenter.y;
        return {
          x: dx * cos + dy * sin,
          y: -dx * sin + dy * cos,
        };
      });

      const oldTransform = room.transform;
      const newTransform = this.updateRoomTransform(room, newCenter, rotationDelta);

      room.setPolygon(newLocalPolygon, true, oldTransform, newTransform);

      this.resetKonvaTransforms(konvaGroup, room);
      konvaGroup.destroyChildren();
      
      room.group = konvaGroup;
      const drawWalls = true;
      room.render(this.scale, drawWalls);
      this.setupRoomEventHandlers(konvaGroup, room);

      if (this.selectedRoomId === room.identifier) {
        this.updateTransformer(room);
      }

      this.konvaLayer?.batchDraw();

      // Emit event
      const serializedPolygon = room.polygon.map(p => ({ x: p.x, y: p.y }));
      this.eventBus?.emit('room-resized', {
        roomId: room.identifier,
        newPolygon: serializedPolygon,
        newCenter: { x: newCenter.x, y: newCenter.y },
        newTransform: room.transform ? room.transform.toArray() : [],
        data: convertEntityToJson(room)
      });
    } finally {
      this.roomsBeingUpdated.delete(room.identifier);
    }
  }
  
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
    
    const roomShape = konvaGroup.findOne(`#${room.identifier}_${ROOM_NAME}`) as Konva.Line;
    console.log("konvaGroup when resize:", konvaGroup)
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

  private calculateTransformedPolygon(
    roomShape: Konva.Line,
    scaleX: number,
    scaleY: number,
    rotation: number,
    groupPos: { x: number; y: number }
  ): Point2D[] {
    const shapePoints = roomShape.points();
    const newWorldPoints: Point2D[] = [];
    
    const rotationRad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    for (let i = 0; i < shapePoints.length; i += 2) {
      const localX = shapePoints[i];
      const localY = shapePoints[i + 1];
      
      const scaledX = localX * scaleX;
      const scaledY = localY * scaleY;
      
      const rotatedX = scaledX * cos - scaledY * sin;
      const rotatedY = scaledX * sin + scaledY * cos;
      
      newWorldPoints.push({
        x: groupPos.x + rotatedX,
        y: groupPos.y + rotatedY,
      });
    }

    return newWorldPoints;
  }

  private updateRoomTransform(
    room: RoomEntity,
    newCenter: { x: number; y: number },
    rotationDelta: number
  ): THREE.Matrix4 {
    let currentTransform = room.transform;

    if (Math.abs(rotationDelta) > 0.01) {
      const transformArray = currentTransform.toArray();
      const rotatedTransformArray = MathUtils.rotateMatrix(transformArray, rotationDelta);
      currentTransform = new THREE.Matrix4().fromArray(rotatedTransformArray);
    }

    const newTransform = new THREE.Matrix4().copy(currentTransform);
    newTransform.setPosition(newCenter.x, 0, newCenter.y);
    room.transform = newTransform;

    if (room.attributes?.referenceOriginTransform) {
      const refTransform = new THREE.Matrix4();
      refTransform.setPosition(newCenter.x, 0, newCenter.y);
      room.attributes.referenceOriginTransform = refTransform.toArray();
    }
    return newTransform
  }

  private resetKonvaTransforms(konvaGroup: Konva.Group, room: RoomEntity): void {
    konvaGroup.off('transformend');

    konvaGroup.id(room.identifier);
    konvaGroup.name(`${room.identifier}_room_group`);
    konvaGroup.scaleX(1);
    konvaGroup.scaleY(1);
    konvaGroup.rotation(0);
    konvaGroup.position({ x: 0, y: 0 });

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

  // ============================================================================
  // Floor Plan Integration
  // ============================================================================

  /**
   * Set FloorPlan reference
   */
  public setFloorPlan(floorPlan: FloorPlan | null): void {
    this.floorPlan = floorPlan;
  }

  // ============================================================================
  // Room Cluster Mode
  // ============================================================================

  /**
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    this.roomClusterMode = enabled;
    if (enabled) {
      this.destroyTransformer();
      this.selectedRoomId = null;
      this._updateRoomsTransformEnabled(false);
    } else {
      this.clearRoomClusterSelection();
      this._updateRoomsTransformEnabled(true);
    }
    
    this._reRenderAllRooms();
  }

  public isRoomClusterModeEnabled(): boolean {
    return this.roomClusterMode;
  }

  private _reRenderAllRooms(): void {
    const drawWalls = true;
    
    this.entities.items.forEach((room) => {
      if (room.group) {
        const position = room.group.position();
        const rotation = room.group.rotation();
        const scaleX = room.group.scaleX();
        const scaleY = room.group.scaleY();
        
        room.render(this.scale, drawWalls);
        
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

  private _updateRoomsTransformEnabled(enabled: boolean): void {
    this.entities.items.forEach((room: RoomEntity) => {
      if (room.group) {
        if (enabled) {
          (room.group as any)._preventTransform = false;
          room.group.off('transformstart.clusterMode');
          room.group.off('transform.clusterMode');
          room.group.off('transformend.clusterMode');
          room.group.draggable(true);
          
          const isMergedRoom = room.attributes?.isMergedRoom === true;
        } else {
          (room.group as any)._preventTransform = true;
          room.group.draggable(false);
          
          if ((room.group as any)._initialRotation === undefined) {
            (room.group as any)._initialRotation = room.group.rotation() || 0;
          }
          if ((room.group as any)._initialScaleX === undefined) {
            (room.group as any)._initialScaleX = room.group.scaleX() || 1;
          }
          if ((room.group as any)._initialScaleY === undefined) {
            (room.group as any)._initialScaleY = room.group.scaleY() || 1;
          }
          
          room.group.on('transformstart.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            (group as any)._beforeTransformRotation = group.rotation();
            (group as any)._beforeTransformScaleX = group.scaleX();
            (group as any)._beforeTransformScaleY = group.scaleY();
          });
          
          room.group.on('transform.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            if ((group as any)._preventTransform) {
              group.rotation((group as any)._beforeTransformRotation || (group as any)._initialRotation || 0);
              group.scaleX((group as any)._beforeTransformScaleX || (group as any)._initialScaleX || 1);
              group.scaleY((group as any)._beforeTransformScaleY || (group as any)._initialScaleY || 1);
            }
          });
          
          room.group.on('transformend.clusterMode', (e: Konva.KonvaEventObject<Event>) => {
            e.cancelBubble = true;
            const group = e.target as Konva.Group;
            if ((group as any)._preventTransform) {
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

  public clearRoomClusterSelection(): void {
    this.selectedRoomCluster.clear();
    
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    
    this.firstSelectedRoomId = null;
    this.cachedPolygonCorners = null;
    
    this._destroyPreviewShape();
    
    const layer = this.konvaGroup?.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }


  private _handleRoomClusterClick(room: RoomEntity): void {
    const existingSelected = this.selectedRooms.get(room.identifier);
    if (existingSelected) {
      this._deselectRoomFromCluster(room);
      return;
    }
    
    const hasCachedPolygon = this.cachedPolygonCorners && this.cachedPolygonCorners.length > 0;
    
    if (!hasCachedPolygon) {
      const roomPolygon = room.getPolygonPoints();
      if (!roomPolygon || roomPolygon.length === 0) {
        console.warn('[RoomCluster] Cannot get polygon points from room group, cannot cache', {
          roomId: room.identifier,
          hasGroup: !!room.group
        });
        return;
      }
      
      this.cachedPolygonCorners = [...roomPolygon];
      this._selectRoomForCluster(room);
      this.firstSelectedRoomId = room.identifier;
      this._updatePreviewShape();
    } else {
      const newRoomPolygon = room.getPolygonPoints();
      if (!newRoomPolygon || newRoomPolygon.length === 0) {
        console.warn('[RoomCluster] Cannot get polygon points from new room group, cannot check adjacency');
        return;
      }
      
      const isAdjacent = MathUtils.arePolygonsAdjacent(
        this.cachedPolygonCorners!,
        newRoomPolygon,
        this.ADJACENCY_THRESHOLD
      );
      
      if (isAdjacent) {
        this._mergeRoomIntoCache(newRoomPolygon);
        this._selectRoomForCluster(room);
      }
    }
  }

  private _selectRoomForCluster(room: RoomEntity): void {
    if (this.selectedRooms.has(room.identifier)) {
      return;
    }
    
    this.selectedRooms.set(room.identifier, room);
    
    const roomGroup = this.konvaGroup?.findOne(`#${room.identifier}`) as Konva.Group | undefined;
    if (roomGroup) {
      this.selectedRoomGroups.set(room.identifier, roomGroup);
    }
  }

  private _deselectRoomFromCluster(room: RoomEntity): void {
    this.selectedRooms.delete(room.identifier);
    this.selectedRoomGroups.delete(room.identifier);
    
    if (this.firstSelectedRoomId === room.identifier) {
      this.firstSelectedRoomId = null;
      this.cachedPolygonCorners = null;
      this._destroyPreviewShape();
    }
  }

  private _mergeRoomIntoCache(newRoomPolygon: Point2D[]): void {
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length === 0) {
      console.warn('[RoomCluster] No cached polygon corners, cannot merge');
      return;
    }
    console.log('cachedPolygonCorners before merge', this.cachedPolygonCorners);
    console.log('newRoomPolygon before merge', newRoomPolygon);
    const mergedPolygon = MathUtils.mergePolygons(
      this.cachedPolygonCorners,
      newRoomPolygon,
      this.ADJACENCY_THRESHOLD
    );       
    if (mergedPolygon.length < 3) {
      console.warn('[RoomCluster] Merged polygon has less than 3 points, cannot create valid polygon');
      return;
    }
    
    this.cachedPolygonCorners = [...mergedPolygon];
    console.log('cachedPolygonCorners after merge', this.cachedPolygonCorners);
    console.log('newRoomPolygon after merge', newRoomPolygon); 
    this._updatePreviewShape();
  }

  private _updatePreviewShape(): void {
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
    
    const flatPoints = this.cachedPolygonCorners.flatMap((p) => [p.x, p.y]);
    
    this.previewShape = new Konva.Line({
      points: flatPoints,
      fill: this.CLUSTER_MODE_BACKGROUND_COLOR,
      stroke: undefined,
      strokeWidth: 0,
      closed: true,
      listening: false,
      opacity: 0.6,
      visible: true,
      name: 'room_cluster_preview_shape',
    });
    
    if (this.konvaGroup) {
      this.konvaGroup.add(this.previewShape);
      this.previewShape.moveToTop();
      this.konvaLayer.batchDraw();
    } else {
      this.konvaLayer.add(this.previewShape);
      this.previewShape.moveToTop();
      this.konvaLayer.batchDraw();
    }
  }

  private _destroyPreviewShape(): void {
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
      this.konvaLayer?.batchDraw();
    }
  }

  public createMergedRoom(): RoomEntity | null {
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length < 3) {
      console.warn('[RoomCluster] Cannot create merged room: cachedPolygonCorners is invalid');
      return null;
    }

    if (this.selectedRooms.size === 0 || !this.firstSelectedRoomId) {
      console.warn('[RoomCluster] Cannot create merged room: no rooms selected');
      return null;
    }

    const firstRoom = this.selectedRooms.get(this.firstSelectedRoomId);
    if (!firstRoom) {
      console.warn('[RoomCluster] Cannot create merged room: first selected room not found');
      return null;
    }

    const REDUCED_OPACITY = 0.3;
    this.selectedRooms.forEach((room, roomId) => {
      const roomGroup = this.selectedRoomGroups.get(roomId);
      
      if (room.isScanData) {
        if (roomGroup) {
          roomGroup.opacity(REDUCED_OPACITY);
          roomGroup.listening(false);
        }
      } else {
        if (roomGroup && roomGroup.getParent()) {
          try {
            roomGroup.remove();
            roomGroup.destroy();
          } catch (error) {
            console.error('[RoomCluster] Error destroying Konva group:', error);
          }
        }
        
        if (this.konvaGroup) {
          const allChildren = this.konvaGroup.getChildren();
          for (let i = allChildren.length - 1; i >= 0; i--) {
            const child = allChildren[i];
            if (child instanceof Konva.Group) {
              const childId = child.id();
              const childName = child.name();
              
              if (childId === roomId || 
                  childName === `${roomId}_room_group` ||
                  (childName && childName.includes(roomId))) {
                try {
                  child.remove();
                  child.destroy();
                } catch (error) {
                  console.error('[RoomCluster] Error destroying Konva group:', error);
                }
              }
            }
          }
        }
        
        this.entities.remove(room);
        
        if (this.floorPlan) {
          this.floorPlan.removeEntity(room);
        }
        
        room.group = null;
      }
    });

    // Tạo mergedRoom mới từ firstRoom (copy constructor)
    const mergedRoom = new RoomEntity(firstRoom);

    mergedRoom.setPolygon(this.cachedPolygonCorners, false, mergedRoom.transform, mergedRoom.transform);
    this.entities.add(mergedRoom);
    
    if (this.floorPlan) {
      this.floorPlan.entities.add(mergedRoom);
    }
    
    this.render(mergedRoom);

    const mergedRoomGroup = mergedRoom.group;
    if (mergedRoomGroup && this.konvaGroup) {
      mergedRoomGroup.moveToTop();
      mergedRoomGroup.draggable(true);
      mergedRoomGroup.off('transformstart.clusterMode');
      mergedRoomGroup.off('transform.clusterMode');
      mergedRoomGroup.off('transformend.clusterMode');
      (mergedRoomGroup as any)._preventTransform = false;
    }

    this.konvaLayer?.batchDraw();

    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;
    
    this._destroyPreviewShape();

    return mergedRoom;
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

}