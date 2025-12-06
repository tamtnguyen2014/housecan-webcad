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

const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b';
const ROOM_NAME = 'room-shape';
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
  public selectedRooms: Map<string, RoomEntity> = new Map();
  private firstSelectedRoomId: string | null = null;
  private cachedPolygonCorners: Point2D[] | null = null;
  private previewShape: Konva.Line | null = null;
  private readonly CLUSTER_MODE_BACKGROUND_COLOR = '#00A5CF';
  private readonly ADJACENCY_THRESHOLD = 0.2;

  private constructor() {
    super();
  }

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
            console.log('[ROOM HANDLER] Click outside room, clearing selection');
            this.selectedRoomId = null;
            this.destroyTransformer();
            this.clearRotationControl('');
            this.konvaLayer?.batchDraw();
          }
        }
      });
    }
  }

  createFromJson(rawData: any, rotation: number): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(rawData);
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

  /**
   * Tìm room entity chứa một point
   */
  findRoomContainingPoint(pointX: number, pointY: number): RoomEntity | null {
    console.log('[🔍 RoomHandler] Finding room containing point:', {
      pointX,
      pointY,
      totalRooms: this.entities.items.length,
    });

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
    roomEntity.setPolygon(polygon);

    this.entities.add(roomEntity);
    return roomEntity;
  }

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
      console.log('[ROOM HANDLER] handleRoomClick called for RoomEntity:', {
        identifier: room.identifier,
        name: room.name,
        selectedRoomId: this.selectedRoomId,
        selectedRooms: this.selectedRooms,
      });
      return;
    }
    
    console.log('[ROOM HANDLER] handleRoomClick called for RoomEntity:', {
      identifier: room.identifier,
      name: room.name,
      selectedRoomId: this.selectedRoomId,
      selectedRooms: this.selectedRooms,
    });
    
    if (this.selectedRoomId === room.identifier) {
      this.selectedRoomId = null;
      this.destroyTransformer();
      this.clearRotationControl(room.identifier);
      console.log('[ROOM HANDLER] Room deselected');
    } else {
      this.selectedRoomId = room.identifier;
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
    if (this.konvaLayer) {
      const rotationControls = this.konvaLayer.find('.rotation-control-group');
      rotationControls.forEach((control) => {
        control.destroy();
      });
      this.konvaLayer.batchDraw();
    }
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
      this.transformer.forceUpdate();
      this.transformer.moveToTop();
      layer.batchDraw();
      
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
   */
  private handleRoomResizeEnd(
    e: Konva.KonvaEventObject<Event>,
    room: RoomEntity
  ): void {
    if (this.roomsBeingUpdated.has(room.identifier)) {
      return;
    }
    
    const konvaGroup = e.target as Konva.Group;
    if (!konvaGroup || !room.group || konvaGroup !== room.group) {
      return;
    }
    
    this.roomsBeingUpdated.add(room.identifier);

    try {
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
      const newLocalPolygon: Point2D[] = newWorldPoints.map((p) => ({
        x: p.x - newCenter.x,
        y: p.y - newCenter.y,
      }));

      room.setPolygon(newLocalPolygon, true);
      this.updateRoomTransform(room, newCenter, rotationDelta);
      room.addExternalWalls();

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

      const serializedPolygon = room.polygon.map(p => ({ x: p.x, y: p.y }));
      this.eventBus?.emit('room-resized', {
        roomId: room.identifier,
        newPolygon: serializedPolygon,
        newCenter: { x: newCenter.x, y: newCenter.y },
        newTransform: room.transform ? room.transform.toArray() : [],
        data: room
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
  ): void {
    if (!room.transform) return;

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
      this.destroyTransformer();
      this.selectedRoomId = null;
      this._updateRoomsTransformEnabled(false);
      console.log('[RoomCluster] Cluster mode enabled, transformer disabled, rotate, scale and drag disabled');
    } else {
      this.clearRoomClusterSelection();
      this._updateRoomsTransformEnabled(true);
      console.log('[RoomCluster] Cluster mode disabled, rotate, scale and drag enabled');
    }
    
    this._reRenderAllRooms();
  }

  public isRoomClusterModeEnabled(): boolean {
    return this.roomClusterMode;
  }

  private _reRenderAllRooms(): void {
    const drawWalls = true;
    console.log(`[RoomCluster] Re-rendering all rooms with drawWalls=${drawWalls}`);
    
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
          if (isMergedRoom) {
            console.log('[RoomCluster] Enabling drag for merged room when cluster mode disabled:', {
              roomId: room.identifier,
              roomName: room.name,
              draggable: room.group.draggable()
            });
          }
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
    console.log('[RoomCluster] Handling room cluster click for room:', room.identifier);
    
    const existingSelected = this.selectedRooms.get(room.identifier);
    if (existingSelected) {
      console.log('[RoomCluster] Room already selected, deselecting');
      this._deselectRoomFromCluster(room);
      return;
    }
    
    const hasCachedPolygon = this.cachedPolygonCorners && this.cachedPolygonCorners.length > 0;
    
    if (!hasCachedPolygon) {
      console.log('[RoomCluster] First room selected - no cache yet');
      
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
      
      this.cachedPolygonCorners = [...roomPolygon];
      this._selectRoomForCluster(room);
      this.firstSelectedRoomId = room.identifier;
      this._updatePreviewShape();
    } else {
      console.log('[RoomCluster] Second+ room selected - checking adjacency with cache');
      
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
        console.log('[RoomCluster] Room is adjacent, merging into cache');
        this._mergeRoomIntoCache(newRoomPolygon);
        this._selectRoomForCluster(room);
      } else {
        console.log('[RoomCluster] Room is not adjacent, resetting cache with new room');

        
        this._updatePreviewShape();
      }
    }
    console.log("[RoomCluster] Selected rooms", this.selectedRooms);
  }

  private _selectRoomForCluster(room: RoomEntity): void {
    console.log('[RoomCluster] Selecting room for cluster:', room.identifier);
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
      shapePoints: flatPoints.slice(0, 6)
    });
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

    console.log('[RoomCluster] Creating merged room from', this.selectedRooms.size, 'rooms');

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
        
        console.log('[RoomCluster] Deleted user-created room:', {
          roomId: roomId,
          roomName: room.name
        });
      }
    });

    const mergedRoom = new RoomEntity();
    
    if (firstRoom.attributes) {
      mergedRoom.attributes = { ...firstRoom.attributes };
      mergedRoom.id = firstRoom.id;
      mergedRoom.name = firstRoom.name || 'Merged Room';
      mergedRoom.category = Category.ROOM;
      mergedRoom.imagePath = firstRoom.imagePath || '';
      mergedRoom.backgroundColor = firstRoom.backgroundColor || '';
      mergedRoom.wallColor = firstRoom.wallColor || '';
      mergedRoom.status = 'active';
      
      mergedRoom.attributes.identifier = mergedRoom.identifier;
      mergedRoom.attributes.isMergedRoom = true;
    } else {
      mergedRoom.id = firstRoom.id;
      mergedRoom.name = 'Merged Room';
      mergedRoom.category = Category.ROOM;
      mergedRoom.attributes = {
        id: firstRoom.id,
        identifier: mergedRoom.identifier,
        name: 'Merged Room',
        isMergedRoom: true
      };
    }

    mergedRoom.setPolygon(this.cachedPolygonCorners, false);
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
      
      console.log('[RoomCluster] Enabled drag for merged room:', {
        roomId: mergedRoom.identifier,
        roomName: mergedRoom.name,
        draggable: mergedRoomGroup.draggable(),
        clusterModeActive: this.roomClusterMode
      });
    }

    this.konvaLayer?.batchDraw();

    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;
    
    this._destroyPreviewShape();

    console.log('[RoomCluster] Merged room created:', {
      identifier: mergedRoom.identifier,
      name: mergedRoom.name,
      polygonPoints: mergedRoom.polygon.length,
      area: mergedRoom.areaSquareMeters
    });

    return mergedRoom;
  }

}