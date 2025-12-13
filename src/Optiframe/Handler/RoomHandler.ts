import { EntityHandler } from './EntityHandler';
import { RoomEntity, WallEntity } from '../Entity';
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
    super.render(entity);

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

    const walls = room.entities.getTypes<WallEntity>(WallEntity);
    if (walls) {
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
    
    // Kiểm tra xem có đang ở selection mode không (để disable rotation)
    const isSelectionModeEnabled = (this.eventBus as any)?._selectionModeEnabled || false;
    
    (room.group as any)._initialRotation = room.group.rotation() || 0;
    
    this.transformer = new Konva.Transformer({
      nodes: [room.group],
      keepRatio: false,
      borderDash: [3, 3],
      borderStroke: '#00D9FF',
      borderStrokeWidth: 2,
      rotateEnabled: !isSelectionModeEnabled, // Disable rotation khi ở selection mode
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

      const walls = room.entities.getTypes<WallEntity>(WallEntity) || [];
      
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

  /**
   * Set selected rooms từ danh sách identifiers (dùng cho merge từ selection mode)
   */
  public setSelectedRoomsFromIdentifiers(roomIdentifiers: string[]): void {
    // Clear selection hiện tại
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.cachedPolygonCorners = null;

    // Set selected rooms từ identifiers
    roomIdentifiers.forEach((identifier) => {
      const room = this.entities.getByIdentifier(identifier);
      if (room) {
        this.selectedRooms.set(identifier, room);
        if (room.group) {
          this.selectedRoomGroups.set(identifier, room.group);
        }
        if (!this.firstSelectedRoomId) {
          this.firstSelectedRoomId = identifier;
        }
      }
    });

    // Tính cachedPolygonCorners từ selected rooms
    // Sử dụng logic merge polygons giống như trong cluster mode
    if (this.selectedRooms.size > 0) {
      const allPolygons: Point2D[][] = [];
      
      // Lấy polygon từ tất cả selected rooms
      this.selectedRooms.forEach((room) => {
        if (room.polygon && room.polygon.length > 0) {
          const worldPolygon = MathUtils.applyTransform(room.polygon, room.transform);
          allPolygons.push(worldPolygon);
        }
      });

      if (allPolygons.length > 0) {
        // Merge tất cả polygons thành một polygon lớn
        // Sử dụng logic merge từ cluster mode
        if (allPolygons.length === 1) {
          // Nếu chỉ có 1 phòng, dùng polygon của nó
          this.cachedPolygonCorners = allPolygons[0];
        } else {
          // Merge từng cặp polygons
          let mergedPolygon = allPolygons[0];
          for (let i = 1; i < allPolygons.length; i++) {
            mergedPolygon = MathUtils.mergePolygons(mergedPolygon, allPolygons[i], this.ADJACENCY_THRESHOLD);
          }
          this.cachedPolygonCorners = mergedPolygon;
        }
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

    // Kiểm tra số lượng phòng: chỉ cho phép merge đúng 2 phòng
    if (this.selectedRooms.size < 2) {
      console.warn('[RoomCluster] Cannot create merged room: need at least 2 rooms');
      this.eventBus?.emit('room-merge-failed', {
        reason: 'not_enough_rooms',
        message: 'Cần chọn ít nhất 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }
    
    if (this.selectedRooms.size > 2) {
      console.warn('[RoomCluster] Cannot create merged room: only 2 rooms allowed for merge');
      this.eventBus?.emit('room-merge-failed', {
        reason: 'too_many_rooms',
        message: 'Chỉ được chọn 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }

    const firstRoom = this.selectedRooms.get(this.firstSelectedRoomId);
    if (!firstRoom) {
      console.warn('[RoomCluster] Cannot create merged room: first selected room not found');
      return null;
    }

    // Kiểm tra các phòng có liên kết với nhau không (adjacent)
    const roomArray = Array.from(this.selectedRooms.values());
    const roomPolygons: Point2D[][] = [];
    
    // Lấy polygon của tất cả các phòng đã chọn
    for (const room of roomArray) {
      const polygon = room.getPolygonPoints();
      if (polygon && polygon.length >= 3) {
        roomPolygons.push(polygon);
      }
    }

    // Kiểm tra từng cặp phòng xem có adjacent không
    // Nếu có ít nhất 1 cặp không adjacent thì không thể merge
    let allAdjacent = true;
    if (roomPolygons.length >= 2) {
      // Tạo graph để kiểm tra: tất cả phòng phải liên kết với nhau (connected graph)
      // Nếu có phòng nào không liên kết với bất kỳ phòng nào khác thì không thể merge
      const adjacencyMatrix: boolean[][] = [];
      
      for (let i = 0; i < roomPolygons.length; i++) {
        adjacencyMatrix[i] = [];
        for (let j = 0; j < roomPolygons.length; j++) {
          if (i === j) {
            adjacencyMatrix[i][j] = true; // Phòng tự liên kết với chính nó
          } else {
            const isAdjacent = MathUtils.arePolygonsAdjacent(
              roomPolygons[i],
              roomPolygons[j],
              this.ADJACENCY_THRESHOLD
            );
            adjacencyMatrix[i][j] = isAdjacent;
          }
        }
      }

      // Kiểm tra xem tất cả phòng có tạo thành một connected graph không
      // Sử dụng BFS để kiểm tra connectivity
      const visited: boolean[] = new Array(roomPolygons.length).fill(false);
      const queue: number[] = [0]; // Bắt đầu từ phòng đầu tiên
      visited[0] = true;

      while (queue.length > 0) {
        const current = queue.shift()!;
        for (let i = 0; i < roomPolygons.length; i++) {
          if (!visited[i] && adjacencyMatrix[current][i]) {
            visited[i] = true;
            queue.push(i);
          }
        }
      }

      // Nếu có phòng nào không được visit thì không phải connected graph
      allAdjacent = visited.every(v => v === true);
    }

    if (!allAdjacent) {
      console.warn('[RoomCluster] Cannot merge: rooms are not adjacent/connected');
      this.eventBus?.emit('room-merge-failed', {
        reason: 'rooms_not_adjacent',
        message: 'Các phòng không thể được nối lại. Vui lòng kiểm tra phòng bạn đã chọn.',
        timestamp: Date.now(),
      });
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
    
    // Luôn lưu thông tin các phòng đã merge vào attributes (cho cả JSON và non-JSON rooms)
    if (!mergedRoom.attributes) {
      mergedRoom.attributes = {};
    }
    
    // Lấy dữ liệu từ phòng được chọn đầu tiên (firstRoom) để áp dụng vào mergedRoom
    // Đảm bảo mergedRoom có đầy đủ thông tin từ room_menu.json của phòng đầu tiên
    if (firstRoom.attributes) {
      // Copy các thuộc tính từ room_menu.json từ phòng đầu tiên
      mergedRoom.attributes.id = firstRoom.attributes.id || firstRoom.id;
      mergedRoom.attributes.key = firstRoom.attributes.key;
      mergedRoom.attributes.name_en = firstRoom.attributes.name_en || firstRoom.name;
      mergedRoom.attributes.name_ja = firstRoom.attributes.name_ja || firstRoom.name;
      mergedRoom.attributes.background_color = firstRoom.attributes.background_color || firstRoom.backgroundColor;
      mergedRoom.attributes.wall_color = firstRoom.attributes.wall_color || firstRoom.wallColor;
      mergedRoom.attributes.file_url = firstRoom.attributes.file_url || firstRoom.imagePath;
      
      // Copy các thuộc tính khác nếu có
      if (firstRoom.attributes.category) {
        mergedRoom.attributes.category = firstRoom.attributes.category;
      }
    }
    
    // Đảm bảo các properties của RoomEntity cũng được cập nhật từ firstRoom
    // Ưu tiên lấy từ attributes (room_menu.json), nếu không có thì lấy từ property
    mergedRoom.id = firstRoom.id;
    mergedRoom.name = firstRoom.attributes?.name_ja || firstRoom.attributes?.name_en || firstRoom.name;
    
    // Lấy màu background từ firstRoom - ưu tiên từ attributes (room_menu.json)
    // Nếu firstRoom đang có màu selection (cyan #b3e5fc), cần lấy màu gốc từ attributes hoặc từ original colors
    let firstRoomBgColor = firstRoom.attributes?.background_color || firstRoom.backgroundColor;
    
    // Nếu màu hiện tại là màu selection, không dùng nó
    if (firstRoomBgColor === '#b3e5fc') {
      // Lấy màu từ attributes nếu có, nếu không thì dùng màu mặc định
      firstRoomBgColor = firstRoom.attributes?.background_color || '#E8E8E8';
    }
    
    mergedRoom.backgroundColor = firstRoomBgColor || '#E8E8E8'; // Fallback màu mặc định
    mergedRoom.attributes.background_color = mergedRoom.backgroundColor; // Đảm bảo sync với attributes
    
    console.log('[RoomHandler] Setting merged room background color:', {
      fromFirstRoomAttributes: firstRoom.attributes?.background_color,
      fromFirstRoomProperty: firstRoom.backgroundColor,
      finalColor: mergedRoom.backgroundColor,
    });
    
    // Lấy màu wall từ firstRoom
    const firstRoomWallColor = firstRoom.attributes?.wall_color || firstRoom.wallColor;
    mergedRoom.wallColor = firstRoomWallColor || '#B4B4B4'; // Fallback màu mặc định
    mergedRoom.attributes.wall_color = mergedRoom.wallColor; // Đảm bảo sync với attributes
    
    mergedRoom.imagePath = firstRoom.attributes?.file_url || firstRoom.imagePath;
    
    // Lưu danh sách các phòng đã merge
    const mergedRoomIds = Array.from(this.selectedRooms.keys());
    mergedRoom.attributes.sourceRoomIds = mergedRoomIds;
    mergedRoom.attributes.isMergedFrom = mergedRoomIds;
    mergedRoom.attributes.mergedFromRooms = mergedRoomIds; // Thêm trường mới để dễ truy cập
    
    // Log thông tin merge
    console.log('[RoomHandler] Merging selected rooms:', mergedRoomIds);
    console.log('[RoomHandler] First room data (from room_menu.json):', {
      id: firstRoom.attributes?.id || firstRoom.id,
      key: firstRoom.attributes?.key,
      name_en: firstRoom.attributes?.name_en,
      name_ja: firstRoom.attributes?.name_ja,
      background_color: firstRoom.attributes?.background_color || firstRoom.backgroundColor,
      wall_color: firstRoom.attributes?.wall_color || firstRoom.wallColor,
      file_url: firstRoom.attributes?.file_url || firstRoom.imagePath,
    });
    console.log('[RoomHandler] Merged room attributes:', {
      id: mergedRoom.attributes.id,
      key: mergedRoom.attributes.key,
      name_en: mergedRoom.attributes.name_en,
      name_ja: mergedRoom.attributes.name_ja,
      background_color: mergedRoom.attributes.background_color,
      wall_color: mergedRoom.attributes.wall_color,
      file_url: mergedRoom.attributes.file_url,
      sourceRoomIds: mergedRoom.attributes.sourceRoomIds,
      isMergedFrom: mergedRoom.attributes.isMergedFrom,
      mergedFromRooms: mergedRoom.attributes.mergedFromRooms,
    });
    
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

    // ============================================================================
    // Case2: Output item cho merge JSON rooms
    // ============================================================================
    const allJsonRooms = Array.from(this.selectedRooms.values())
      .filter(room => room.isScanData);

    if (allJsonRooms.length === this.selectedRooms.size && allJsonRooms.length > 0) {
      // Case2: Merge JSON rooms -> Output item
      mergedRoom.isScanData = false;
      mergedRoom.attributes.mergeCase = 'case2';

      // Convert sang NewFormatItem
      const mergedRoomItem = convertEntityToJson(mergedRoom);
      const oldRoomItems = allJsonRooms
        .map(room => convertEntityToJson(room))
        .filter((item): item is NewFormatItem => item !== undefined);

      if (mergedRoomItem && oldRoomItems.length > 0) {
        const outputItem = {
          case: 'case2' as const,
          mergedRoom: mergedRoomItem,
          oldRooms: oldRoomItems,
          relationship: {
            type: 'merged' as const,
            sourceIds: Array.from(this.selectedRooms.keys()),
            mergedId: mergedRoom.identifier,
          },
        };

        // Emit event
        this.eventBus?.emit('room-merged-output', {
          case: 'case2',
          mergedRoomId: mergedRoom.identifier,
          sourceRoomIds: Array.from(this.selectedRooms.keys()),
          outputItem,
          timestamp: Date.now(),
        });

        console.log('[RoomHandler] Case2 - Merged JSON rooms with output:', {
          mergedRoomId: mergedRoom.identifier,
          sourceRoomIds: Array.from(this.selectedRooms.keys()),
          outputItem,
        });
      }
    }

    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;
    
    this._destroyPreviewShape();

    return mergedRoom;
  }

  // ============================================================================
  // Room Merge/Duplicate Output (Case1 & Case2)
  // ============================================================================

  /**
   * Case1: Duplicate 1 phòng JSON (isScanData=true) -> Output item data cũ + mới
   * @param roomId - ID của phòng JSON cần duplicate
   * @returns Object chứa oldRoom, newRoom và outputItem
   */
  public duplicateJsonRoom(roomId: string): {
    oldRoom: RoomEntity;
    newRoom: RoomEntity;
    outputItem: {
      case: 'case1';
      oldRoom: NewFormatItem;
      newRoom: NewFormatItem;
      relationship: {
        type: 'duplicated';
        parentId: string;
        childId: string;
      };
    };
  } | null {
    const room = this.entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomHandler] Cannot duplicate: room not found', roomId);
      return null;
    }

    // Kiểm tra phòng phải là JSON room (isScanData = true)
    if (!room.isScanData) {
      console.warn('[RoomHandler] Cannot duplicate: room is not JSON room (isScanData=false)', roomId);
      return null;
    }

    // Duplicate room
    const duplicatedRoom = this._duplicateRoomEntity(room);
    if (!duplicatedRoom) {
      return null;
    }

    // Set isScanData = false cho phòng mới (phòng duplicate)
    duplicatedRoom.isScanData = false;

    if (!duplicatedRoom.attributes) {
      duplicatedRoom.attributes = {};
    }
    duplicatedRoom.attributes.parentRoomId = room.identifier;
    duplicatedRoom.attributes.isDuplicatedFrom = room.identifier;
    duplicatedRoom.attributes.sourceRoomId = room.identifier;
    duplicatedRoom.attributes.duplicatedFromId = room.identifier;
    duplicatedRoom.attributes.originalRoomIdentifier = room.identifier;
    duplicatedRoom.attributes.duplicateCase = 'case1';
    
    // Đảm bảo walls được tạo từ polygon trước khi render
    duplicatedRoom.addExternalWalls();
    
    // Render phòng duplicate với drawWalls = true để vẽ tường
    // Gọi trực tiếp room.render() trước để tạo group và vẽ walls
    duplicatedRoom.render(this.scale, true);
    
    // Sau đó gọi render từ handler để add vào Konva group và setup event handlers
    this.render(duplicatedRoom);
    
    // Đảm bảo render lại với drawWalls = true sau khi group đã được setup
    if (duplicatedRoom.group) {
      // Destroy children cũ và render lại để đảm bảo walls được vẽ
      duplicatedRoom.group.destroyChildren();
      
      // Giữ nguyên màu từ phòng gốc
      if (duplicatedRoom.attributes?.background_color) {
        duplicatedRoom.backgroundColor = duplicatedRoom.attributes.background_color;
      } else if (room.backgroundColor) {
        duplicatedRoom.backgroundColor = room.backgroundColor;
        if (duplicatedRoom.attributes) {
          duplicatedRoom.attributes.background_color = room.backgroundColor;
        }
      }
      
      duplicatedRoom.render(this.scale, true);
      this.setupRoomEventHandlers(duplicatedRoom.group, duplicatedRoom);
      this.konvaLayer?.batchDraw();
    }

    // Convert sang NewFormatItem để output
    const oldRoomItem = convertEntityToJson(room);
    const newRoomItem = convertEntityToJson(duplicatedRoom);

    if (!oldRoomItem || !newRoomItem) {
      console.warn('[RoomHandler] Cannot convert rooms to output format');
      return null;
    }

    // Tạo output item
    const outputItem = {
      case: 'case1' as const,
      oldRoom: oldRoomItem,
      newRoom: newRoomItem,
      relationship: {
        type: 'duplicated' as const,
        parentId: room.identifier,
        childId: duplicatedRoom.identifier,
      },
    };

    // Emit event với output item
    this.eventBus?.emit('room-duplicated-output', {
      case: 'case1',
      oldRoomId: room.identifier,
      newRoomId: duplicatedRoom.identifier,
      outputItem,
      timestamp: Date.now(),
    });

        console.log('[RoomHandler] Case1 - Duplicated JSON room:', {
          oldRoom: {
            roomId: room.identifier,
            roomName: room.name,
            center: room.center,
            backgroundColor: room.backgroundColor,
            displayPolygonPoints: room.polygon?.length || 0,
            floors: room.story ? parseInt(room.story) : 1,
            isScanData: room.isScanData,
          },
          newRoom: {
            roomId: duplicatedRoom.identifier,
            roomName: duplicatedRoom.name,
            center: duplicatedRoom.center,
            backgroundColor: duplicatedRoom.backgroundColor,
            displayPolygonPoints: duplicatedRoom.polygon?.length || 0,
            floors: duplicatedRoom.story ? parseInt(duplicatedRoom.story) : 1,
            isScanData: duplicatedRoom.isScanData,
          },
          outputItem,
        });

    return {
      oldRoom: room,
      newRoom: duplicatedRoom,
      outputItem,
    };
  }

  /**
   * Duplicate bất kỳ phòng nào (không chỉ JSON rooms)
   * Method này có thể duplicate cả JSON rooms và non-JSON rooms
   * @param roomId - ID của phòng cần duplicate
   * @returns RoomEntity mới đã được duplicate hoặc null nếu thất bại
   */
  public duplicateRoom(roomId: string): RoomEntity | null {
    const room = this.entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomHandler] Cannot duplicate: room not found', roomId);
      return null;
    }

    // Duplicate room (không kiểm tra isScanData)
    const duplicatedRoom = this._duplicateRoomEntity(room);
    if (!duplicatedRoom) {
      return null;
    }

    // Giữ nguyên isScanData của phòng gốc cho phòng duplicate
    duplicatedRoom.isScanData = room.isScanData;
    
    // Lưu quan hệ: phòng mới thuộc về phòng cũ
    if (!duplicatedRoom.attributes) {
      duplicatedRoom.attributes = {};
    }
    duplicatedRoom.attributes.parentRoomId = room.identifier;
    duplicatedRoom.attributes.isDuplicatedFrom = room.identifier;
    duplicatedRoom.attributes.sourceRoomId = room.identifier;
    duplicatedRoom.attributes.duplicatedFromId = room.identifier;
    duplicatedRoom.attributes.originalRoomIdentifier = room.identifier;
    
    // Giữ nguyên màu backgroundColor từ phòng gốc (không set màu cyan)
    // Màu đã được copy trong _duplicateRoomEntity từ room gốc
    // Đảm bảo attributes.background_color được sync với backgroundColor từ phòng gốc
    if (duplicatedRoom.attributes.background_color) {
      // Nếu đã có background_color trong attributes (từ deep copy), dùng nó
      duplicatedRoom.backgroundColor = duplicatedRoom.attributes.background_color;
    } else if (room.backgroundColor) {
      // Nếu không có trong attributes, dùng từ phòng gốc
      duplicatedRoom.backgroundColor = room.backgroundColor;
      duplicatedRoom.attributes.background_color = room.backgroundColor;
    } else if (room.attributes?.background_color) {
      // Fallback: dùng từ attributes của phòng gốc
      duplicatedRoom.backgroundColor = room.attributes.background_color;
      duplicatedRoom.attributes.background_color = room.attributes.background_color;
    }
    
    // Đảm bảo walls được tạo từ polygon trước khi render
    // Walls đã được copy từ phòng gốc trong _duplicateRoomEntity
    
    // Render phòng duplicate với drawWalls = true để vẽ tường
    duplicatedRoom.render(this.scale, true);
    
    // Sau đó gọi render từ handler để add vào Konva group và setup event handlers
    this.render(duplicatedRoom);
    
    // Đảm bảo render lại với drawWalls = true sau khi group đã được setup
    if (duplicatedRoom.group) {
      // Destroy children cũ và render lại để đảm bảo walls được vẽ
      duplicatedRoom.group.destroyChildren();
      
      // Đảm bảo màu được set lại trước khi render để không bị override
      // Giữ nguyên màu từ phòng gốc
      if (duplicatedRoom.attributes?.background_color) {
        duplicatedRoom.backgroundColor = duplicatedRoom.attributes.background_color;
      } else if (room.backgroundColor) {
        duplicatedRoom.backgroundColor = room.backgroundColor;
        if (duplicatedRoom.attributes) {
          duplicatedRoom.attributes.background_color = room.backgroundColor;
        }
      }
      
      duplicatedRoom.render(this.scale, true);
      this.setupRoomEventHandlers(duplicatedRoom.group, duplicatedRoom);
      this.konvaLayer?.batchDraw();
    }

    // Log đã được xử lý trong handleDuplicate() của page.tsx, không cần log ở đây nữa
    // console.log('[RoomHandler] Room duplicated successfully:', {
    //   oldRoomId: room.identifier,
    //   newRoomId: duplicatedRoom.identifier,
    //   isScanData: duplicatedRoom.isScanData,
    // });

    return duplicatedRoom;
  }

  /**
   * Case2: Merge nhiều phòng JSON (isScanData=true) -> Output item merged + các phòng cũ
   * Wrapper method để gọi createMergedRoom() và trả về output item
   * @returns Object chứa mergedRoom, oldRooms và outputItem
   */
  public mergeJsonRoomsWithOutput(): {
    mergedRoom: RoomEntity;
    oldRooms: RoomEntity[];
    outputItem: {
      case: 'case2';
      mergedRoom: NewFormatItem;
      oldRooms: NewFormatItem[];
      relationship: {
        type: 'merged';
        sourceIds: string[];
        mergedId: string;
      };
    };
  } | null {
    // Kiểm tra có phòng nào được chọn không
    if (this.selectedRooms.size === 0 || !this.firstSelectedRoomId) {
      console.warn('[RoomHandler] Cannot merge: no rooms selected');
      return null;
    }

    // Kiểm tra tất cả phòng đều là JSON (isScanData=true)
    const allJsonRooms = Array.from(this.selectedRooms.values())
      .filter(room => room.isScanData);
    
    if (allJsonRooms.length === 0) {
      console.warn('[RoomHandler] Cannot merge: no JSON rooms selected');
      return null;
    }

    if (allJsonRooms.length !== this.selectedRooms.size) {
      console.warn('[RoomHandler] Cannot merge: not all selected rooms are JSON rooms', {
        totalSelected: this.selectedRooms.size,
        jsonRooms: allJsonRooms.length,
      });
      return null;
    }

    // Tạo merged room (sử dụng logic hiện có)
    const mergedRoom = this.createMergedRoom();
    if (!mergedRoom) {
      console.warn('[RoomHandler] Cannot merge: createMergedRoom failed');
      return null;
    }

    // Lấy output item từ attributes (đã được set trong createMergedRoom)
    // Hoặc tạo lại nếu cần
    const mergedRoomItem = convertEntityToJson(mergedRoom);
    const oldRoomItems = allJsonRooms
      .map(room => convertEntityToJson(room))
      .filter((item): item is NewFormatItem => item !== undefined);

    if (!mergedRoomItem || oldRoomItems.length === 0) {
      console.warn('[RoomHandler] Cannot convert rooms to output format');
      return null;
    }

    // Tạo output item
    const outputItem = {
      case: 'case2' as const,
      mergedRoom: mergedRoomItem,
      oldRooms: oldRoomItems,
      relationship: {
        type: 'merged' as const,
        sourceIds: mergedRoom.attributes?.sourceRoomIds || Array.from(this.selectedRooms.keys()),
        mergedId: mergedRoom.identifier,
      },
    };

    return {
      mergedRoom,
      oldRooms: allJsonRooms,
      outputItem,
    };
  }

  /**
   * Helper method: Duplicate RoomEntity (tương tự FloorPlan.duplicateRoomEntity)
   * @param roomEntity - RoomEntity cần duplicate
   * @returns RoomEntity mới đã được duplicate
   */
  private _duplicateRoomEntity(roomEntity: RoomEntity): RoomEntity | null {
    try {
      const duplicatedRoomEntity = new RoomEntity();

      // Tạo RoomItem từ attributes gốc để setEntityByItem
      // Copy đầy đủ tất cả các thuộc tính từ roomEntity.attributes
      const roomItem: RoomItem = {
        id: roomEntity.attributes?.id || roomEntity.id,
        key: roomEntity.attributes?.key || roomEntity.attributes?.key || '',
        category: Category.ROOM,
        name_en: roomEntity.attributes?.name_en || roomEntity.name,
        name_ja: roomEntity.attributes?.name_ja || roomEntity.name,
        background_color:
          roomEntity.attributes?.background_color || roomEntity.backgroundColor || '#E8E8E8',
        wall_color: roomEntity.attributes?.wall_color || roomEntity.wallColor || '#B4B4B4',
        file_url: roomEntity.attributes?.file_url || roomEntity.imagePath || '',
      };

      // Set entity by item - điều này sẽ tạo identifier mới
      duplicatedRoomEntity.setEntityByItem(roomItem);

      // Copy tất cả thông tin từ room gốc - đảm bảo copy đầy đủ tất cả attributes
      // Sử dụng deep copy để đảm bảo tất cả nested objects cũng được copy
      if (roomEntity.attributes) {
        // Deep copy tất cả attributes từ room gốc
        duplicatedRoomEntity.attributes = JSON.parse(JSON.stringify(roomEntity.attributes));
        // Override identifier với identifier mới
        duplicatedRoomEntity.attributes.identifier = duplicatedRoomEntity.identifier;
        // Đảm bảo các thuộc tính cơ bản được set đúng
        duplicatedRoomEntity.attributes.id = duplicatedRoomEntity.id;
        if (!duplicatedRoomEntity.attributes.key) {
          duplicatedRoomEntity.attributes.key = roomItem.key;
        }
        if (!duplicatedRoomEntity.attributes.name_en) {
          duplicatedRoomEntity.attributes.name_en = roomItem.name_en;
        }
        if (!duplicatedRoomEntity.attributes.name_ja) {
          duplicatedRoomEntity.attributes.name_ja = roomItem.name_ja;
        }
        // background_color sẽ được override trong duplicateRoom() hoặc duplicateJsonRoom()
        if (!duplicatedRoomEntity.attributes.wall_color) {
          duplicatedRoomEntity.attributes.wall_color = roomItem.wall_color;
        }
        if (!duplicatedRoomEntity.attributes.file_url) {
          duplicatedRoomEntity.attributes.file_url = roomItem.file_url;
        }
      } else {
        // Nếu không có attributes, tạo attributes mới với các giá trị cơ bản
        duplicatedRoomEntity.attributes = {
          identifier: duplicatedRoomEntity.identifier,
          id: duplicatedRoomEntity.id,
          key: roomItem.key,
          name_en: roomItem.name_en,
          name_ja: roomItem.name_ja,
          // KHÔNG set background_color ở đây - để method gọi tự quyết định
          wall_color: roomItem.wall_color,
          file_url: roomItem.file_url,
        };
      }

      // Copy polygon, transform, center
      // Giữ nguyên tất cả các điểm trong polygon (deep copy để đảm bảo không bị thay đổi)
      duplicatedRoomEntity.polygon = roomEntity.polygon.map(point => ({ ...point }));
      duplicatedRoomEntity.transform = new THREE.Matrix4().copy(roomEntity.transform);
      duplicatedRoomEntity.center = { ...roomEntity.center };
      
      // Lưu identifier của phòng gốc để biết phòng nào được duplicate từ phòng nào
      if (!duplicatedRoomEntity.attributes) {
        duplicatedRoomEntity.attributes = {};
      }
      duplicatedRoomEntity.attributes.sourceRoomId = roomEntity.identifier;
      duplicatedRoomEntity.attributes.duplicatedFromId = roomEntity.identifier;
      duplicatedRoomEntity.attributes.originalRoomIdentifier = roomEntity.identifier;

      // Copy các properties khác
      duplicatedRoomEntity.areaSquareMeters = roomEntity.areaSquareMeters;
      duplicatedRoomEntity.status = roomEntity.status;
      duplicatedRoomEntity.story = roomEntity.story;
      duplicatedRoomEntity.scale = roomEntity.scale;
      duplicatedRoomEntity.rotation = roomEntity.rotation;
      
      // Copy các thuộc tính từ attributes vào properties của entity
      duplicatedRoomEntity.wallColor = roomEntity.attributes?.wall_color || roomEntity.wallColor || '#B4B4B4';
      duplicatedRoomEntity.imagePath = roomEntity.attributes?.file_url || roomEntity.imagePath || '';
      
      // backgroundColor sẽ được set trong duplicateRoom() hoặc duplicateJsonRoom()
      
      // Đảm bảo attributes cũng được cập nhật với các giá trị đã set
      if (duplicatedRoomEntity.attributes) {
        // Giữ nguyên wall_color từ phòng gốc (không override)
        if (!duplicatedRoomEntity.attributes.wall_color) {
          duplicatedRoomEntity.attributes.wall_color = duplicatedRoomEntity.wallColor;
        }
        duplicatedRoomEntity.attributes.file_url = duplicatedRoomEntity.imagePath;
      }

      // Thêm vào entities trước
      this.entities.add(duplicatedRoomEntity);
      
      // Copy walls từ phòng gốc thay vì tạo mới để giữ nguyên màu sắc và độ dày
      const originalWalls = roomEntity.entities.getTypes<WallEntity>(WallEntity) || [];
      if (originalWalls.length > 0) {
        // Copy từng wall từ phòng gốc
        originalWalls.forEach((originalWall) => {
          if (originalWall.parentIdentifier === roomEntity.identifier) {
            // Tạo wall mới bằng cách copy từ wall gốc
            const duplicatedWall = new WallEntity();
            
            // Copy tất cả thuộc tính từ wall gốc
            duplicatedWall.wallType = originalWall.wallType;
            duplicatedWall.startPoint = { ...originalWall.startPoint };
            duplicatedWall.endPoint = { ...originalWall.endPoint };
            duplicatedWall.center = { ...originalWall.center };
            duplicatedWall.length = originalWall.length;
            duplicatedWall.thickness = originalWall.thickness; // Giữ nguyên độ dày
            duplicatedWall.color = originalWall.color; // Giữ nguyên màu
            duplicatedWall.scale = originalWall.scale;
            duplicatedWall.transform = new THREE.Matrix4().copy(originalWall.transform);
            duplicatedWall.rotation = originalWall.rotation;
            duplicatedWall.nodeRadius = originalWall.nodeRadius;
            duplicatedWall.height = originalWall.height;
            
            // Link với phòng duplicate
            duplicatedWall.parentIdentifier = duplicatedRoomEntity.identifier;
            duplicatedWall.parent = duplicatedRoomEntity;
            
            // Thêm vào entities của phòng duplicate
            duplicatedRoomEntity.entities.add(duplicatedWall);
          }
        });
      } else {
        // Nếu không có walls từ phòng gốc, tạo mới từ polygon
        duplicatedRoomEntity.addExternalWalls();
      }
      
      // Gọi render từ handler để tạo group và add vào Konva layer
      // Method này sẽ gọi room.render(scale) với drawWalls = true (default)
      this.render(duplicatedRoomEntity);
      
      // Đảm bảo render lại với drawWalls = true sau khi group đã được tạo
      // Điều này đảm bảo walls được vẽ vào group
      if (duplicatedRoomEntity.group) {
        // Render lại với drawWalls = true để vẽ walls
        duplicatedRoomEntity.render(this.scale, true);
        // Setup event handlers sau khi render
        this.setupRoomEventHandlers(duplicatedRoomEntity.group, duplicatedRoomEntity);
        // Force batch draw để đảm bảo walls được hiển thị
        this.konvaLayer?.batchDraw();
      } else {
        console.warn('[RoomHandler] Duplicated room group is null after render');
      }

      // Thêm vào FloorPlan nếu có
      if (this.floorPlan) {
        this.floorPlan.entities.add(duplicatedRoomEntity);
      }

      return duplicatedRoomEntity;
    } catch (error) {
      console.error('[RoomHandler] Error duplicating room:', error);
      return null;
    }
  }

  // ============================================================================
  // Oversize Detection (Case3)
  // ============================================================================

  /**
   * Case3: Detect oversize - phòng mới lớn hơn rõ rệt vùng các phòng cũ
   * @param newRoom - Phòng mới cần kiểm tra
   * @param oldRooms - Danh sách phòng cũ để so sánh
   * @returns true nếu phòng mới oversize, false nếu không
   */
  public detectOversize(newRoom: RoomEntity, oldRooms: RoomEntity[]): boolean {
    if (oldRooms.length === 0) {
      return false;
    }

    // Tính diện tích phòng mới
    const newArea = this._calculatePolygonArea(newRoom.polygon);
    
    // Tính tổng diện tích các phòng cũ
    const oldTotalArea = oldRooms.reduce((sum, room) => {
      return sum + this._calculatePolygonArea(room.polygon);
    }, 0);

    // Tính bounding box của tất cả phòng cũ
    const oldBbox = this._getCombinedBoundingBox(oldRooms);
    const oldBboxArea = oldBbox.width * oldBbox.height;

    // Ngưỡng: phòng mới lớn hơn 150% diện tích tổng hoặc 120% bounding box
    const AREA_THRESHOLD = 1.5;
    const BBOX_THRESHOLD = 1.2;

    const isOversizeByArea = newArea > oldTotalArea * AREA_THRESHOLD;
    const isOversizeByBbox = newArea > oldBboxArea * BBOX_THRESHOLD;

    const isOversize = isOversizeByArea || isOversizeByBbox;

    if (isOversize) {
      console.log('[RoomHandler] Case3 - Oversize detected:', {
        newRoomId: newRoom.identifier,
        newArea,
        oldTotalArea,
        oldBboxArea,
        isOversizeByArea,
        isOversizeByBbox,
      });

      // Emit event
      this.eventBus?.emit('room-oversize-detected', {
        case: 'case3',
        newRoomId: newRoom.identifier,
        newRoom: convertEntityToJson(newRoom),
        oldRooms: oldRooms.map(room => convertEntityToJson(room)).filter((item): item is NewFormatItem => item !== undefined),
        newArea,
        oldTotalArea,
        oldBboxArea,
        isOversizeByArea,
        isOversizeByBbox,
        timestamp: Date.now(),
      });
    }

    return isOversize;
  }

  /**
   * Helper: Tính diện tích polygon
   */
  private _calculatePolygonArea(polygon: Point2D[]): number {
    if (polygon.length < 3) return 0;
    
    let area = 0;
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      area += polygon[i].x * polygon[j].y;
      area -= polygon[j].x * polygon[i].y;
    }
    return Math.abs(area) / 2;
  }

  /**
   * Helper: Tính bounding box kết hợp của nhiều rooms
   */
  private _getCombinedBoundingBox(rooms: RoomEntity[]): {
    x: number;
    y: number;
    width: number;
    height: number;
  } {
    if (rooms.length === 0) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    rooms.forEach(room => {
      const bbox = this.getPolygonBbox(room.polygon);
      minX = Math.min(minX, bbox.x);
      minY = Math.min(minY, bbox.y);
      maxX = Math.max(maxX, bbox.x + bbox.width);
      maxY = Math.max(maxY, bbox.y + bbox.height);
    });

    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }

  // ============================================================================
  // Room Removal with ID Change
  // ============================================================================

  /**
   * Remove room và emit event với ID thay đổi
   * @param roomId - ID của room cần remove
   * @param newId - ID mới (nếu có, nghĩa là room được thay thế, không phải xóa hoàn toàn)
   */
  public removeRoomWithIdChange(roomId: string, newId?: string): void {
    const room = this.entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomHandler] Cannot remove: room not found', roomId);
      return;
    }

    const oldId = room.identifier;
    const oldData = convertEntityToJson(room);

    // Remove room từ entities
    this.entities.remove(room);
    
    // Remove từ FloorPlan nếu có
    if (this.floorPlan) {
      this.floorPlan.removeEntity(room);
    }

    // Cleanup Konva group
    if (room.group) {
      try {
        room.group.destroy();
        room.group = null;
      } catch (error) {
        console.error('[RoomHandler] Error destroying Konva group:', error);
      }
    }

    // Emit event với thông tin ID thay đổi
    this.eventBus?.emit('room-removed', {
      oldId: oldId,
      newId: newId || null, // Nếu có newId thì đây là ID mới, nếu không thì room đã bị xóa hoàn toàn
      roomData: oldData,
      timestamp: Date.now(),
    });

    console.log('[RoomHandler] Room removed with ID change:', {
      oldId,
      newId: newId || 'deleted',
      hasRoomData: !!oldData,
    });

    // Nếu room đang được chọn, clear selection
    if (this.selectedRoomId === roomId) {
      this.selectedRoomId = null;
      this.destroyTransformer();
    }
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

}