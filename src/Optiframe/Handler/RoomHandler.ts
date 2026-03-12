import { EntityHandler } from './EntityHandler';
import { RoomEntity, WallEntity } from '../Entity';
import { WallType } from '../Types';
import { RoomNode } from '../Interfaces';
import { RoomItem, BaseItem, Category } from '../../Services';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { Point2D, MathUtils, convertEntityToJson } from '../Utils';
import * as THREE from 'three';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { GridHelper } from '../../FloorPlan/presentation/helpers/GridHelper';
import { SnapHandler } from './SnapHandler';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
import { roomDuplicateService } from '../Properties/IDuplicate';
import { v4 as uuidv4 } from 'uuid';
import { State } from '../Properties/IUndo';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { BaseEntity } from '../Entity';
import { WallHandler } from './WallHandler';
import { MergeRoomsCommand } from '../../Manager/Command/MergeRoomsCommand';
import { SplitRoomsCommand } from '../../Manager/Command/SplitRoomsCommand';
import { IEntity } from '../Interfaces';
import { HandlerRegistry } from './HandlerRegistry';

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
      // Self-register so EntityHandler can look up rooms without a direct import
      HandlerRegistry.getInstance().registerRoomHandler(RoomHandler.instance);
    }
    return RoomHandler.instance;
  }

  static resetInstance(): void {
    if (RoomHandler.instance) {
      RoomHandler.instance.clear();
      RoomHandler.instance = null;
    }
  }
  private gridHelper?: GridHelper;
  private snapHandler: SnapHandler;
  private roomsBeingUpdated: Set<string> = new Set();
  private roomClusterMode: boolean = false;
  private selectedRoomCluster: Set<string> = new Set();
  // floorPlan is now inherited
  private selectedRoomGroups: Map<string, Konva.Group> = new Map();
  private selectedRooms: Map<string, RoomEntity> = new Map();
  private nodeDragState: Map<string, { polygonIndex: number; initialPoint: Point2D; origins?: Point2D[] }> = new Map();
  private firstSelectedRoomId: string | null = null;
  private cachedPolygonCorners: Point2D[] | null = null;
  private previewShape: Konva.Line | null = null;
  private readonly CLUSTER_MODE_BACKGROUND_COLOR = '#00A5CF';
  private readonly ADJACENCY_THRESHOLD = 0.2;

  // Danh sách các phòng liền kề (adjacent rooms)
  private adjacentRoomsMap: Map<string, Set<string>> = new Map();
  // Danh sách các phòng đã merge
  private mergedRooms: Map<string, { rooms: string[], polygon: Point2D[], area: number, perimeter: number }> = new Map();
  private isHandlersDisabled: boolean = false;

  // Snap indicator
  private snapIndicator: Konva.Circle | null = null;
  private hRefLine: Konva.Line | null = null;
  private vRefLine: Konva.Line | null = null;

  // Drag direction tracking for 8 directions
  private roomDragStartPosition: Map<string, { x: number; y: number }> = new Map();
  private roomDragDirectionX: Map<string, 'left' | 'right' | null> = new Map();
  private roomDragDirectionY: Map<string, 'up' | 'down' | null> = new Map();

  private constructor() {
    super();
    this.snapHandler = new SnapHandler(EventBus.getInstance());
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  // (getInstance, resetInstance, constructor đã được định nghĩa ở trên)

  // ============================================================================
  // Rendering Context Setup
  // ============================================================================
  public getEntities() {
    return this.entities;
  }
  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);

    // Cập nhật danh sách phòng liền kề sau khi load tất cả rooms
    if (this.entities.items.length > 0) {
      this.updateAdjacentRoomsList();
    }

    // Handle zoom changed to keep fixed visual font size
    this.eventBus?.on('zoom-changed', (data: { scale: number; percentage: number }) => {
      // console.log('[RoomHandler] zoom-changed:', data.scale);
      // data.scale is the Stage scale (e.g. 1, 1.2, 0.8)
      // this.scale is the Base scale (METERS_TO_PIXELS = 100)

      // Calculate effective scale
      const effectiveScale = this.scale * data.scale;

      // this.entities.items.forEach((room: RoomEntity) => {
      //   room.updateLabelScale(effectiveScale);
      // });
      this.konvaLayer?.batchDraw();
    });

    // Setup click listener riêng cho RoomHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearRoomSelection';
      stage.off(eventName);
      stage.on(eventName, (e: Konva.KonvaEventObject<MouseEvent>) => {
        const target = e.target;
        const targetType = target.getType();

        // Check xem có phải entity group không
        let isEntityGroup = false;
        if (target instanceof Konva.Group && target.id()) {
          const targetId = target.id();
          isEntityGroup = this.entities.items.some(entity => entity.identifier === targetId);
        }

        // Nếu click vào Stage/Layer (vùng trống) và không phải entity group
        if ((targetType === 'Stage' || targetType === 'Layer') && !isEntityGroup) {
          if (this.selectedIds.size > 0) {
            this.clearSelection();
          }
        }
      });
    }

  }

  clearSelection(): void {
    // Hide nodes for all selected rooms
    this.selectedIds.forEach(id => {
      const room = this.getEntity(id);
      if (room) {
        this._setNodesInteractive(room, false);
      }
    });

    // Clear selectedIds
    this.selectedIds.clear();

    // Destroy transformer
    this.destroyTransformer();

    // Batch draw để update UI
    this.konvaLayer?.batchDraw();

    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });

    // Emit room-specific event for backward compatibility
    this.eventBus?.emit('room-selection-changed', []);
  }

  // ============================================================================
  // Grid Helper Setup
  // ============================================================================

  /**
   * Set GridHelper để sử dụng snap logic
   */
  public setGridHelper(gridHelper: GridHelper): void {
    this.gridHelper = gridHelper;
    this.snapHandler.setSnapHelper(gridHelper.getSnapHelper());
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

  /**
   * Restore State for Undo/Redo
   */
  public restoreState(entity: RoomEntity, state: State): void {
    const entityState = state.entity;

    // 1. Data Update - Copy State to Entity
    if (entityState?.position) {
      if (typeof (entity as any).setPosition === 'function') {
        (entity as any).setPosition(entityState.position);
      } else {
        (entity as any).center = entityState.position;
      }
    }

    if (entityState?.rotation !== undefined) {
      if (typeof (entity as any).setRotation === 'function') {
        (entity as any).setRotation(entityState.rotation);
      } else {
        (entity as any).rotation = entityState.rotation;
      }
    }

    if (entityState?.dimensions) {
      if (typeof (entity as any).setSize === 'function') {
        (entity as any).setSize(entityState.dimensions.width, entityState.dimensions.height, entityState.dimensions.depth);
      } else {
        if ('width' in entity) (entity as any).width = entityState.dimensions.width;
        if ('height' in entity) (entity as any).height = entityState.dimensions.height;
      }
    }

    if (entityState?.opacity !== undefined && 'opacity' in entity) {
      (entity as any).opacity = entityState.opacity;
    }

    // Polygon & Nodes (Room Specific) - Just copy
    if (entityState?.polygon && Array.isArray(entityState.polygon)) {
      entity.polygon = JSON.parse(JSON.stringify(entityState.polygon));
      // Update calculated internals if possible, but keep it minimal
      entity.updateCalculatedData();
    }

    if (entityState?.nodes && Array.isArray(entityState.nodes)) {
      entity.nodes = JSON.parse(JSON.stringify(entityState.nodes));
    }

    if (entityState?.transform && entity.transform) {
      entity.transform.fromArray(entityState.transform);
    }

    // 2. Visual Update - Update Group directly
    // If only standard attributes changed, try to update group directly
    if (entity.group && entity.group instanceof Konva.Group && state.groupAttrs) {
      const group = entity.group as Konva.Group;
      const layer = group.getLayer();

      // Reset node to defaults to ensure clean state application
      const resetNode = (node: Konva.Node) => {
        node.x(0); node.y(0); node.rotation(0);
        node.scaleX(1); node.scaleY(1);
        node.skewX(0); node.skewY(0);
        node.offsetX(0); node.offsetY(0);
        node.opacity(1); node.visible(true);
        node.listening(true);
        // node.width(0); node.height(0); // Be careful resetting width/height on shapes that rely on it
      };

      // Reset & Apply Group Attributes
      resetNode(group);

      const groupPool = { ...state.groupAttrs };
      if (groupPool.children) delete groupPool.children;
      group.setAttrs(groupPool);

      // Apply Children Attributes (This updates the visual shapes inside the group)
      const children = group.getChildren();
      if (state.childrenAttrs && Array.isArray(state.childrenAttrs)) {
        state.childrenAttrs.forEach((childAttr: any) => {
          const targetName = childAttr.name;
          const targetId = childAttr.id;
          const targetAttrs = childAttr.attrs || childAttr;
          const nameToFind = targetName || targetAttrs.name || targetAttrs.id;

          let targetChild: Konva.Node | undefined;
          if (nameToFind) {
            targetChild = children.find(c => c.name() === nameToFind || c.id() === nameToFind);
          }

          if (targetChild) {
            // Apply attrs directly. Resetting might break internal shape state if attrs are partial.
            // But usually backing up attrs captures everything relevant.
            // resetNode(targetChild); 
            targetChild.setAttrs(targetAttrs);
          }
        });
      }

      this.konvaLayer?.batchDraw();
    } else {
      // Fallback: Full Render if group is missing
      this.render(entity);
    }

    // 2. Restore Wall Entities
    if (state.entity?.walls && Array.isArray(state.entity.walls)) {
      const wallHandler = WallHandler.getInstance();
      state.entity.walls.forEach((wallState: any) => {
        const wall = entity.wallEntities.find(w => w.identifier === wallState.identifier);
        if (wall) {
          // Restore wall properties
          if (wallState.startPoint) wall.startPoint = { ...wallState.startPoint };
          if (wallState.endPoint) wall.endPoint = { ...wallState.endPoint };
          if (wallState.center) wall.center = { ...wallState.center };
          if (wallState.length !== undefined) wall.length = wallState.length;
          if (wallState.rotation !== undefined) wall.rotation = wallState.rotation;

          if (wallState.transform && wall.transform) {
            wall.transform.fromArray(wallState.transform);
          }
        }
      });
    }
  }

  createFromItem(item: RoomItem): RoomEntity {
    const roomEntity = new RoomEntity();
    roomEntity.setEntityByItem(item);
    return roomEntity;
  }

  render(entity: RoomEntity): void {
    console.log(`[RoomHandler.render] START - Room: ${entity.identifier}, scale: ${this.scale}`);
    // Gọi entity.render() với drawWalls = true để đảm bảo walls được vẽ
    const entityGroup = entity.render(this.scale, true);
    // console.log(`[RoomHandler.render] END - Room: ${entity.identifier}, entityGroup: ${entityGroup ? 'created' : 'null'}`);

    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();

      if (currentParent !== this.konvaGroup) {
        this.konvaGroup?.add(entityGroup);
      }

      this.konvaLayer?.batchDraw();
    }

    setTimeout(() => {
      const entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      console.log(`[RoomHandler.render] Timeout - entityGroup found: ${!!entityGroup}, id: ${entity.identifier}`);
      if (entityGroup) {
        entity.group = entityGroup;



        this.setupRoomEventHandlers(entityGroup, entity);

        // Respect locked state (MUST apply after setupRoomEventHandlers which resets draggable)
        if ((entity as any).locked) {
          entityGroup.draggable(false);
          // Also handle node interactivity based on lock if needed
        }

        // Restore node visibility if room is selected and not locked
        if (this.selectedIds.has(entity.identifier) && !(entity as any).locked) {
          this._setNodesInteractive(entity, true);
        }

        // Kiểm tra và cập nhật dữ liệu tính toán nếu thiếu
        if (!entity.floorPerimeter || entity.floorPerimeter === 0 || !entity.wallPerimeter || entity.wallPerimeter === 0 || !entity.edgeLengths || entity.edgeLengths.length === 0) {
          console.log(`[RoomHandler.render] Room ${entity.identifier} missing calculated data, updating...`);
          entity.updateCalculatedData();
        }

        this.konvaLayer?.batchDraw();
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

  // ============================================================================
  // Entity Management Overrides
  // ============================================================================

  public override addEntity(roomEntity: RoomEntity): void {
    super.addEntity(roomEntity);

    // Also add walls back to WallHandler if they exist
    if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
      const wallHandler = WallHandler.getInstance();
      console.log(`[RoomHandler.addEntity] Restoring ${roomEntity.wallEntities.length} walls for room ${roomEntity.identifier}`);
      roomEntity.wallEntities.forEach(wall => {
        // Only add if not already present to avoid duplicates
        const existingWall = wallHandler.getEntity(wall.identifier);
        if (!existingWall) {
          console.log(`[RoomHandler.addEntity] Adding wall ${wall.identifier} to WallHandler`);
          wallHandler.addEntity(wall);
          wallHandler.render(wall); // Ensure visual restoration
        } else {
          console.log(`[RoomHandler.addEntity] Wall ${wall.identifier} already exists in WallHandler`);
        }
      });
    } else {
      console.log(`[RoomHandler.addEntity] No walls to restore for room ${roomEntity.identifier}`);
    }

    // Restore child entities (objects, fittings, stairs, etc.) to their specific handlers
    if (roomEntity.entities && roomEntity.entities.items.length > 0) {
      console.log(`[RoomHandler.addEntity] Restoring ${roomEntity.entities.items.length} child entities for room ${roomEntity.identifier}`);
      roomEntity.entities.items.forEach((childEntity: IEntity) => {
        this._restoreChildEntityToHandler(childEntity);
      });
    }
  }

  public override deleteEntity(identifier: string): boolean {
    // Delegate to deleteRoom for consistent logic (handling walls, etc.)
    this.deleteRoom(identifier);
    return true; // Assuming deleteRoom succeeds or logs error
  }

  public override removeEntity(identifier: string): boolean {
    // Delegate to removeRoom for consistent logic
    this.removeRoom(identifier);
    return true;
  }

  public override restoreEntity(entity: RoomEntity): void {
    super.restoreEntity(entity);

    // Restore walls
    if (entity.wallEntities && entity.wallEntities.length > 0) {
      const wallHandler = WallHandler.getInstance();
      entity.wallEntities.forEach(wall => {
        wallHandler.restoreEntity(wall);
      });
    }

    // Restore child entities (objects, fittings, stairs, etc.) to their specific handlers
    if (entity.entities && entity.entities.items.length > 0) {
      console.log(`[RoomHandler.restoreEntity] Restoring ${entity.entities.items.length} child entities for room ${entity.identifier}`);
      entity.entities.items.forEach((childEntity: IEntity) => {
        this._restoreChildEntityToHandler(childEntity);
      });
    }

    this.render(entity);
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

    // console.log(`[RoomHandler.createFromPolygon] Before setPolygon - Room: ${roomEntity.identifier || roomEntity.name}`, {
    //   polygonPoints: polygon.length,
    //   hasWalls: roomEntity.wallEntities.length > 0
    // });

    roomEntity.setPolygon(polygon, false, roomEntity.transform, roomEntity.transform);

    // Assign new UUID for project_room_id and mark as existing (user-drawn)
    // Assign new UUID for project_room_id and mark as existing (user-drawn)
    if (!roomEntity.metaData.project_room_id) {
      const projectRoomId = uuidv4();
      roomEntity.metaData.project_room_id = projectRoomId;
    }

    // Ensure attributes exists
    if (!roomEntity.attributes) {
      roomEntity.attributes = {};
    }
    // Mark as 'existing' so RoomEntity.setEntityByItem knows it's not 'scan' data
    roomEntity.attributes.type = 'existing';
    // roomEntity.attributes.id = roomEntity.metaData.project_room_id;
    // Also explicitly set project_room_id in attributes for consistency (though metaData is primary)
    roomEntity.attributes.project_room_id = roomEntity.metaData.project_room_id;
    roomEntity.attributes.id = roomEntity.metaData.project_room_id;
    this.entities.add(roomEntity);

    // Cập nhật danh sách phòng liền kề sau khi tạo room mới
    this.updateAdjacentRoomsList();

    // Kiểm tra dữ liệu sau khi setPolygon
    // console.log(`[RoomHandler.createFromPolygon] After setPolygon - Room: ${roomEntity.identifier || roomEntity.name}`, {
    //   perimeter: roomEntity.perimeter,
    //   areaSquareMeters: roomEntity.areaSquareMeters,
    //   edgeLengthsCount: roomEntity.edgeLengths.length,
    //   wallsCount: roomEntity.wallEntities.length,
    //   hasPerimeter: roomEntity.perimeter > 0,
    //   hasEdgeLengths: roomEntity.edgeLengths.length > 0
    // });

    // console.log('roomEntity', roomEntity);
    return roomEntity;
  }


  // ============================================================================
  // Room Containment
  // ============================================================================

  /**
   * Tìm room entity chứa một point
   */
  findRoomContainingPoint(pointX: number, pointY: number): RoomEntity | null {
    // console.log('entities length', this.entities.items.length);
    for (const roomEntity of this.entities.items) {
      if (!roomEntity.polygon || roomEntity.polygon.length < 3) {
        continue;
      }
      // Apply transform để chuyển polygon từ local sang world coordinates
      const transformedPolygon = MathUtils.applyTransform(
        roomEntity.polygon,
        roomEntity.transform
      );
      const isInside = MathUtils.isPointInPolygon(
        { x: pointX, y: -pointY },
        transformedPolygon
      );
      // console.log('point', { x: pointX, y: pointY }, '\n',
      //   'transformedPolygon', transformedPolygon, '\n',
      //   'room Entity', roomEntity.identifier, '\n',
      //   'isInside', isInside,
      // );
      if (isInside) {
        return roomEntity;
      }
    }

    return null;
  }

  /**
   * Find ALL room entities that contain a given point.
   * Useful when a point lies exactly on a shared wall/border and may belong to multiple rooms.
   */
  findRoomsContainingPoint(pointX: number, pointY: number): RoomEntity[] {
    const result: RoomEntity[] = [];
    for (const roomEntity of this.entities.items) {
      if (!roomEntity.polygon || roomEntity.polygon.length < 3) {
        continue;
      }
      const transformedPolygon = MathUtils.applyTransform(
        roomEntity.polygon,
        roomEntity.transform
      );
      const isInside = MathUtils.isPointInPolygon(
        { x: pointX, y: -pointY },
        transformedPolygon
      );
      if (isInside) {
        result.push(roomEntity);
      }
    }
    return result;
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

  /**
   * Set visibility and interactivity for room nodes
   */
  private _setNodesInteractive(room: RoomEntity, interactive: boolean): void {
    if (!room.group) return;
    const nodes = room.group.find('.room-node');
    nodes.forEach(node => {
      if (!room.checkVisibleWallNodes(node)) {
        node.hide();
      } else {
        node.visible(interactive);
        node.listening(interactive);
      }
    });
    // Force redraw layer if needed
    // this.konvaLayer?.batchDraw(); 
  }

  /**
   * Public API to set room nodes visibility
   */
  public setRoomNodesVisibility(roomId: string, visible: boolean): void {
    const room = this.getEntity(roomId);
    if (room) {
      this._setNodesInteractive(room, visible);
      this.konvaLayer?.batchDraw();
    }
  }

  private setupRoomEventHandlers(
    containerGroup: Konva.Group,
    room: RoomEntity
  ): void {
    console.log(`[RoomHandler.setupRoomEventHandlers] Setting up events for room: ${room.identifier}, disabled: ${this.isHandlersDisabled}`);

    // If handlers are disabled, we only want to setup node handlers and ensure draggability is off
    if (this.isHandlersDisabled) {
      containerGroup.draggable(false);
      containerGroup.off('click dblclick dragstart dragmove dragend contextmenu mousedown');
      return;
    }

    // [SNAP] Set dragBoundFunc để snap room đến điểm grid gần nhất
    containerGroup.draggable(true);

    // Store offsets for all 4 corners from transformer
    let transformerOffsets: {
      tl: { x: number; y: number },
      tr: { x: number; y: number },
      bl: { x: number; y: number },
      br: { x: number; y: number }
    } | null = null;
    let prevPos: { x: number; y: number } | null = null;

    containerGroup.dragBoundFunc((pos) => {
      if (!this.snapHandler.canSnap()) return pos;

      const stage = containerGroup.getStage();
      const mainLayer = containerGroup.getLayer();
      if (!stage || !mainLayer) return pos;

      const stageScale = stage.scaleX();
      const stagePos = stage.position();

      // 1. Calculate world offset once per drag session
      if (transformerOffsets === null) {
        const transformer = mainLayer.findOne('Transformer') as Konva.Transformer | undefined;
        if (transformer) {
          const tX = transformer.x();
          const tY = transformer.y();
          const tWidth = transformer.width() * transformer.scaleX();
          const tHeight = transformer.height() * transformer.scaleY();

          const gX = containerGroup.x();
          const gY = containerGroup.y();

          const offsetThickness = WALL_THICKNESS * 0.88 / 2;
          transformerOffsets = {
            tl: { x: (tX - stagePos.x) / stageScale - gX + offsetThickness, y: (tY - stagePos.y) / stageScale - gY + offsetThickness },
            tr: { x: (tX + tWidth - stagePos.x) / stageScale - gX - offsetThickness, y: (tY - stagePos.y) / stageScale - gY + offsetThickness },
            bl: { x: (tX - stagePos.x) / stageScale - gX + offsetThickness, y: (tY + tHeight - stagePos.y) / stageScale - gY - offsetThickness },
            br: { x: (tX + tWidth - stagePos.x) / stageScale - gX - offsetThickness, y: (tY + tHeight - stagePos.y) / stageScale - gY - offsetThickness }
          };
        } else {
          transformerOffsets = {
            tl: { x: 0, y: 0 }, tr: { x: 0, y: 0 }, bl: { x: 0, y: 0 }, br: { x: 0, y: 0 }
          };
        }
      }

      // 2. Determine Drag Direction
      if (prevPos) {
        const deltaX = pos.x - prevPos.x;
        const deltaY = pos.y - prevPos.y;

        if (Math.abs(deltaX) > 0.01) {
          this.roomDragDirectionX.set(room.identifier, deltaX > 0 ? 'right' : 'left');
        }
        if (Math.abs(deltaY) > 0.01) {
          this.roomDragDirectionY.set(room.identifier, deltaY > 0 ? 'down' : 'up');
        }
      } else {
        // Default on first move
        this.roomDragDirectionX.set(room.identifier, 'left');
        this.roomDragDirectionY.set(room.identifier, 'up');
      }
      prevPos = { x: pos.x, y: pos.y };

      const dirX = this.roomDragDirectionX.get(room.identifier) || 'left';
      const dirY = this.roomDragDirectionY.get(room.identifier) || 'up';

      // 3. Map current group stage pos to transformer corner world pos
      let activeOffset = transformerOffsets.tl;
      if (dirX === 'right' && dirY === 'down') activeOffset = transformerOffsets.br;
      else if (dirX === 'right' && dirY === 'up') activeOffset = transformerOffsets.tr;
      else if (dirX === 'left' && dirY === 'down') activeOffset = transformerOffsets.bl;

      const targetPointWorld = {
        x: (pos.x - stagePos.x) / stageScale + activeOffset.x,
        y: (pos.y - stagePos.y) / stageScale + activeOffset.y
      };

      // 4. Snap the target point
      const snappedPoint = this.snapHandler.applySnap(targetPointWorld);

      return {
        x: (snappedPoint.x - activeOffset.x) * stageScale + stagePos.x,
        y: (snappedPoint.y - activeOffset.y) * stageScale + stagePos.y
      };
    });

    containerGroup.off('click');
    containerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleRoomClick(e, room);
    });

    // Handle double click - emit entity info but keep transformer
    containerGroup.on('dblclick', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleRoomDoubleClick(e, room);
    });

    containerGroup.off('dragstart');
    containerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      transformerOffsets = null;
      prevPos = null; // Reset prevPos at the start of drag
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

    // [ADD] Mousedown handler for immediate selection
    containerGroup.off('mousedown');
    containerGroup.on('mousedown', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleRoomMouseDown(e, room);
    });

    // Setup node event handlers
    this.setupNodeEventHandlers(containerGroup, room);
  }

  public deactiveRoomEventHanlders() {
    this.isHandlersDisabled = true;
    this.entities.items.forEach((room: RoomEntity) => {
      const containerGroup = room.group;
      if (containerGroup) {
        containerGroup.draggable(false);
        containerGroup.off('click');
        containerGroup.off('dblclick');
        containerGroup.off('dragstart');
        containerGroup.off('dragmove');
        containerGroup.off('dragend');
        containerGroup.off('contextmenu');
        containerGroup.off('mousedown');
        this.turnOffNodeEventHanlders();
        const nodes = containerGroup.find('.room-node');
        console.log('[DEBUG] RoomHandler.deactiveRoomEventHanlders] nodes:', nodes);
        nodes.forEach((node: Konva.Node) => {
          node.draggable(false);
        });
      }
    });
  }

  public activeRoomEventHanlders() {
    this.isHandlersDisabled = false;
    this.entities.items.forEach((room: RoomEntity) => {
      const containerGroup = room.group;
      if (containerGroup) {
        this.setupRoomEventHandlers(containerGroup, room);
        const nodes = containerGroup.find('.room-node');
        nodes.forEach((node: Konva.Node) => {
          node.draggable(true);
        });
      }
    });
  }
  // ============================================================================
  // Node Drag Handlers
  // ============================================================================

  /**
   * Setup event handlers cho room nodes (Konva.Rect)
   */
  private setupNodeEventHandlers(
    containerGroup: Konva.Group,
    room: RoomEntity
  ): void {
    // Tìm tất cả nodes có class 'room-node'
    const nodes = containerGroup.find('.room-node');

    nodes.forEach((node) => {
      const rect = node as Konva.Rect;

      const nodeId = rect.id();

      if (!nodeId) {
        console.warn('[RoomHandler.setupNodeEventHandlers] Node has no id');
        return;
      }

      // Remove existing handlers to avoid duplicates
      rect.off('click');
      rect.off('dragstart');
      rect.off('dragmove');
      rect.off('dragend');

      // [SNAP] Set dragBoundFunc để snap node đến điểm grid gần nhất
      rect.dragBoundFunc((pos) => {
        // Snap tắt → di chuyển tự do
        if (!this.snapHandler.canSnap()) {
          return pos;
        }

        // Multi-axis snap with connected Walls
        pos = this.calculateNodeSnapPosition(rect, pos, room, nodeId);
        return pos;
      });

      // Click handler
      rect.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
        e.cancelBubble = true; // Prevent room click event
        this.handleNodeClick(e, room, nodeId);
      });

      // Drag handlers
      rect.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragStart(e, room, nodeId);
      });

      rect.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragMove(e, room, nodeId);
      });

      rect.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
        e.cancelBubble = true;
        this.handleNodeDragEnd(e, room, nodeId);
      });
    });
  }

  private turnOffNodeEventHanlders() {
    this.entities.items.forEach((room: RoomEntity) => {
      const containerGroup = room.group;
      if (containerGroup) {
        const nodes = containerGroup.find('.room-node');
        nodes.forEach((node) => {
          const rect = node as Konva.Rect;
          rect.off('click');
          rect.off('dragstart');
          rect.off('dragmove');
          rect.off('dragend');
        });
      }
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

    // In tọa độ của node
    console.log('=== Node Click Event ===');
    console.log('Node ID:', nodeId);
    console.log('pos:', { x: node.point.x, y: node.point.y });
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

    if (!this.selectionEnabled) {
      e.evt.preventDefault();
      return;
    }

    // Tìm polygon index từ node point ban đầu
    const polygonIndex = this._findPolygonPointIndex(room, node.point);
    if (polygonIndex === -1) {
      // Node không khớp với bất kỳ điểm polygon nào → vẫn cho kéo wall node,
      // nhưng polygon sẽ không bị thay đổi (guard `if (polygonIndex > -1)` ở dragMove/dragEnd).
      console.warn(`[RoomHandler.handleNodeDragStart] Cannot find polygon index for node: ${nodeId} – drag will proceed without polygon update`);
    }

    // Lấy danh sách điểm gốc từ các bức tường kết nối với node này
    const connectedWalls = room.wallEntities.filter(w =>
      (Math.abs(w.startPoint.x - node.point.x) < 0.01 && Math.abs(w.startPoint.y - node.point.y) < 0.01) ||
      (Math.abs(w.endPoint.x - node.point.x) < 0.01 && Math.abs(w.endPoint.y - node.point.y) < 0.01)
    );

    // Lưu các điểm gốc nằm ở phía đối diện của Node đang kéo
    const origins = connectedWalls.map(w => {
      if (Math.abs(w.startPoint.x - node.point.x) < 0.01 && Math.abs(w.startPoint.y - node.point.y) < 0.01) {
        return { ...w.endPoint };
      }
      return { ...w.startPoint };
    });

    // Lưu state vào RoomHandler để dùng trong drag move và drag end
    this.nodeDragState.set(nodeId, {
      polygonIndex: polygonIndex,
      initialPoint: { ...node.point },
      origins: origins
    });

    // [COMMAND PATTERN] Capture Start State
    // Ensure we capture current group state including children
    const groupAttrs = room.group ? room.group.toObject().attrs : {};
    const childrenAttrs = room.group ? room.group.getChildren().map(child => child.toObject().attrs) : [];

    this.backupState = {
      entity: {
        position: { x: room.center.x, y: room.center.y },
        rotation: room.rotation || 0,
        dimensions: { width: 0, height: 0 },
        polygon: JSON.parse(JSON.stringify(room.polygon)),
        nodes: JSON.parse(JSON.stringify(room.nodes)),
        transform: room.transform ? room.transform.toArray() : undefined,
        walls: room.wallEntities.map(w => ({
          identifier: w.identifier,
          startPoint: { ...w.startPoint },
          endPoint: { ...w.endPoint },
          center: { ...w.center },
          length: w.length,
          transform: w.transform ? w.transform.toArray() : undefined,
          rotation: w.rotation
        }))
      },
      groupAttrs: groupAttrs,
      childrenAttrs: childrenAttrs
    };
  }

  /**
   * Handle node drag move event
   * Position đã được snap bởi dragBoundFunc trước khi vào đây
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

    const rect = e.target as Konva.Rect;
    // console.log('[SNAP] [RoomHandler.handleNodeDragMove] Rect position (from drag event):', rect.position());
    const polygonIndex = dragState.polygonIndex;

    // Position đã được tính toán đầy đủ bởi dragBoundFunc (bao gồm Wall/Axis/Grid Snap)
    let currentPosition = rect.position();
    // console.log('[SNAP] [RoomHandler.handleNodeDragMove] Rect position set to snapped position:', rect.position());

    // [SNAP INDICATOR] Show visual feedback chỉ hiển thị GRID snap
    if (this.snapHandler.isActive()) {
      // Hiển thị indicator tại vị trí đã snap (grid)
      this.showSnapIndicator(currentPosition, 'grid');
    } else {
      this.hideSnapIndicator();
    }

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

    // [Real-time Update] Force transformer update as Node movement changes Group BBox
    if (room.group) {
      this.transformer?.forceUpdate();
      this.konvaLayer?.batchDraw();
    }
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

    const rect = e.target as Konva.Rect;
    const polygonIndex = dragState.polygonIndex;

    // Vị trí đã được tính toán đầy đủ các quy tắc Snap từ dragBoundFunc
    let newPosition = rect.position();

    // Xóa state sau khi dùng
    this.nodeDragState.delete(nodeId);

    // [SNAP INDICATOR] Hide snap indicator khi drag end
    this.hideSnapIndicator();

    // Convert world position về local coordinates
    const localPoint = MathUtils.applyInverseTransform(newPosition, room.transform);

    // Final update polygon point với local coordinates (chỉ update nếu polygonIndex hợp lệ)
    if (polygonIndex > -1) {
      room.polygon[polygonIndex] = { x: localPoint.x, y: localPoint.y };
    }

    // Update node point with final position which has all snaps applied already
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

      // Restore node visibility if room is selected and not locked
      if (this.selectedIds.has(room.identifier) && !(room as any).locked) {
        this._setNodesInteractive(room, true);
      }
    }

    this.konvaLayer?.batchDraw();
    this.transformer?.forceUpdate();

    // Cập nhật các dữ liệu tính toán sau khi drag node
    room.updateCalculatedData();

    // Convert walls to simple format for easier processing
    const wallsData = room.wallEntities && room.wallEntities.length > 0
      ? room.wallEntities.map(wall => ({
        id: wall.identifier,
        startPoint: wall.startPoint,
        endPoint: wall.endPoint,
        center: wall.center,
        length: wall.length,
        thickness: wall.thickness,
        height: wall.height,
        rotation: wall.rotation,
        transform: wall.transform ? wall.transform.toArray() : [],
        scale: wall.scale,
        isScanData: wall.isScanData !== undefined ? wall.isScanData : false,
        isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
        parentRoomId: wall.parentIdentifier || room.identifier,
      }))
      : [];

    // [COMMAND PATTERN]
    if (this.backupState) {
      this.createTransformCommand(room);
    }

    // Log ra màn hình
    // console.log('=== Node Drag End Event ===');
    // console.log('Node ID:', nodeId);
    // console.log('Polygon Index:', polygonIndex);
    // console.log('New Position (world):', newPosition);
    // console.log('New Position (local):', localPoint);
    // console.log('Updated Polygon:', room.polygon);
    // console.log('Updated Center:', room.center);
    // console.log('Related Wall IDs:', node.wallIds);
    // console.log('Walls Data:', wallsData);
    // console.log('Area:', room.areaSquareMeters);
    // console.log('Floor Perimeter:', room.floorPerimeter);
    // console.log('Wall Perimeter:', room.wallPerimeter);
    // console.log('==========================');

    // Emit event with comprehensive room info including walls, perimeter, and area
    this.eventBus?.emit('room-node-dragged', {
      roomId: room.identifier,
      roomName: room.name,
      nodeId: nodeId,
      polygonIndex: polygonIndex,
      newPosition: newPosition,
      newPolygon: room.polygon,
      newCenter: room.center,
      data: convertEntityToJson(room),
      // Wall data
      walls: wallsData,
      wallsCount: wallsData.length,
      // Perimeter and area data
      area: room.areaSquareMeters,
      perimeter: room.floorPerimeter,
      wallPerimeter: room.wallPerimeter,
      // Edge lengths (segments)
      edgeLengths: room.edgeLengths?.map(edge => ({
        startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
        endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
        length: edge.length
      })) || [],
    });

    // Trigger auto-dimension recalculation
    this.eventBus?.emit('auto-dimension-refresh');

    // Remove multi-axis reference lines across all handlers/layers if any
    this.hideReferenceLines();
  }

  private calculateNodeSnapPosition(node: Konva.Rect, pos: Point2D, room: RoomEntity, nodeId: string): Point2D {
    const stage = node.getStage();
    if (!stage) return pos;

    const snapHandler = this.snapHandler;
    if (!snapHandler || !snapHandler.canSnap()) return pos;

    const dragState = this.nodeDragState.get(nodeId);
    if (!dragState) return pos;

    const stageScale = stage.scaleX();
    const stagePos = stage.position();
    const currentWorldPos = {
      x: (pos.x - stagePos.x) / stageScale,
      y: (pos.y - stagePos.y) / stageScale
    };

    let resultWorldPos = { ...currentWorldPos };
    let isAxisXSnapped = false;
    let isAxisYSnapped = false;
    let isWallSnapped = false;
    let snapXOrigin: Point2D | null = null;
    let snapYOrigin: Point2D | null = null;

    // The thresholds are now evaluated in World Pixels
    const AXIS_SNAP_THRESHOLD = 20 / stageScale; // scale dynamic threshold
    const WALL_SNAP_THRESHOLD = 40 / stageScale;

    // Origins from connected walls
    const origins = dragState.origins || [];
    const worldOrigins = origins.map(origin => snapHandler.convertToWorldCoordinates({
      x: origin.x,
      y: -origin.y
    }));

    this.hideReferenceLines();

    // 1. Wall-to-Wall Snap check
    let bestWallDist = WALL_SNAP_THRESHOLD;
    let bestSegment: { start: Point2D, end: Point2D } | null = null;
    let wallSnapPoint: Point2D | null = null;

    // Ignore walls that are currently connected to this drag node
    const connectedWallIds = new Set(room.wallEntities.filter(w =>
      (Math.abs(w.startPoint.x - dragState.initialPoint.x) < 0.01 && Math.abs(w.startPoint.y - dragState.initialPoint.y) < 0.01) ||
      (Math.abs(w.endPoint.x - dragState.initialPoint.x) < 0.01 && Math.abs(w.endPoint.y - dragState.initialPoint.y) < 0.01)
    ).map(w => w.identifier));

    const wallHandler = WallHandler.getInstance();
    const allWalls = wallHandler ? wallHandler.getAllEntities() : [];

    for (const w of allWalls) {
      if (connectedWallIds.has(w.identifier) || !w.isVisible) continue;

      const wStartWorld = snapHandler.convertToWorldCoordinates({
        x: w.startPoint.x,
        y: -w.startPoint.y
      });
      const wEndWorld = snapHandler.convertToWorldCoordinates({
        x: w.endPoint.x,
        y: -w.endPoint.y
      });
      const p = this.projectPointOntoSegment(currentWorldPos, wStartWorld, wEndWorld);
      if (p) {
        const dist = Math.sqrt(Math.pow(currentWorldPos.x - p.x, 2) + Math.pow(currentWorldPos.y - p.y, 2));
        if (dist < bestWallDist) {
          bestWallDist = dist;
          bestSegment = { start: wStartWorld, end: wEndWorld };
          wallSnapPoint = p;
        }
      }
    }

    // MULTI-AXIS SNAP LOGIC base calculation (làm độc lập để có dữ liệu cho Wall Intersect)
    // Find best X origin
    let bestDx = AXIS_SNAP_THRESHOLD;
    for (const origin of worldOrigins) {
      const dx = Math.abs(currentWorldPos.x - origin.x);
      if (dx < bestDx) {
        bestDx = dx;
        snapXOrigin = origin;
      }
    }

    // Find best Y origin
    let bestDy = AXIS_SNAP_THRESHOLD;
    for (const origin of worldOrigins) {
      const dy = Math.abs(currentWorldPos.y - origin.y);
      if (dy < bestDy) {
        bestDy = dy;
        snapYOrigin = origin;
      }
    }

    if (bestSegment && wallSnapPoint) {
      isWallSnapped = true;

      // 1. Uu tiên hít giao điểm Reference Line lên Tường
      let axisProjected: Point2D | null = null;
      if (snapXOrigin || snapYOrigin) {
        // Nếu hít cột X, thử tìm tọa độ Y tại X đó trên đoạn thẳng tường
        if (snapXOrigin) {
          const dx = bestSegment.end.x - bestSegment.start.x;
          const dy = bestSegment.end.y - bestSegment.start.y;
          if (Math.abs(dx) > 0.001) { // Không suy biến thành vertical wall
            const t = (snapXOrigin.x - bestSegment.start.x) / dx;
            if (t >= 0 && t <= 1) { // Giao điểm nằm trong đoạn thẳng
              const intersectionY = bestSegment.start.y + t * dy;

              // Hít giao điểm bằng khoảng cách từ chuột chiếu trên tường tới điểm giao (tránh trễ do chuột nằm cách xa gốc tường)
              const distToWallHit = Math.sqrt(Math.pow(snapXOrigin.x - wallSnapPoint.x, 2) + Math.pow(intersectionY - wallSnapPoint.y, 2));
              if (distToWallHit < WALL_SNAP_THRESHOLD * 2) {
                axisProjected = { x: snapXOrigin.x, y: intersectionY };
                isAxisXSnapped = true;
              }
            }
          }
        }

        // Nếu hít hàng Y, và chưa bị hít X chắn mất (hoặc chỉ hít được Y)
        if (snapYOrigin && !axisProjected) {
          const dx = bestSegment.end.x - bestSegment.start.x;
          const dy = bestSegment.end.y - bestSegment.start.y;
          if (Math.abs(dy) > 0.001) { // Không suy biến thành horizontal wall
            const t = (snapYOrigin.y - bestSegment.start.y) / dy;
            if (t >= 0 && t <= 1) { // Giao điểm nằm trong đoạn thẳng
              const intersectionX = bestSegment.start.x + t * dx;

              const distToWallHit = Math.sqrt(Math.pow(intersectionX - wallSnapPoint.x, 2) + Math.pow(snapYOrigin.y - wallSnapPoint.y, 2));
              if (distToWallHit < WALL_SNAP_THRESHOLD * 2) {
                axisProjected = { x: intersectionX, y: snapYOrigin.y };
                isAxisYSnapped = true;
              }
            }
          }
        }
      }

      if (axisProjected) {
        resultWorldPos = axisProjected;
      } else {
        // 2. Nếu không cắt Reference Line thì trượt tự do trên lưới (Grid)
        let gridSnapped = { ...currentWorldPos };
        const snapHelperInstance = snapHandler.getSnapHelper();
        if (snapHelperInstance) {
          const snapped = snapHelperInstance.findNearestSnapPoint(
            currentWorldPos,
            snapHelperInstance.currentGridSpacing,
            'wall'
          );
          if (snapped) gridSnapped = snapped;
        }

        const gridProjected = this.projectPointOntoSegment(gridSnapped, bestSegment.start, bestSegment.end);
        resultWorldPos = gridProjected || wallSnapPoint;
      }
    }
    else {
      if (snapXOrigin) {
        isAxisXSnapped = true;
        resultWorldPos.x = snapXOrigin.x;
      }
      if (snapYOrigin) {
        isAxisYSnapped = true;
        resultWorldPos.y = snapYOrigin.y;
      }
    }

    // Grid Snap Global
    if (!isWallSnapped) {
      const snapHelperInstance = snapHandler.getSnapHelper();
      if (snapHelperInstance) {
        const snappedGridPos = snapHelperInstance.findNearestSnapPoint(
          resultWorldPos,
          snapHelperInstance.currentGridSpacing,
          'wall'
        );
        if (snappedGridPos) {
          resultWorldPos = snappedGridPos;
        }
      }
    }

    // Re-apply axis lock if grid snap breaks it (only for Axis snap without Wall snap)
    if (isAxisXSnapped && !isWallSnapped && snapXOrigin) {
      resultWorldPos.x = snapXOrigin.x;
    }
    if (isAxisYSnapped && !isWallSnapped && snapYOrigin) {
      resultWorldPos.y = snapYOrigin.y;
    }

    // Reference lines
    this.updateMultiReferenceLines(
      resultWorldPos,
      isAxisXSnapped ? (isWallSnapped && snapXOrigin ? snapXOrigin.x : resultWorldPos.x) : null,
      isAxisYSnapped ? (isWallSnapped && snapYOrigin ? snapYOrigin.y : resultWorldPos.y) : null,
      stage
    );

    // console.log(`[Snap Debug DND] Wall: ${isWallSnapped}, AxisX: ${isAxisXSnapped}, AxisY: ${isAxisYSnapped}, Origins: ${worldOrigins.length}`);
    // worldOrigins.forEach((o, i) => console.log(`  Origin ${i}: x=${o.x}, y=${o.y}`));

    return {
      x: resultWorldPos.x * stageScale + stagePos.x,
      y: resultWorldPos.y * stageScale + stagePos.y
    };
  }

  private projectPointOntoSegment(p: Point2D, start: Point2D, end: Point2D): Point2D | null {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return null;

    let t = ((p.x - start.x) * dx + (p.y - start.y) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return {
      x: start.x + t * dx,
      y: start.y + t * dy
    };
  }

  private updateMultiReferenceLines(currentWorldPos: Point2D, snapX: number | null, snapY: number | null, stage: Konva.Stage) {
    const stageScale = stage.scaleX() || 1;

    if (!this.hRefLine) {
      this.hRefLine = new Konva.Line({
        stroke: '#4ade80', strokeWidth: 2 / stageScale,
        dash: [4 / stageScale, 4 / stageScale], listening: false, visible: false
      });
      // Try fetching active layer
      const layer = this.konvaLayer || stage.getLayers()[0];
      if (layer) layer.add(this.hRefLine);
    }
    if (!this.vRefLine) {
      this.vRefLine = new Konva.Line({
        stroke: '#4ade80', strokeWidth: 2 / stageScale,
        dash: [4 / stageScale, 4 / stageScale], listening: false, visible: false
      });
      const layer = this.konvaLayer || stage.getLayers()[0];
      if (layer) layer.add(this.vRefLine);
    }

    if (this.hRefLine && this.vRefLine) {
      this.hRefLine.strokeWidth(2 / stageScale);
      this.hRefLine.dash([4 / stageScale, 4 / stageScale]);
      this.vRefLine.strokeWidth(2 / stageScale);
      this.vRefLine.dash([4 / stageScale, 4 / stageScale]);

      if (snapX !== null) {
        this.vRefLine.points([snapX, -100000, snapX, 100000]);
        this.vRefLine.visible(true);
      } else {
        this.vRefLine.visible(false);
      }

      if (snapY !== null) {
        this.hRefLine.points([-100000, snapY, 100000, snapY]);
        this.hRefLine.visible(true);
      } else {
        this.hRefLine.visible(false);
      }
    }
  }

  private hideReferenceLines() {
    if (this.hRefLine) this.hRefLine.visible(false);
    if (this.vRefLine) this.vRefLine.visible(false);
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
      let wallUpdated = false;
      if (distanceToStart <= tolerance) {
        // Node match với startPoint → update startPoint với vị trí mới
        wall.startPoint = { ...newNodePoint };
      } else if (distanceToEnd <= tolerance) {
        // Node match với endPoint → update endPoint với vị trí mới
        wall.endPoint = { ...newNodePoint };
      } else {
        // Không match, skip wall này
        // Có thể node này không phải endpoint của wall này (ví dụ: internal wall chỉ match 1 điểm)
        continue;
      }
      wallUpdated = true;
      // Recalculate wall properties
      const centerX = (wall.startPoint.x + wall.endPoint.x) / 2;
      const centerY = (wall.startPoint.y + wall.endPoint.y) / 2;
      const length = Math.sqrt(
        Math.pow(wall.endPoint.x - wall.startPoint.x, 2) +
        Math.pow(wall.endPoint.y - wall.startPoint.y, 2)
      );
      // [FIX 1] Remove negative sign
      const angle = (Math.atan2(wall.endPoint.y - wall.startPoint.y, wall.endPoint.x - wall.startPoint.x) * 180) / Math.PI;

      wall.center = { x: centerX, y: centerY };
      wall.length = length;
      // [FIX 2] Do NOT update wall.rotation
      // wall.rotation = angle; 

      // Update transform
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY((angle * Math.PI) / 180);
      wallTransform.setPosition(centerX, 0, -centerY);
      wall.transform = wallTransform;

      // Sau khi update wall, update lại initialPoint trong dragState để các walls khác có thể so sánh với vị trí mới
      // Nhưng chỉ update nếu wall được update thành công (không skip)
      // Điều này đảm bảo các walls khác có thể so sánh với vị trí mới của node


      // Update Konva wall line real-time
      const wallLine = room.group.findOne(`#${wallId}`) as Konva.Line;
      if (wallLine) {
        const newPoints = [
          wall.startPoint.x, wall.startPoint.y,
          wall.endPoint.x, wall.endPoint.y
        ];
        wallLine.points(newPoints);
        // console.log(`[RoomHandler._updateConnectedWalls] Updated wall ${wallId} with points:`, newPoints);
      } else {
        console.warn(`[RoomHandler._updateConnectedWalls] Wall line not found for wallId: ${wallId}`);
        // Debug: list all wall IDs in group
        const allWalls = room.group.find('Line');
        // console.log(`[RoomHandler._updateConnectedWalls] Available wall IDs in group:`,
        //   allWalls.map(w => ({ id: w.id(), name: w.name() }))
        // );
      }
      if (wallUpdated && dragState) {
        dragState.initialPoint = { ...newNodePoint };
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

  // ============================================================================
  // Snap Indicator (Visual Feedback)
  // ============================================================================

  /**
   * Show snap indicator at position with specific type
   * @param position - World coordinates position
   * @param snapType - Type of snap (from SnapManager.SnapType)
   */
  private showSnapIndicator(position: Point2D, snapType: string): void {
    if (!this.konvaLayer) {
      return;
    }

    // Destroy existing indicator
    if (this.snapIndicator) {
      this.snapIndicator.destroy();
      this.snapIndicator = null;
    }

    // Single color for all snap types
    const fillColor = '#FFFFFF';
    const strokeColor = '#FFFFFF';
    const radius = 8;

    // Create snap indicator circle
    this.snapIndicator = new Konva.Circle({
      x: position.x,
      y: position.y,
      radius: radius,
      fill: fillColor,
      stroke: strokeColor,
      strokeWidth: 2,
      listening: false,
      name: 'snap-indicator',
      opacity: 0.8,
    });

    // Add to layer (not to group, so it stays on top)
    this.konvaLayer.add(this.snapIndicator);
    this.konvaLayer.batchDraw();
  }

  /**
   * Hide snap indicator
   */
  private hideSnapIndicator(): void {
    if (this.snapIndicator) {
      this.snapIndicator.destroy();
      this.snapIndicator = null;
      this.konvaLayer?.batchDraw();
    }
  }

  /**
   * Handle room mousedown event
   * Select room immediately when pressed (if not already selected)
   * This fixes the issue where transformer doesn't appear during drag
   */
  private handleRoomMouseDown(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity
  ): void {
    // Nếu đang ở cluster mode hoặc có phím Ctrl/Meta thì để click handler xử lý
    // (vì logic toggle/multi-select phức tạp hơn)
    if (this.roomClusterMode || e.evt.ctrlKey || e.evt.metaKey || !this.selectionEnabled) {
      return;
    }

    // Chỉ xử lý Left Click (button 0)
    if (e.evt.button !== 0) {
      return;
    }

    e.cancelBubble = true;

    // Nếu room chưa được select thì select ngay lập tức
    if (!this.selectedIds.has(room.identifier)) {
      // Hide nodes of currently selected rooms
      this.selectedIds.forEach(id => {
        const r = this.getEntity(id);
        if (r) this._setNodesInteractive(r, false);
      });

      // Clear selection cũ
      this.selectedIds.clear();
      this.selectedIds.add(room.identifier);

      // Show nodes for new room if not locked
      if (!(room as any).locked) {
        this._setNodesInteractive(room, true);
      }
      this.clearRotationControl(room.identifier);

      // Emit event để clear selection của tất cả handlers khác
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });

      // Emit events giống handleRoomClick
      const roomData = convertEntityToJson(room);
      this.eventBus?.emit('entity-selected', {
        entityId: room.identifier,
        entityData: roomData,
        category: room.category,
        parentEntity: null,
      });

      // Select ngay lập tức và hiện transformer
      this.updateTransformer(room);

      this.konvaLayer?.batchDraw();
    }
  }

  private handleRoomClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity
  ): void {
    console.log(`[RoomHandler.handleRoomClick] Clicked room: ${room.identifier}, selectionEnabled: ${this.selectionEnabled}, isLocked: ${(room as any).locked}`);
    // Đảm bảo dữ liệu tính toán được cập nhật khi click
    if (!room.areaSquareMeters || !room.floorPerimeter || !room.wallPerimeter) {
      room.updateCalculatedData();
    }
    e.cancelBubble = true;

    if (!this.selectionEnabled) {
      return;
    }

    if (this.roomClusterMode) {
      this._handleRoomClusterClick(room);
      return;
    }
    let isCtrlPressed = false;
    // Xử lý Ctrl + click để select room (giống như drag selection)
    if (e.evt) {
      isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;
    }

    // console.log("walls of the room")
    // room.wallEntities.forEach(wall => {
    //   const { startPoint, endPoint, center, transform } = wall;
    //   const array: number[] = transform.toArray()
    //   console.log(startPoint, endPoint, center, array)
    // })
    if (isCtrlPressed) {
      // Ctrl + click: toggle room vào selectedRoomsForMerge (giống như drag selection)
      this.eventBus?.emit('room-ctrl-click', {
        roomId: room.identifier,
        roomData: convertEntityToJson(room)
      });
      return;
    }

    // If clicking on already selected room (and it's the only one selected), do nothing
    // Transformer should remain visible
    if (this.selectedIds.has(room.identifier) && this.selectedIds.size === 1) {
      return;
    }

    if (this.selectedIds.has(room.identifier)) {
      this.selectedIds.delete(room.identifier);
      this.destroyTransformer();
      this.clearRotationControl(room.identifier);
      this._setNodesInteractive(room, false);
    } else {
      // Hide nodes of currently selected rooms (before clearing)
      this.selectedIds.forEach(id => {
        const r = this.getEntity(id);
        if (r) this._setNodesInteractive(r, false);
      });

      // Clear selection của handler này trước
      this.selectedIds.clear();
      this.selectedIds.add(room.identifier);
      // Show nodes for new room if not locked
      if (!(room as any).locked) {
        this._setNodesInteractive(room, true);
      }
      this.clearRotationControl(room.identifier);

      // Emit event để clear selection của tất cả handlers khác
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });

      // Emit unified entity-selected event
      const roomData = convertEntityToJson(room);
      this.eventBus?.emit('entity-selected', {
        entityId: room.identifier,
        entityData: roomData,
        category: room.category,
        parentEntity: null, // Room không có parent entity
      });

      this.updateTransformer(room);
    }
    // Comment out debug logs
    // console.log("room clicked:", room);
    // room.wallEntities.forEach(wall=>{
    //   console.log(wall.transform)
    // })
    this.eventBus?.emit('room-clicked', {
      roomId: room.identifier,
      roomData: convertEntityToJson(room)
    });
  }

  /**
   * Handle double click event
   * Emit entity-double-clicked event but keep transformer (don't clear selection)
   */
  private handleRoomDoubleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomEntity
  ): void {
    e.cancelBubble = true;

    // Emit entity-double-clicked event with entity info
    // But don't change selection state or clear transformer
    const roomData = convertEntityToJson(room);
    this.eventBus?.emit('entity-double-clicked', {
      entityId: room.identifier,
      entityData: roomData,
      category: room.category,
      parentEntity: null, // Room không có parent entity
    });
  }

  private handleRoomDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomEntity
  ): void {
    const isMergedRoom = room.attributes?.isMergedRoom === true;

    if (!this.selectionEnabled) {
      e.evt.preventDefault();
      return;
    }

    if (this.roomClusterMode && !isMergedRoom) {
      e.evt.preventDefault();
      e.cancelBubble = true;
      const group = e.target as Konva.Group;
      if (group) {
        group.position({ x: 0, y: 0 });
      }
      return;
    }

    // [DRAG DIRECTION] Save initial position
    const group = e.target as Konva.Group;
    const initialPos = group.position();
    this.roomDragStartPosition.set(room.identifier, { x: initialPos.x, y: initialPos.y });
    this.roomDragDirectionX.set(room.identifier, null); // Reset direction X
    this.roomDragDirectionY.set(room.identifier, null); // Reset direction Y

    // [COMMAND PATTERN] Capture Start State
    const childrenAttrs = group.getChildren().map(child => child.toObject().attrs);

    this.backupState = {
      entity: {
        position: room.center, // Room uses center/position logic
        rotation: room.rotation || 0,
        // Clone polygon for room state
        polygon: JSON.parse(JSON.stringify(room.polygon || [])),
        nodes: JSON.parse(JSON.stringify(room.nodes || [])),
        transform: room.transform ? room.transform.toArray() : undefined,
        walls: room.wallEntities.map(w => ({
          identifier: w.identifier,
          startPoint: { ...w.startPoint },
          endPoint: { ...w.endPoint },
          center: { ...w.center },
          length: w.length,
          transform: w.transform ? w.transform.toArray() : undefined,
          rotation: w.rotation
        }))
      },
      groupAttrs: group.toObject().attrs,
      childrenAttrs: childrenAttrs
    };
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

    // [SNAP INDICATOR] Show visual feedback khi drag room
    if (this.snapHandler.isActive() && room) {
      // Lấy position hiện tại của group (đã được snap bởi dragBoundFunc)
      const currentPos = group.position();

      const dirX = this.roomDragDirectionX.get(room.identifier) || 'left';
      const dirY = this.roomDragDirectionY.get(room.identifier) || 'up';

      const stage = group.getStage();
      const stageScale = stage ? stage.scaleX() : 1;
      const groupRect = group.getClientRect();
      const localWidth = groupRect.width / stageScale;
      const localHeight = groupRect.height / stageScale;

      let indicatorPos = { x: currentPos.x, y: currentPos.y };
      if (dirX === 'right') indicatorPos.x += localWidth;
      if (dirY === 'down') indicatorPos.y += localHeight;

      // Hiển thị indicator tại vị trí corner được snap
      this.showSnapIndicator(indicatorPos, 'grid');
    } else {
      this.hideSnapIndicator();
    }

    const konvaGroup = e.target as Konva.Group;
    this.applySnapToWallForGroup(konvaGroup, room?.identifier ?? '');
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

    // [SNAP INDICATOR] Hide snap indicator khi drag end
    this.hideSnapIndicator();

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
    this.applySnapToWallForGroup(konvaGroup, room?.identifier ?? '');
    konvaGroup.position({ x: 0, y: 0 });

    // Defensive check: ensure konvaGroup is a Konva.Group and has destroyChildren method
    if (konvaGroup && typeof konvaGroup.destroyChildren === 'function') {
      konvaGroup.destroyChildren();
    }

    room.group = konvaGroup;
    room.render(this.scale, true);
    this.setupRoomEventHandlers(konvaGroup, room);

    // Restore node visibility if room is selected
    if (this.selectedIds.has(room.identifier)) {
      this._setNodesInteractive(room, true);
    }

    this.konvaLayer?.batchDraw();
    this.transformer?.forceUpdate();

    // Cập nhật các dữ liệu tính toán sau khi drag room
    room.updateCalculatedData();

    // Log để test room drag
    const roomData = convertEntityToJson(room);
    // Convert walls to simple format for easier processing
    const wallsData = walls && walls.length > 0
      ? walls.map(wall => ({
        id: wall.identifier,
        type: wall.wallType || 'existing',
        startPoint: wall.startPoint,
        endPoint: wall.endPoint,
        center: wall.center,
        length: wall.length,
        thickness: wall.thickness,
        height: wall.height,
        rotation: wall.rotation,
        transform: wall.transform ? wall.transform.toArray() : [],
        scale: wall.scale,
        isScanData: wall.isScanData !== undefined ? wall.isScanData : false,
        isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
        parentRoomId: wall.parentIdentifier || room.identifier,
      }))
      : [];
    console.log('[handleRoomDragEnd] Room dragged:', {
      roomId: room.identifier,
      roomData: roomData,
      roomTransform: room.transform ? room.transform.toArray() : null,

      // wallsData: wallsData,
      // wallsCount: walls?.length || 0,
      // roomRotation: room.rotation,
      // wallEntities: room.wallEntities?.map(w => ({
      //   id: w.identifier,
      //   hasTransform: !!w.transform,
      //   transform: w.transform ? w.transform.toArray() : null
      // })) || []
    });

    // [COMMAND PATTERN]
    if (this.backupState) {
      this.createTransformCommand(room);
    }

    this.eventBus?.emit('room-dragged', {
      roomData: roomData,
      // wallsData: wallsData,
    });

    // Cập nhật danh sách phòng liền kề sau khi drag
    this.updateAdjacentRoomsList();

    // Trigger auto-dimension recalculation
    this.eventBus?.emit('auto-dimension-refresh');
  }

  /**
   * Apply snap to wall for room group.
   * Checks multiple points (center, edges, corners) to find the best snap.
   */
  public applySnapToWallForGroup(
    group: Konva.Group,
    roomId: string | null,
  ): void {
    // 1. Get Group Position (these act as translation deltas during drag)
    let groupX = group.x();
    let groupY = group.y();

    // 2. Lấy Bounding Box của toàn bộ Room Group dựa trên hệ toạ độ của parent (layer)
    const parentContainer = group.getParent();
    if (!parentContainer) return;

    const rect = group.getClientRect({ relativeTo: parentContainer });
    const wallThickness = 10;
    const halfThickness = (wallThickness / this.scale) / 2;

    const minX = rect.x;
    const maxX = rect.x + rect.width;
    const minY = rect.y;
    const maxY = rect.y + rect.height;
    const midX = rect.x + rect.width / 2;
    const midY = rect.y + rect.height / 2;

    // 3. Define Probe Points trực tiếp từ tọa độ Bounding Box của parent
    const points = [
      { x: minX + halfThickness, y: midY },       // Left Mid
      { x: maxX - halfThickness, y: midY },       // Right Mid
      { x: midX, y: minY + halfThickness },       // Top Mid
      { x: midX, y: maxY - halfThickness },       // Bottom Mid
      { x: minX + halfThickness, y: minY + halfThickness },       // Top-Left
      { x: maxX - halfThickness, y: minY + halfThickness },       // Top-Right
      { x: maxX - halfThickness, y: maxY - halfThickness },       // Bottom-Right
      { x: minX + halfThickness, y: maxY - halfThickness }        // Bottom-Left
    ];
    const pointsToCheckInside = [
      { x: minX, y: midY },       // Left Mid
      { x: maxX, y: midY },       // Right Mid
      { x: midX, y: minY },       // Top Mid
      { x: midX, y: maxY },       // Bottom Mid
    ];

    // 4. Find Best Snap
    let bestSnapPoint: { x: number, y: number } | null = null;
    let minDiff = Infinity;
    let bestDelta = { x: 0, y: 0 };
    let snapType = 'none'; // 'corner' or 'wall

    for (let i = 0; i < points.length; i++) {
      const probeX = points[i].x;
      const probeY = points[i].y;

      // Check Corner Snap FIRST (High Priority)
      const cornerSnap = this.findNearestCornerSnapPoint(probeX, probeY, roomId);
      if (cornerSnap) {
        const dx = cornerSnap.x - probeX;
        const dy = cornerSnap.y - probeY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < minDiff || snapType === 'wall') {
          if (snapType !== 'corner' || dist < minDiff) {
            minDiff = dist;
            bestSnapPoint = cornerSnap;
            bestDelta = { x: dx, y: dy };
            snapType = 'corner';
          }
        }
      }

      // Check Wall Snap
      if (snapType !== 'corner') {
        if (i > 4) {
          let wallSnap = this.findNearestWallSnapPoint(probeX, probeY, roomId, { x: rect.x, y: rect.y, width: rect.width, height: rect.height });
          if (wallSnap) {
            const dx = wallSnap.x - probeX;
            const dy = wallSnap.y - probeY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < minDiff) {
              minDiff = dist;
              bestSnapPoint = wallSnap;
              bestDelta = { x: dx, y: dy };
              snapType = 'wall';
            }
          }
        }
      }
    }

    // 5. Apply Best Snap Delta
    if (bestSnapPoint) {
      // Room không nên tự động xoay khi dính lên tường, vì có thể làm hỏng toạ độ transform polygon.
      // Chỉ dịch chuyển position dựa trên bestDelta.
      group.position({
        x: groupX + bestDelta.x,
        y: groupY + bestDelta.y
      });
      group.getLayer()?.batchDraw();
    }
  }

  /**
   * Find nearest corner (vertex) snap point.
   */
  protected findNearestCornerSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null,
  ): { x: number; y: number } | null {
    const rooms = this.entities.items;
    if (!rooms || rooms.length === 0) return null;

    let minDistance = 0.3; // Threshold
    let snapPoint = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier === roomId) continue; // Bỏ qua phòng hiện tại
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;
      const transformData = roomEntity.transform;
      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );

      let wallThickness = 10;
      if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
        wallThickness = roomEntity.wallEntities[0].height || roomEntity.wallEntities[0].thickness || 10;
      }

      for (let i = 0; i < transformedPolygon.length; i++) {
        const vertex = transformedPolygon[i];
        const prevVertex = transformedPolygon[(i - 1 + transformedPolygon.length) % transformedPolygon.length];
        const nextVertex = transformedPolygon[(i + 1) % transformedPolygon.length];

        const wall1Dx = vertex.x - prevVertex.x;
        const wall1Dy = vertex.y - prevVertex.y;
        const wall1Length = Math.sqrt(wall1Dx * wall1Dx + wall1Dy * wall1Dy);

        const wall2Dx = nextVertex.x - vertex.x;
        const wall2Dy = nextVertex.y - vertex.y;
        const wall2Length = Math.sqrt(wall2Dx * wall2Dx + wall2Dy * wall2Dy);

        if (wall1Length > 0 && wall2Length > 0) {
          const wall1NormX = wall1Dx / wall1Length;
          const wall1NormY = wall1Dy / wall1Length;
          const wall2NormX = wall2Dx / wall2Length;
          const wall2NormY = wall2Dy / wall2Length;

          const perp1X = -wall1NormY;
          const perp1Y = wall1NormX;
          const perp2X = -wall2NormY;
          const perp2Y = wall2NormX;

          const avgPerpX = (perp1X + perp2X) / 2;
          const avgPerpY = (perp1Y + perp2Y) / 2;
          const avgPerpLength = Math.sqrt(avgPerpX * avgPerpX + avgPerpY * avgPerpY);

          if (avgPerpLength > 0) {
            let innerCorner = {
              x: vertex.x,
              y: vertex.y
            };

            const dx = innerCorner.x - pointX;
            const dy = innerCorner.y - pointY;
            const cornerDist = Math.sqrt(dx * dx + dy * dy);

            if (cornerDist < minDistance) {
              minDistance = cornerDist;
              snapPoint = innerCorner;
            }
          }
        }
      }
    }
    return snapPoint;
  }

  /**
   * Tìm điểm snap gần nhất trên wall
   */
  protected findNearestWallSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null,
    rectPosition: { x: number; y: number, width: number, height: number }
  ): { x: number; y: number; rotation: number } | null {
    const rooms = this.entities.items;
    if (!rooms || rooms.length === 0) return null;

    let minDistance = 0.3;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier === roomId) continue; // Bỏ qua phòng hiện tại
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;
      const transformData = roomEntity.transform;

      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );

      let wallThickness = 10;
      if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
        wallThickness = roomEntity.wallEntities[0].height || roomEntity.wallEntities[0].thickness || 10;
      }

      for (let i = 0; i < transformedPolygon.length; i++) {
        const startPoint = transformedPolygon[i];
        const endPoint = transformedPolygon[(i + 1) % transformedPolygon.length];

        const result = MathUtils.pointToLineSegmentDistance(
          pointX,
          pointY,
          startPoint.x,
          startPoint.y,
          endPoint.x,
          endPoint.y
        );
        console.log("[DEBUG] DISTANCE: ", result.distance)
        if (result.distance < minDistance) {
          minDistance = result.distance;
          let dx = endPoint.x - startPoint.x;
          let dy = endPoint.y - startPoint.y;
          if (roomEntity.isScanData) {
            dx = -endPoint.x + startPoint.x;
            dy = -endPoint.y + startPoint.y;
          }
          const wallAngle = Math.atan2(dy, dx) * (180 / Math.PI);

          const wallLength = Math.sqrt(dx * dx + dy * dy);
          if (wallLength > 0) {
            let innerEdge = {
              x: result.point.x,
              y: result.point.y
            };

            snapPoint = {
              x: innerEdge.x,
              y: innerEdge.y,
              rotation: wallAngle,
            };
          } else {
            snapPoint = {
              x: result.point.x,
              y: result.point.y,
              rotation: wallAngle,
            };
          }
        }
      }
    }

    return snapPoint;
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
      roomData: convertEntityToJson(room),
    });
  }
  private updateTransformer(room: RoomEntity): void {
    const walls = room.wallEntities;
    // console.log("[DEBUG] walls before updated:", walls);
    console.log(`[RoomHandler.updateTransformer] Called for room: ${room.identifier}, locked: ${(room as any).locked}`);
    if (this.roomClusterMode) {
      this.destroyTransformer();
      return;
    }

    this.destroyTransformer();

    this.destroyTransformer();

    // Determine lock state
    const isLocked = (room as any).locked;
    if (isLocked) {
      console.log(`[RoomHandler.updateTransformer] Room is locked, showing locked transformer (no anchors).`);
    }

    if (!room.group) {
      console.warn('[RoomHandler.updateTransformer] Room group not found');
      return;
    }

    (room.group as any)._initialRotation = room.group.rotation() || 0;

    console.log('[RoomHandler.updateTransformer] Creating new Transformer');

    // Capture snapHandler reference for use in anchorDragBoundFunc (where 'this' context is different)
    const snapHandler = this.snapHandler;

    this.transformer = new Konva.Transformer({
      nodes: [room.group],
      keepRatio: false,
      borderDash: [3, 3],
      borderStroke: '#00D9FF',
      borderStrokeWidth: 2,
      rotateEnabled: false, // Tắt rotation cho room (transform vẫn có thể quay được nhưng không có UI)
      centeredScaling: false,
      resizeEnabled: !isLocked,
      padding: 0,
      ignoreStroke: true,
      enabledAnchors: ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left', 'bottom-center', 'bottom-right'],
      anchorSize: 10,
      anchorFill: '#00D9FF',
      anchorStroke: '#FFFFFF',
      anchorStrokeWidth: 2,
      // Snap transformer anchors to grid when resizing
      anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
        // Only apply snap if snap is active
        if (!snapHandler.canSnap()) {
          return newAbsPos;
        }

        const stage = room.group?.getStage();
        const snapHelper = snapHandler.getSnapHelper();

        if (stage && snapHelper) {
          return snapHelper.applySnapWithStageTransform(
            newAbsPos,
            stage,
            'room'
          );
        }

        // Fallback to basic snap if stage isn't available
        return snapHandler.applySnap(newAbsPos, 'room');
      },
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
      // The original scale of Text label is (1 / this.scale, -1 / this.scale)
      const textNodes = room.group.find('Text');
      textNodes.forEach((textNode) => {
        textNode.scale({
          x: (1 / this.scale) / scaleX,
          y: (-1 / this.scale) / scaleY
        });
      });
    });
    // Capture START state when transform starts
    room.group.on('transformstart', () => {
      const groupAttrs = room.group ? room.group.toObject().attrs : {};
      const childrenAttrs = room.group ? room.group.getChildren().map(c => c.toObject().attrs) : [];

      this.backupState = {
        entity: {
          position: { x: room.center.x, y: room.center.y },
          rotation: room.rotation || 0,
          dimensions: { width: 0, height: 0 },
          polygon: JSON.parse(JSON.stringify(room.polygon)),
          nodes: JSON.parse(JSON.stringify(room.nodes)),
          transform: room.transform ? room.transform.toArray() : undefined
        },
        groupAttrs: groupAttrs,
        childrenAttrs: childrenAttrs
      };
    });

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




  private handleRoomResizeEnd(
    e: Konva.KonvaEventObject<Event>,
    room: RoomEntity
  ): void {
    const konvaGroup = e.target as Konva.Group;
    if (!konvaGroup || !room.group || konvaGroup !== room.group) {
      return;
    }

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

      const currentTransformData = MathUtils.extractTransformData(room.transform.toArray());
      const newTotalRotation = currentTransformData.rotation + rotationDelta;

      const rad = (newTotalRotation * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const oldTransform = room.transform;
      const newTransform = this.updateRoomTransform(room, newCenter, rotationDelta);
      const newLocalPolygon: Point2D[] = newWorldPoints.map((p) => {
        return MathUtils.applyInverseTransform(p, newTransform);
      });

      room.setPolygon(newLocalPolygon, true, oldTransform, newTransform);
      this.resetKonvaTransforms(konvaGroup, room);
      konvaGroup.destroyChildren();

      room.group = konvaGroup;
      const drawWalls = true;
      room.render(this.scale, drawWalls);
      this.setupRoomEventHandlers(konvaGroup, room);

      if (this.selectedIds.has(room.identifier)) {
        this.updateTransformer(room);
        this._setNodesInteractive(room, true);
      }
      this.konvaLayer?.batchDraw();

      // Cập nhật lại các dữ liệu tính toán sau khi resize (đã được gọi trong setPolygon, nhưng đảm bảo)
      room.updateCalculatedData();

      // [COMMAND PATTERN] Create Command after finish
      if (this.backupState) {
        this.createTransformCommand(room);
      }


      // Convert walls to full format
      const wallsData = room.wallEntities && room.wallEntities.length > 0
        ? room.wallEntities.map(wall => ({
          id: wall.identifier,
          startPoint: wall.startPoint,
          endPoint: wall.endPoint,
          center: wall.center,
          length: wall.length,
          thickness: wall.thickness,
          height: wall.height,
          rotation: wall.rotation,
          transform: wall.transform ? wall.transform.toArray() : [],
          scale: wall.scale,
          isScanData: wall.isScanData !== undefined ? wall.isScanData : false,
          isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
          parentRoomId: wall.parentIdentifier || room.identifier,
        }))
        : [];
      console.log("[DEBUG] handleRoomResizeEnd5", wallsData);
      // Emit event
      const serializedPolygon = room.polygon.map(p => ({ x: p.x, y: p.y }));
      this.eventBus?.emit('room-resized', {
        roomId: room.identifier,
        newPolygon: serializedPolygon,
        newCenter: { x: newCenter.x, y: newCenter.y },
        newTransform: room.transform ? room.transform.toArray() : [],
        data: convertEntityToJson(room),
        // Thêm các dữ liệu tính toán vào event
        walls: wallsData,
        wallsCount: wallsData.length,
        perimeter: room.floorPerimeter,
        wallPerimeter: room.wallPerimeter,
        area: room.areaSquareMeters,
        edgeLengths: room.edgeLengths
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
      // Hide nodes for all selected rooms
      this.selectedIds.forEach(id => {
        const room = this.getEntity(id);
        if (room) {
          this._setNodesInteractive(room, false);
        }
      });
      this.selectedIds.clear();
      this._updateRoomsTransformEnabled(false);
    } else {
      this.clearRoomClusterSelection();
      this._updateRoomsTransformEnabled(true);
    }

    this._reRenderAllRooms();
  }

  public refreshTransformer(): void {
    console.log('[RoomHandler] refreshTransformer called. SelectedIds:', Array.from(this.selectedIds));

    // Check if any selected room is locked
    const isAnyLocked = Array.from(this.selectedIds).some(id => {
      const entity = this.getEntity(id);
      console.log(`[RoomHandler] Checking lock for ${id}:`, entity ? (entity as any).locked : 'Entity not found');
      return entity && (entity as any).locked;
    });

    console.log('[RoomHandler] isAnyLocked:', isAnyLocked);

    if (isAnyLocked) {
      // Don't destroy, just let it proceed to updateTransformer which handles the visual state
      console.log('[RoomHandler] Locked rooms selected, updating transformer to locked state');
    }

    if (this.selectedIds.size === 1) {
      const roomId = this.selectedIds.values().next().value;
      if (roomId) {
        const room = this.getEntity(roomId);
        if (room) {
          this.updateTransformer(room);
        }
      }
    }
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

  /**
   * Tính toán và chuẩn bị dữ liệu cho việc merge phòng (không thực thi thay đổi UI)
   * @returns { sourceRooms, mergedRoom } hoặc null nếu không hợp lệ
   */
  public prepareMergedRoomData(): { sourceRooms: RoomEntity[], mergedRoom: RoomEntity } | null {
    if (!this.cachedPolygonCorners || this.cachedPolygonCorners.length < 3) {
      console.warn('[RoomCluster] Cannot prepare merge: cachedPolygonCorners is invalid');
      return null;
    }

    if (this.selectedRooms.size === 0 || !this.firstSelectedRoomId) {
      console.warn('[RoomCluster] Cannot prepare merge: no rooms selected');
      return null;
    }

    // Kiểm tra số lượng phòng: chỉ cho phép merge đúng 2 phòng
    if (this.selectedRooms.size < 2) {
      console.warn('[RoomCluster] Cannot prepare merge: need at least 2 rooms');
      this.eventBus?.emit('room-merge-failed', {
        reason: 'not_enough_rooms',
        message: 'Cần chọn ít nhất 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }

    if (this.selectedRooms.size > 2) {
      console.warn('[RoomCluster] Cannot prepare merge: only 2 rooms allowed for merge');
      this.eventBus?.emit('room-merge-failed', {
        reason: 'too_many_rooms',
        message: 'Chỉ được chọn 2 phòng để merge',
        timestamp: Date.now(),
      });
      return null;
    }

    const firstRoom = this.selectedRooms.get(this.firstSelectedRoomId);
    if (!firstRoom) return null;

    // Kiểm tra các phòng có liên kết với nhau không (adjacent)
    const roomArray = Array.from(this.selectedRooms.values());
    const roomPolygons: Point2D[][] = [];

    for (const room of roomArray) {
      const polygon = room.getPolygonPoints();
      if (polygon && polygon.length >= 3) {
        roomPolygons.push(polygon);
      }
    }

    let allAdjacent = true;
    if (roomPolygons.length >= 2) {
      const adjacencyMatrix: boolean[][] = [];
      for (let i = 0; i < roomPolygons.length; i++) {
        adjacencyMatrix[i] = [];
        for (let j = 0; j < roomPolygons.length; j++) {
          if (i === j) adjacencyMatrix[i][j] = true;
          else {
            adjacencyMatrix[i][j] = MathUtils.arePolygonsAdjacent(
              roomPolygons[i],
              roomPolygons[j],
              this.ADJACENCY_THRESHOLD
            );
          }
        }
      }

      const visited: boolean[] = new Array(roomPolygons.length).fill(false);
      const queue: number[] = [0];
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
      allAdjacent = visited.every(v => v === true);
    }

    if (!allAdjacent) {
      this.eventBus?.emit('room-merge-failed', {
        reason: 'rooms_not_adjacent',
        message: 'Các phòng không thể được nối lại. Vui lòng kiểm tra phòng bạn đã chọn.',
        timestamp: Date.now(),
      });
      return null;
    }

    // Tạo mergedRoom mới từ firstRoom (copy constructor)
    const mergedRoom = new RoomEntity(firstRoom);
    mergedRoom.isScanData = false;
    mergedRoom.setPolygon([...this.cachedPolygonCorners], false, mergedRoom.transform, mergedRoom.transform);

    // Metadata & Attributes setup
    if (!mergedRoom.attributes) mergedRoom.attributes = {};
    if (firstRoom.attributes) {
      mergedRoom.attributes.id = firstRoom.attributes.id || firstRoom.id;
      mergedRoom.attributes.key = firstRoom.attributes.key;
      mergedRoom.attributes.name_en = firstRoom.attributes.name_en || firstRoom.name;
      mergedRoom.attributes.name_ja = firstRoom.attributes.name_ja || firstRoom.name;
      mergedRoom.attributes.background_color = firstRoom.attributes.background_color || firstRoom.backgroundColor;
      mergedRoom.attributes.wall_color = firstRoom.attributes.wall_color || firstRoom.wallColor;
      mergedRoom.attributes.file_url = firstRoom.attributes.file_url || firstRoom.imagePath;
      if (firstRoom.attributes.category) mergedRoom.attributes.category = firstRoom.attributes.category;
    }

    mergedRoom.id = firstRoom.id;
    mergedRoom.name = firstRoom.attributes?.name_ja || firstRoom.attributes?.name_en || firstRoom.name;

    let firstRoomBgColor = firstRoom.attributes?.background_color || firstRoom.backgroundColor;
    if (firstRoomBgColor === '#b3e5fc') {
      firstRoomBgColor = firstRoom.attributes?.background_color || '#E8E8E8';
    }
    mergedRoom.backgroundColor = firstRoomBgColor || '#E8E8E8';
    mergedRoom.attributes.background_color = mergedRoom.backgroundColor;

    const firstRoomWallColor = firstRoom.attributes?.wall_color || firstRoom.wallColor;
    mergedRoom.wallColor = firstRoomWallColor || '#B4B4B4';
    mergedRoom.attributes.wall_color = mergedRoom.wallColor;
    mergedRoom.imagePath = firstRoom.attributes?.file_url || firstRoom.imagePath;

    const mergedRoomIds = Array.from(this.selectedRooms.keys());
    mergedRoom.attributes.mergedFromRooms = mergedRoomIds;



    return { sourceRooms: roomArray, mergedRoom };
  }

  /**
   * Thực hiện merge phòng sử dụng Command Pattern
   */
  public createMergedRoom(): RoomEntity | null {
    const mergeData = this.prepareMergedRoomData();
    if (!mergeData) return null;

    const { sourceRooms, mergedRoom } = mergeData;

    // Khởi tạo và thực thi command
    const invoker = Invoker.getInstance();
    const command = new MergeRoomsCommand(this, sourceRooms, mergedRoom);
    invoker.setCommand(command);
    invoker.executeCommand();

    // ============================================================================
    // Emit các sự kiện Metadata (Case2, room-merged)
    // ============================================================================
    const allJsonRooms = sourceRooms.filter(room => room.isScanData);

    if (allJsonRooms.length === sourceRooms.length && allJsonRooms.length > 0) {
      // Case2: Merge JSON rooms -> Output item
      mergedRoom.attributes.mergeCase = 'case2';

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
            sourceIds: sourceRooms.map(r => r.identifier),
            mergedId: mergedRoom.identifier,
          },
        };

        this.eventBus?.emit('room-merged-output', {
          case: 'case2',
          mergedRoomId: mergedRoom.identifier,
          sourceRoomIds: sourceRooms.map(r => r.identifier),
          outputItem,
          timestamp: Date.now(),
        });

        this.eventBus?.emit('room-merged', {
          case: 'case2',
          roomData: mergedRoomItem,
          oldRoomData: oldRoomItems,
        });
      }
    } else {
      // Merge non-JSON rooms
      const mergedRoomItem = convertEntityToJson(mergedRoom);
      const oldRoomItems = sourceRooms
        .map(room => convertEntityToJson(room))
        .filter((item): item is NewFormatItem => item !== undefined);

      if (mergedRoomItem && oldRoomItems.length > 0) {
        this.eventBus?.emit('room-merged', {
          case: 'case2',
          roomData: mergedRoomItem,
          oldRoomData: oldRoomItems,
        });
      }
    }

    // Dọn dẹp trạng thái Selection sau khi merge thành công
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;

    this._destroyPreviewShape();

    return mergedRoom;
  }

  // ============================================================================
  // Room Split (ngược với Merge)
  // ============================================================================

  /**
   * Chuẩn bị dữ liệu để split phòng (tính toán, không thay đổi UI)
   * Yêu cầu đúng 2 phòng selected và phải có phần chồng nhau (overlap)
   */
  public prepareSplitRoomData(): { sourceRooms: RoomEntity[], resultRooms: RoomEntity[] } | null {
    // Validate
    const roomArray = Array.from(this.selectedRooms.values());
    if (roomArray.length < 2) {
      console.warn('[RoomSplit] Cannot prepare split: need at least 2 rooms, got', roomArray.length);
      this.eventBus?.emit('room-split-failed', {
        reason: 'invalid_room_count',
        message: 'Cần ít nhất 2 phòng để split',
        timestamp: Date.now(),
      });
      return null;
    }

    // The last room is assumed to be the new drawing that cuts into the others
    const newRoom = roomArray[roomArray.length - 1];
    const oldRooms = roomArray.slice(0, roomArray.length - 1);
    const poly2 = newRoom.getPolygonPoints() ?? newRoom.polygon;

    if (!poly2 || poly2.length < 3) {
      console.warn('[RoomSplit] Cannot prepare split: new room polygon invalid');
      return null;
    }

    const resultRooms: RoomEntity[] = [];
    const validPolygons: { polygon: Point2D[], sourceRoom: RoomEntity, splitFromRoomId: string, label: string }[] = [];
    let hasAnyOverlap = false;

    // The new room itself always survives entirely intact
    validPolygons.push({ polygon: poly2, sourceRoom: newRoom, splitFromRoomId: newRoom.identifier, label: 'new_room' });

    // Cut every old room with the new room
    for (const oldRoom of oldRooms) {
      const poly1 = oldRoom.getPolygonPoints() ?? oldRoom.polygon;
      if (!poly1 || poly1.length < 3) continue;

      const splitResult = MathUtils.splitPolygons(poly1, poly2, this.ADJACENCY_THRESHOLD);
      if (splitResult.intersection && splitResult.intersection.length >= 3) {
        hasAnyOverlap = true;
      }

      if (splitResult.difference1.length >= 3) {
        // The old room gets its remaining difference area
        validPolygons.push({ polygon: splitResult.difference1, sourceRoom: oldRoom, splitFromRoomId: oldRoom.identifier, label: 'difference1' });
      }
    }

    if (!hasAnyOverlap) {
      console.warn('[RoomSplit] Cannot split: no intersection found between rooms');
      this.eventBus?.emit('room-split-failed', {
        reason: 'no_overlap',
        message: 'Không có phần chồng nhau để split',
        timestamp: Date.now(),
      });
      return null;
    }

    for (const { polygon, sourceRoom, splitFromRoomId, label } of validPolygons) {
      const resultRoom = new RoomEntity(sourceRoom);
      resultRoom.isScanData = false;
      resultRoom.setPolygon([...polygon], false, resultRoom.transform, resultRoom.transform);

      // Copy attributes from source room
      if (!resultRoom.attributes) resultRoom.attributes = {};
      if (sourceRoom.attributes) {
        resultRoom.attributes.id = sourceRoom.attributes.id || sourceRoom.id;
        resultRoom.attributes.key = sourceRoom.attributes.key;
        resultRoom.attributes.name_en = sourceRoom.attributes.name_en || sourceRoom.name;
        resultRoom.attributes.name_ja = sourceRoom.attributes.name_ja || sourceRoom.name;
        resultRoom.attributes.background_color = sourceRoom.attributes.background_color || sourceRoom.backgroundColor;
        resultRoom.attributes.wall_color = sourceRoom.attributes.wall_color || sourceRoom.wallColor;
        resultRoom.attributes.file_url = sourceRoom.attributes.file_url || sourceRoom.imagePath;
        if (sourceRoom.attributes.category) resultRoom.attributes.category = sourceRoom.attributes.category;
      }

      resultRoom.id = sourceRoom.id;
      resultRoom.name = sourceRoom.attributes?.name_ja || sourceRoom.attributes?.name_en || sourceRoom.name;

      let bgColor = sourceRoom.attributes?.background_color || sourceRoom.backgroundColor;
      if (bgColor === '#b3e5fc') {
        bgColor = sourceRoom.attributes?.background_color || '#E8E8E8';
      }
      resultRoom.backgroundColor = bgColor || '#E8E8E8';
      resultRoom.attributes.background_color = resultRoom.backgroundColor;

      const wallColor = sourceRoom.attributes?.wall_color || sourceRoom.wallColor;
      resultRoom.wallColor = wallColor || '#B4B4B4';
      resultRoom.attributes.wall_color = resultRoom.wallColor;
      resultRoom.imagePath = sourceRoom.attributes?.file_url || sourceRoom.imagePath;

      resultRoom.attributes.isSplitRoom = true;
      resultRoom.attributes.splitPart = label;
      resultRoom.attributes.splitFromRooms = [splitFromRoomId, newRoom.identifier];

      resultRooms.push(resultRoom);
    }

    if (resultRooms.length === 0) {
      console.warn('[RoomSplit] No valid result rooms generated');
      return null;
    }

    console.log('[RoomSplit] Prepared split data:', {
      sourceRoomCount: roomArray.length,
      resultRoomCount: resultRooms.length,
      hasOverlap: hasAnyOverlap
    });

    return { sourceRooms: roomArray, resultRooms };
  }

  /**
   * Thực hiện split phòng sử dụng Command Pattern
   */
  public createSplitRooms(): RoomEntity[] | null {
    const splitData = this.prepareSplitRoomData();
    if (!splitData) return null;

    const { sourceRooms, resultRooms } = splitData;

    // Khởi tạo và thực thi command
    const invoker = Invoker.getInstance();
    const command = new SplitRoomsCommand(this, sourceRooms, resultRooms);
    invoker.setCommand(command);
    invoker.executeCommand();

    // Emit events
    const resultRoomItems = resultRooms
      .map(room => convertEntityToJson(room))
      .filter((item): item is NewFormatItem => item !== undefined);
    const oldRoomItems = sourceRooms
      .map(room => convertEntityToJson(room))
      .filter((item): item is NewFormatItem => item !== undefined);

    if (resultRoomItems.length > 0 && oldRoomItems.length > 0) {
      this.eventBus?.emit('room-split', {
        resultRoomData: resultRoomItems,
        oldRoomData: oldRoomItems,
        resultCount: resultRooms.length,
        timestamp: Date.now(),
      });
    }

    // Cleanup selection state
    this.selectedRooms.clear();
    this.selectedRoomGroups.clear();
    this.firstSelectedRoomId = null;
    this.selectedRoomCluster.clear();
    this.cachedPolygonCorners = null;

    this._destroyPreviewShape();

    return resultRooms;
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
    return roomDuplicateService.duplicateJsonRoom(
      roomId,
      this.entities,
      this.scale,
      this.eventBus!,
      (room) => this.render(room),
      (group, room) => this.setupRoomEventHandlers(group, room),
      this.konvaLayer || null,
      this.floorPlan
    );
  }

  /**
   * Duplicate bất kỳ phòng nào (không chỉ JSON rooms)
   * Method này có thể duplicate cả JSON rooms và non-JSON rooms
   * @param roomId - ID của phòng cần duplicate
   * @returns RoomEntity mới đã được duplicate hoặc null nếu thất bại
   */
  public duplicateRoom(roomId: string): RoomEntity | null {
    return roomDuplicateService.duplicateRoom(
      roomId,
      this.entities,
      this.scale,
      (room) => this.render(room),
      (group, room) => this.setupRoomEventHandlers(group, room),
      this.konvaLayer || null,
      this.floorPlan
    );
  }

  public createDuplicateRoom(roomId: string): RoomEntity | null {
    const room = this.entities.getByIdentifier(roomId);
    if (!room) return null;
    return roomDuplicateService.createDuplicateRoom(room);
  }

  public createDuplicateJsonRoom(roomId: string): RoomEntity | null {
    const room = this.entities.getByIdentifier(roomId);
    if (!room) return null;
    return roomDuplicateService.createDuplicateJsonRoom(room);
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
        sourceIds: mergedRoom.attributes?.mergedFromRooms || Array.from(this.selectedRooms.keys()),
        mergedId: mergedRoom.identifier,
      },
    };

    return {
      mergedRoom,
      oldRooms: allJsonRooms,
      outputItem,
    };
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

      // Convert rooms to JSON format
      const newRoomItem = convertEntityToJson(newRoom);
      const oldRoomItems = oldRooms.map(room => convertEntityToJson(room)).filter((item): item is NewFormatItem => item !== undefined);

      // Emit event
      this.eventBus?.emit('room-oversize-detected', {
        case: 'case3',
        newRoomId: newRoom.identifier,
        newRoom: newRoomItem,
        oldRooms: oldRoomItems,
        newArea,
        oldTotalArea,
        oldBboxArea,
        isOversizeByArea,
        isOversizeByBbox,
        timestamp: Date.now(),
      });

      // Emit event với format nhất quán cho merge cases (gộp tất cả cases vào 1 event)
      if (newRoomItem && oldRoomItems.length > 0) {
        this.eventBus?.emit('room-merged', {
          case: 'case3', // Oversize detected
          roomData: newRoomItem, // Phòng mới (oversize)
          oldRoomData: oldRoomItems, // Array chứa các phòng cũ
        });
      }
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
  public deleteRoomWithIdChange(roomId: string, newId?: string): void {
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
      this.floorPlan.deleteEntity(room);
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
    this.eventBus?.emit('room-deleted', {
      oldId: oldId,
      newId: newId || null, // Nếu có newId thì đây là ID mới, nếu không thì room đã bị xóa hoàn toàn
      roomData: oldData,
      timestamp: Date.now(),
    });

    console.log('[RoomHandler] Room deleted with ID change:', {
      oldId,
      newId: newId || 'deleted',
      hasRoomData: !!oldData,
    });

    // Nếu room đang được chọn, clear selection
    if (this.selectedIds.has(roomId)) {
      this.selectedIds.delete(roomId);
      this.destroyTransformer();
    }
  }
  public removeRoom(roomId: string): void {
    const room = this.entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomHandler] Cannot remove: room not found', roomId);
      return;
    }

    const roomData = convertEntityToJson(room);

    // Remove room từ entities
    room.isRemoved = true;
    this.removedEntities.add(room);
    this.entities.remove(room);

    // Remove from FloorPlan
    if (this.floorPlan) {
      this.floorPlan.removeEntity(room);
    }

    const wallHandler = WallHandler.getInstance();
    room.wallEntities.map((wall: WallEntity) => {
      wallHandler.removeEntity(wall.identifier)
    });

    // Remove child entities (objects, fittings, stairs, etc.) from their specific handlers
    if (room.entities && room.entities.items.length > 0) {
      console.log(`[RoomHandler.removeRoom] Removing ${room.entities.items.length} child entities for room ${roomId}`);
      // Snapshot the list because we're about to clear the collection
      const childEntities = [...room.entities.items];
      // Clear first so room.entities is empty before we call removeEntity on handlers
      room.entities.clear();
      childEntities.forEach((childEntity: IEntity) => {
        this._removeChildEntityFromHandler(childEntity);
      });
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
      identifier: roomId,
      name: room.name,
      timestamp: Date.now(),
      roomData: roomData,
    });

    // Nếu room đang được chọn, clear selection
    if (this.selectedIds.has(roomId)) {
      this.selectedIds.delete(roomId);
      this.destroyTransformer();
    }
  }
  public deleteRoom(roomId: string): void {
    const room = this.entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomHandler] Cannot remove: room not found', roomId);
      return;
    }

    const roomData = convertEntityToJson(room);

    // Remove room từ entities
    this.entities.remove(room);

    // Remove from FloorPlan
    if (this.floorPlan) {
      this.floorPlan.deleteEntity(room);
    }

    const wallHandler = WallHandler.getInstance();
    room.wallEntities.map((wall: WallEntity) => {
      wallHandler.deleteEntity(wall.identifier)
    });

    // Remove child entities (objects, fittings, stairs, etc.) from their specific handlers
    if (room.entities && room.entities.items.length > 0) {
      console.log(`[RoomHandler.deleteRoom] Removing ${room.entities.items.length} child entities for room ${roomId}`);
      // Snapshot the list because we're about to clear the collection
      const childEntities = [...room.entities.items];
      // Clear first so room.entities is empty before we call deleteEntity on handlers
      room.entities.clear();
      childEntities.forEach((childEntity: IEntity) => {
        this._deleteChildEntityFromHandler(childEntity);
      });
    }

    if (room.group) {
      try {
        room.group.destroy();
        room.group = null;
      } catch (error) {
        console.error('[RoomHandler] Error destroying Konva group:', error);
      }
    }

    // Re-render the layer to reflect removal of all child entities
    this.konvaLayer?.batchDraw();

    // Emit event với thông tin ID thay đổi
    this.eventBus?.emit('room-deleted', {
      identifier: roomId,
      name: room.name,
      timestamp: Date.now(),
      roomData: roomData,
    });

    // Nếu room đang được chọn, clear selection
    if (this.selectedIds.has(roomId)) {
      this.selectedIds.delete(roomId);
      this.destroyTransformer();
    }
  }
  // ============================================================================
  // Undo / Redo Overrides
  // ============================================================================

  public createTransformCommand(entity: BaseEntity): void {
    if (!this.backupState) {
      return;
    }

    const room = entity as RoomEntity;
    const group = room.group as Konva.Group;

    // Capture End State
    const groupAttrs = group ? group.toObject().attrs : {};
    const childrenAttrs = group ? group.getChildren().map((c: any) => c.toObject().attrs) : [];

    const endState: State = {
      entity: {
        position: { x: (room as any).center?.x || 0, y: (room as any).center?.y || 0 }, // Adjust for room center/position
        rotation: room.rotation || 0,
        dimensions: {
          width: (room as any).width || 0,
          height: (room as any).height || 0,
          depth: (room as any).depth || 0
        },
        polygon: room.polygon ? JSON.parse(JSON.stringify(room.polygon)) : undefined,
        nodes: room.nodes ? JSON.parse(JSON.stringify(room.nodes)) : undefined,
        transform: room.transform ? room.transform.toArray() : undefined,
        walls: room.wallEntities.map(w => ({
          identifier: w.identifier,
          startPoint: { ...w.startPoint },
          endPoint: { ...w.endPoint },
          center: { ...w.center },
          length: w.length,
          transform: w.transform ? w.transform.toArray() : undefined,
          rotation: w.rotation
        }))
      },
      groupAttrs: groupAttrs,
      childrenAttrs: childrenAttrs
    };

    const command = new TransformEntityCommand(
      this as unknown as EntityHandler<BaseEntity>,
      entity,
      this.backupState,
      endState
    );
    Invoker.getInstance().addToHistory(command);

    // Reset backup state
    this.backupState = null;
  }



  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Kiểm tra tất cả rooms và log ra những room nào không có dữ liệu tính toán
   */
  public checkAllRoomsCalculatedData(): void {
    const rooms = this.entities.items;
    const roomsWithoutData: Array<{
      identifier: string;
      name: string;
      missingFloorPerimeter: boolean;
      missingWallPerimeter: boolean;
      missingEdgeLengths: boolean;
      wallsCount: number;
      polygonPointsCount: number;
    }> = [];

    console.log(`[RoomHandler.checkAllRoomsCalculatedData] Checking ${rooms.length} rooms...`);

    rooms.forEach((room) => {
      const missingFloorPerimeter = !room.floorPerimeter || room.floorPerimeter === 0;
      const missingWallPerimeter = !room.wallPerimeter || room.wallPerimeter === 0;
      const missingEdgeLengths = !room.edgeLengths || room.edgeLengths.length === 0;

      if (missingFloorPerimeter || missingWallPerimeter || missingEdgeLengths) {
        roomsWithoutData.push({
          identifier: room.identifier,
          name: room.name,
          missingFloorPerimeter,
          missingWallPerimeter,
          missingEdgeLengths,
          wallsCount: room.wallEntities?.length || 0,
          polygonPointsCount: room.polygon?.length || 0
        });
      }
    });

    if (roomsWithoutData.length > 0) {
      console.warn(`[RoomHandler.checkAllRoomsCalculatedData] Found ${roomsWithoutData.length} rooms without calculated data:`, roomsWithoutData);

      // Cập nhật lại dữ liệu cho các rooms thiếu
      roomsWithoutData.forEach((roomInfo) => {
        const room = this.entities.getByIdentifier(roomInfo.identifier);
        if (room) {
          console.log(`[RoomHandler.checkAllRoomsCalculatedData] Updating data for room: ${roomInfo.identifier}`);
          room.updateCalculatedData();
        }
      });
    } else {
      console.log(`[RoomHandler.checkAllRoomsCalculatedData] All ${rooms.length} rooms have calculated data!`);
    }

    // Log tổng hợp
    const roomsWithData = rooms.length - roomsWithoutData.length;
    console.log(`[RoomHandler.checkAllRoomsCalculatedData] Summary:`, {
      totalRooms: rooms.length,
      roomsWithData,
      roomsWithoutData: roomsWithoutData.length,
      percentage: ((roomsWithData / rooms.length) * 100).toFixed(2) + '%'
    });
  }

  /**
   * Get all walls from all room entities
   * Used for Auto Dimensioning
   */
  public getExternalWalls(): WallEntity[] {
    const walls: WallEntity[] = [];
    const rooms = this.entities.items;
    rooms.forEach(room => {
      if (room.wallEntities) {
        const externalWalls = room.wallEntities.filter(w => w.wallType === WallType.EXTERNAL);
        walls.push(...externalWalls);
      }
    });
    return walls;
  }

  public createNewPointForPolygon(point: Point2D, wallIdentifier: string, room: RoomEntity, updateWalls: boolean = true, pointIndex: number = -1) {
    const wall = room.wallEntities.find(w => w.identifier === wallIdentifier);

    if (!wall) return;
    if (!room.group) return;
    const transformData = this.captureTransformData(room.group, room);
    if (!transformData) return;
    const { scaleX, scaleY, rotation, rotationDelta, groupPos, roomShape } = transformData;

    let newWorldPoints = this.calculateTransformedPolygon(
      roomShape,
      scaleX,
      scaleY,
      rotation,
      groupPos
    );

    let minDistance = Infinity;
    const bbox = this.getPolygonBbox(newWorldPoints);
    const newCenter = {
      x: bbox.x + bbox.width / 2,
      y: bbox.y + bbox.height / 2,
    };
    const oldTransform = room.transform;
    const newTransform = this.updateRoomTransform(room, newCenter, rotationDelta);

    // Duyệt qua từng cạnh (edge) của polygon để tìm cạnh gần point nhất
    if (pointIndex === -1) {
      for (let i = 0; i < newWorldPoints.length; i++) {
        const p1 = newWorldPoints[i];
        const p2 = newWorldPoints[(i + 1) % newWorldPoints.length];

        const { distance } = MathUtils.pointToLineSegmentDistance(
          point.x, point.y,
          p1.x, p1.y,
          p2.x, p2.y
        );

        if (distance < minDistance) {
          minDistance = distance;
          pointIndex = i;
        }
      }
    } else {
      pointIndex -= 1;
    }

    newWorldPoints = [...newWorldPoints.slice(0, pointIndex + 1), point, ...newWorldPoints.slice(pointIndex + 1)];
    let newLocalPolygon: Point2D[] = newWorldPoints.map((p) => {
      return MathUtils.applyInverseTransform(p, newTransform);
    });

    // room.isScanData = false;

    room.setPolygon(newLocalPolygon, true, oldTransform, newTransform, updateWalls);
    // const konvaGroup = room.group;
    // this.resetKonvaTransforms(konvaGroup, room);
    // konvaGroup.destroyChildren();

    // room.group = konvaGroup;
    // const drawWalls = true;
    // room.render(this.scale, drawWalls);
    // this.setupRoomEventHandlers(konvaGroup, room);

    // // Re-render để cập nhật Konva Group và đính kèm lại các event handlers cho các điểm mới
    this.render(room);
  }

  public removePointFromPolygon(point: Point2D, wallIdentifier: string, room: RoomEntity, updateWalls: boolean = true) {
    const wall = room.wallEntities.find(w => w.identifier === wallIdentifier);

    if (!wall) return;
    if (!room.group) return;
    const transformData = this.captureTransformData(room.group, room);
    if (!transformData) return;
    const { scaleX, scaleY, rotation, rotationDelta, groupPos, roomShape } = transformData;
    let newWorldPoints = this.calculateTransformedPolygon(
      roomShape,
      scaleX,
      scaleY,
      rotation,
      groupPos
    );
    let pointIndex = -1;
    let minDistance = Infinity;
    const bbox = this.getPolygonBbox(newWorldPoints);
    const newCenter = {
      x: bbox.x + bbox.width / 2,
      y: bbox.y + bbox.height / 2,
    };
    const oldTransform = room.transform;
    const newTransform = this.updateRoomTransform(room, newCenter, rotationDelta);
    for (let i = 0; i < newWorldPoints.length; i++) {
      const p = newWorldPoints[i];
      if (this.isSamePoint(point, p)) {
        pointIndex = i;
        break;
      }
    }
    newWorldPoints = newWorldPoints.filter((_, i) => i !== pointIndex);
    let newLocalPolygon: Point2D[] = newWorldPoints.map((p) => {
      return MathUtils.applyInverseTransform(p, newTransform);
    });
    room.setPolygon(newLocalPolygon, true, oldTransform, newTransform, updateWalls);
    this.render(room);
  }

  private isSamePoint(point1: Point2D, point2: Point2D): boolean {
    const dx = point1.x - point2.x;
    const dy = point1.y - point2.y;
    const tolerance = 0.1;
    return Math.sqrt(dx * dx + dy * dy) < tolerance;
  }

  public changeRoomName(roomId: string, newName: string) {
    const room = this.entities.getByIdentifier(roomId);
    if (!room) return;
    room.name = newName;
    if (room.attributes?.sections && Array.isArray(room.attributes.sections) && room.attributes.sections.length > 0) {
      room.attributes.sections[0].roomName = newName;
      room.attributes.sections[0].roomNameRoomSelected = newName;
      room.attributes.sections[0].label = newName;
    } else {
      const section = {
        center: [],
        label: newName,
        roomName: newName,
        roomNameRoomSelected: newName,
        roomid: room.id
      }
      room.attributes.sections = [section];
    }
    const roomData = convertEntityToJson(room);
    // this.eventBus?.emit('room-name-changed', {
    //   roomId: roomId,
    //   newName: newName,
    //   roomData: roomData
    // });
    this.render(room);
  }
  /**
   * Tìm các phòng liền kề với một phòng cụ thể
   * Hai phòng được coi là liền kề nếu có ít nhất 1 cạnh gần nhau
   */
  private findAdjacentRooms(roomId: string): Set<string> {
    const room = this.getEntity(roomId);
    if (!room || !room.polygon || room.polygon.length < 3) {
      return new Set();
    }

    const adjacentRooms = new Set<string>();
    const roomPolygon = MathUtils.applyTransform(room.polygon, room.transform);

    // Duyệt qua tất cả các phòng khác
    this.entities.items.forEach(otherRoom => {
      if (otherRoom.identifier === roomId || !otherRoom.polygon || otherRoom.polygon.length < 3) {
        return;
      }

      const otherPolygon = MathUtils.applyTransform(otherRoom.polygon, otherRoom.transform);

      // Kiểm tra xem có cạnh nào gần nhau không
      if (this.checkPolygonsAdjacent(roomPolygon, otherPolygon)) {
        adjacentRooms.add(otherRoom.identifier);
      }
    });

    return adjacentRooms;
  }

  /**
   * Kiểm tra xem 2 polygon có liền kề không
   * Hai polygon liền kề nếu có ít nhất 1 cặp cạnh gần nhau
   */
  private checkPolygonsAdjacent(polygon1: Point2D[], polygon2: Point2D[]): boolean {
    const threshold = this.ADJACENCY_THRESHOLD;
    let minDistance = Infinity;

    // Duyệt qua các cạnh của polygon1
    for (let i = 0; i < polygon1.length; i++) {
      const p1Start = polygon1[i];
      const p1End = polygon1[(i + 1) % polygon1.length];

      // Duyệt qua các cạnh của polygon2
      for (let j = 0; j < polygon2.length; j++) {
        const p2Start = polygon2[j];
        const p2End = polygon2[(j + 1) % polygon2.length];

        // Kiểm tra khoảng cách giữa 2 cạnh
        const distance = this.edgeToEdgeDistance(p1Start, p1End, p2Start, p2End);
        minDistance = Math.min(minDistance, distance);

        if (distance < threshold) {
          console.log(`[checkPolygonsAdjacent] Tìm thấy 2 phòng liền kề! Khoảng cách: ${distance.toFixed(3)}m < threshold: ${threshold}m`);
          return true;
        }
      }
    }

    console.log(`[checkPolygonsAdjacent] 2 phòng KHÔNG liền kề. Khoảng cách nhỏ nhất: ${minDistance.toFixed(3)}m >= threshold: ${threshold}m`);
    return false;
  }

  /**
   * Tính khoảng cách giữa 2 cạnh
   */
  private edgeToEdgeDistance(p1Start: Point2D, p1End: Point2D, p2Start: Point2D, p2End: Point2D): number {
    // Tính khoảng cách từ các điểm của edge1 đến edge2 và ngược lại
    const d1 = MathUtils.pointToLineSegmentDistance(p1Start.x, p1Start.y, p2Start.x, p2Start.y, p2End.x, p2End.y).distance;
    const d2 = MathUtils.pointToLineSegmentDistance(p1End.x, p1End.y, p2Start.x, p2Start.y, p2End.x, p2End.y).distance;
    const d3 = MathUtils.pointToLineSegmentDistance(p2Start.x, p2Start.y, p1Start.x, p1Start.y, p1End.x, p1End.y).distance;
    const d4 = MathUtils.pointToLineSegmentDistance(p2End.x, p2End.y, p1Start.x, p1Start.y, p1End.x, p1End.y).distance;

    return Math.min(d1, d2, d3, d4);
  }

  /**
   * Cập nhật danh sách phòng liền kề cho tất cả các phòng
   */
  public updateAdjacentRoomsList() {
    const clustersInfo: Array<{
      roomCount: number;
      roomIds: string[];
      area: string;
      perimeter: string;
      polygonPoints: number;
    }> = [];
    this.adjacentRoomsMap.clear();

    this.entities.items.forEach(room => {
      const adjacentRooms = this.findAdjacentRooms(room.identifier);
      if (adjacentRooms.size > 0) {
        this.adjacentRoomsMap.set(room.identifier, adjacentRooms);
      }
    });

    // Log thông tin chi tiết về các phòng liền kề
    this.logAdjacentRoomsInfo();

    // Merge các phòng liền kề theo từng cụm
    const mergedRoomsInfo = this.getAllMergedRoomsInfo();
    if (mergedRoomsInfo.length > 0) {
      console.log('THÔNG TIN MERGE CÁC CỤM PHÒNG LIỀN KỀ:');


      mergedRoomsInfo.forEach((mergedInfo, index) => {
        const clusterInfo = {
          roomCount: mergedInfo.roomIds.length,
          roomIds: mergedInfo.roomIds,
          area: mergedInfo.area.toFixed(2),
          perimeter: mergedInfo.perimeter.toFixed(2),
          polygonPoints: mergedInfo.polygon.length
        };
        console.log(`Cụm ${index + 1}:`, clusterInfo);
        clustersInfo.push(clusterInfo);
      });

      // Emit event với thông tin các cụm phòng đã merge

      if (this.eventBus) {
        this.eventBus.emit('floorplan-info', {
          type: 'merged-adjacent-rooms',
          clusters: clustersInfo,
          totalClusters: clustersInfo.length
        });
      }

    }
    return clustersInfo;
  }

  /**
   * Lấy thông tin merge của tất cả các cụm phòng liền kề
   */
  public getAllMergedRoomsInfo(): Array<{
    roomIds: string[];
    polygon: Point2D[];
    area: number;
    perimeter: number;
  }> {
    if (this.adjacentRoomsMap.size === 0) {
      return [];
    }

    // Tìm các cụm phòng liền kề (connected components)
    const processedRooms = new Set<string>();
    const clusters: string[][] = [];

    this.adjacentRoomsMap.forEach((adjacentRooms, roomId) => {
      if (processedRooms.has(roomId)) {
        return;
      }

      // Tìm tất cả các phòng liền kề với nhau (cluster)
      const cluster = new Set<string>([roomId]);
      const toProcess = [roomId];

      while (toProcess.length > 0) {
        const current = toProcess.pop()!;
        const adjacent = this.adjacentRoomsMap.get(current);
        if (adjacent) {
          adjacent.forEach(adjId => {
            if (!cluster.has(adjId)) {
              cluster.add(adjId);
              toProcess.push(adjId);
            }
          });
        }
      }

      // Lưu cluster và đánh dấu đã xử lý
      const clusterArray = Array.from(cluster);
      if (clusterArray.length >= 2) {
        clusters.push(clusterArray);
      }
      cluster.forEach(id => processedRooms.add(id));
    });

    // Merge từng cluster và tính toán thông tin
    const results: Array<{
      roomIds: string[];
      polygon: Point2D[];
      area: number;
      perimeter: number;
    }> = [];

    // console.log(`[getAllMergedRoomsInfo] Tìm thấy ${clusters.length} cụm phòng liền kề`);

    clusters.forEach((roomIds, clusterIndex) => {
      // console.log(`[getAllMergedRoomsInfo] Xử lý cụm ${clusterIndex + 1}:`, roomIds);

      // Lấy polygon từ tất cả rooms trong cluster
      const allPolygons: Point2D[][] = [];

      roomIds.forEach((roomId) => {
        const room = this.entities.getByIdentifier(roomId);
        if (room && room.polygon && room.polygon.length > 0) {
          const worldPolygon = MathUtils.applyTransform(room.polygon, room.transform);
          allPolygons.push(worldPolygon);
          // console.log(`[getAllMergedRoomsInfo] Lấy được polygon từ room ${roomId}, polygon points: ${worldPolygon.length}`);
        } else {
          console.warn(`[getAllMergedRoomsInfo] Không lấy được polygon từ room ${roomId}`);
        }
      });

      if (allPolygons.length === 0) {
        console.warn(`[getAllMergedRoomsInfo] Cụm ${clusterIndex + 1} không có polygon nào, bỏ qua`);
        return;
      }

      // console.log(`[getAllMergedRoomsInfo] Cụm ${clusterIndex + 1} có ${allPolygons.length} polygons, bắt đầu merge...`);

      // Merge các polygons
      let mergedPolygon: Point2D[];
      if (allPolygons.length === 1) {
        mergedPolygon = allPolygons[0];
        // console.log(`[getAllMergedRoomsInfo] Cụm ${clusterIndex + 1} chỉ có 1 polygon, không cần merge`);
      } else {
        // Merge tuần tự từng polygon
        mergedPolygon = allPolygons[0];
        for (let i = 1; i < allPolygons.length; i++) {
          // console.log(`[getAllMergedRoomsInfo] Cụm ${clusterIndex + 1}: Merge polygon ${i} vào merged polygon...`);
          mergedPolygon = MathUtils.mergePolygons(
            mergedPolygon,
            allPolygons[i],
            this.ADJACENCY_THRESHOLD
          );
        }
      }

      // Tính diện tích và chu vi
      const area = MathUtils.calculateArea(mergedPolygon);
      const perimeter = MathUtils.calculateFloorPerimeter(mergedPolygon);

      console.log(`[getAllMergedRoomsInfo] Cụm ${clusterIndex + 1} - Kết quả merge:`, {
        roomCount: roomIds.length,
        area: area.toFixed(2),
        perimeter: perimeter.toFixed(2),
        polygonPoints: mergedPolygon.length
      });

      results.push({
        roomIds,
        polygon: mergedPolygon,
        area,
        perimeter,
      });
    });

    console.log(`[getAllMergedRoomsInfo] Tổng cộng đã merge ${results.length} cụm`);

    return results;
  }

  /**
   * Lấy merged polygon cho một cụm phòng
   * @param roomIds - Danh sách ID của các phòng cần merge
   * @returns Merged polygon của các phòng hoặc empty array nếu không có phòng nào
   */
  public getMergedPolygonfloorplanId(roomIds: string[]): Point2D[] {
    if (!roomIds || roomIds.length === 0) {
      console.warn('[getMergedPolygonfloorplanId] Empty roomIds array');
      return [];
    }

    console.log(`[getMergedPolygonfloorplanId] Merging polygons for rooms: ${roomIds.join(', ')}`);

    // Lấy world-space polygon của từng phòng
    const worldPolygons: Point2D[][] = [];
    for (const roomId of roomIds) {
      const roomEntity = this.getEntity(roomId);
      if (!roomEntity) {
        console.warn(`[getMergedPolygonfloorplanId] Room ${roomId} not found`);
        continue;
      }

      const localPolygon = roomEntity.polygon;
      if (!localPolygon || localPolygon.length === 0) {
        console.warn(`[getMergedPolygonfloorplanId] Room ${roomId} has no polygon`);
        continue;
      }

      // Transform polygon to world space
      const worldPolygon = MathUtils.applyTransform(localPolygon, roomEntity.transform);
      worldPolygons.push(worldPolygon);
    }

    if (worldPolygons.length === 0) {
      console.warn('[getMergedPolygonfloorplanId] No valid polygons found');
      return [];
    }

    // Merge tất cả các polygon lại với nhau theo thứ tự
    let mergedPolygon = worldPolygons[0];
    for (let i = 1; i < worldPolygons.length; i++) {
      console.log(`[getMergedPolygonfloorplanId] Merging polygon ${i} with previous merged polygon`);
      mergedPolygon = MathUtils.mergePolygons(mergedPolygon, worldPolygons[i], this.ADJACENCY_THRESHOLD);
    }

    console.log(`[getMergedPolygonfloorplanId] Merged polygon has ${mergedPolygon.length} points`);

    return mergedPolygon;
  }

  /**
   * In ra thông tin chi tiết về các phòng liền kề
   */
  public logAdjacentRoomsInfo(): void {
    console.log('DANH SÁCH PHÒNG LIỀN KỀ');

    if (this.adjacentRoomsMap.size === 0) {
      console.log('{}');
      return;
    }

    // Tìm các cụm phòng liền kề (connected components)
    const processedRooms = new Set<string>();
    const clusters: string[][] = [];

    this.adjacentRoomsMap.forEach((adjacentRooms, roomId) => {
      if (processedRooms.has(roomId)) {
        return;
      }

      // Tìm tất cả các phòng liền kề với nhau (cluster)
      const cluster = new Set<string>([roomId]);
      const toProcess = [roomId];

      while (toProcess.length > 0) {
        const current = toProcess.pop()!;
        const adjacent = this.adjacentRoomsMap.get(current);
        if (adjacent) {
          adjacent.forEach(adjId => {
            if (!cluster.has(adjId)) {
              cluster.add(adjId);
              toProcess.push(adjId);
            }
          });
        }
      }

      // Lưu cluster và đánh dấu đã xử lý
      clusters.push(Array.from(cluster));
      cluster.forEach(id => processedRooms.add(id));
    });

    // Format output
    const result: { [key: string]: { [key: string]: string } } = {};
    clusters.forEach((cluster, index) => {
      const clusterObj: { [key: string]: string } = {};
      cluster.forEach((roomId, idx) => {
        clusterObj[`roomId${idx + 1}`] = roomId;
      });
      result[index + 1] = clusterObj;
    });

    console.log(JSON.stringify(result, null, 2));
  }

  public setVisibleRoomNodes(visible: boolean, wallId: string, roomId: string): void {
    const roomEntity = this.getEntity(roomId);
    if (roomEntity instanceof RoomEntity) {
      roomEntity.setVisibleWallNodes(visible, wallId);
    }
  }

  // ============================================================================
  // Child Entity Handler Routing (Delete / Restore)
  // ============================================================================

  /**
   * Returns the appropriate singleton handler for a given child entity based on its category.
   * Delegates to HandlerRegistry to avoid circular imports.
   */
  private _getHandlerForChildEntity(entity: IEntity): any | null {
    const handler = HandlerRegistry.getInstance().getHandler(entity.category);
    if (!handler) {
      console.warn(`[RoomHandler] No handler registered for category: ${entity.category}`);
    }
    return handler;
  }

  /**
   * Removes a child entity from its specific handler's entity collection and destroys its Konva group.
   * Called during deleteRoom so that each handler (FittingHandler, ObjectHandler, etc.) stays in sync.
   */
  private _deleteChildEntityFromHandler(entity: IEntity): void {
    const handler = this._getHandlerForChildEntity(entity);
    if (!handler) {
      // Fallback: just destroy the Konva group manually
      const anyEntity = entity as any;
      if (anyEntity.group && typeof anyEntity.group.destroy === 'function') {
        try {
          anyEntity.group.destroy();
          anyEntity.group = null;
        } catch (err) {
          console.error('[RoomHandler] Error destroying child entity group:', err);
        }
      }
      return;
    }

    try {
      // deleteEntity removes from handler.entities AND destroys the Konva group
      handler.deleteEntity(entity.identifier);
    } catch (error) {
      console.error(`[RoomHandler] Error calling deleteEntity on handler for ${entity.identifier}:`, error);
    }
  }

  /**
   * Soft-removes a child entity from its specific handler's entity collection and destroys its Konva group.
   * Called during removeRoom so that each handler stays in sync.
   */
  private _removeChildEntityFromHandler(entity: IEntity): void {
    const handler = this._getHandlerForChildEntity(entity);
    if (!handler) {
      // Fallback: just destroy the Konva group manually
      const anyEntity = entity as any;
      if (anyEntity.group && typeof anyEntity.group.destroy === 'function') {
        try {
          anyEntity.group.destroy();
          anyEntity.group = null;
        } catch (err) {
          console.error('[RoomHandler] Error destroying child entity group:', err);
        }
      }
      return;
    }

    try {
      // removeEntity removes from handler.entities (soft delete) AND destroys the Konva group
      handler.removeEntity(entity.identifier);
    } catch (error) {
      console.error(`[RoomHandler] Error calling removeEntity on handler for ${entity.identifier}:`, error);
    }
  }

  /**
   * Re-adds a child entity to its specific handler and re-renders it (recreates the Konva group).
   * Called during undo (addEntity on RoomEntity) so child entities appear back on the canvas.
   */
  private _restoreChildEntityToHandler(entity: IEntity): void {
    const handler = this._getHandlerForChildEntity(entity);
    if (!handler) {
      console.warn(`[RoomHandler] Cannot restore child entity ${entity.identifier}: no handler found`);
      return;
    }

    try {
      // Ensure entity.group is null so render() creates a fresh Konva group
      const anyEntity = entity as any;
      if (anyEntity.group) {
        try {
          anyEntity.group.destroy();
        } catch (_) { /* ignore */ }
        anyEntity.group = null;
      }

      // Check if already present in handler to avoid duplicates
      const existing = handler.entities?.getByIdentifier(entity.identifier);
      if (!existing) {
        handler.restoreEntity(entity);
      }

      // Re-render to recreate Konva group and attach event handlers
      handler.render(entity);
      console.log(`[RoomHandler] Restored child entity ${entity.identifier} (${entity.category}) to its handler`);
    } catch (error) {
      console.error(`[RoomHandler] Error restoring child entity ${entity.identifier}:`, error);
    }
  }

  public getPointIndexFromPolygon(point: Point2D, room: RoomEntity): number {
    if (!room.group) return -1;
    const transformData = this.captureTransformData(room.group, room);
    if (!transformData) return -1;
    const { scaleX, scaleY, rotation, rotationDelta, groupPos, roomShape } = transformData;

    let newWorldPoints = this.calculateTransformedPolygon(
      roomShape,
      scaleX,
      scaleY,
      rotation,
      groupPos
    );

    for (let i = 0; i < newWorldPoints.length; i++) {
      const p1 = newWorldPoints[i];
      if (this.isSamePoint(p1, point)) {
        return i;
      }
    }
    return -1;
  }
}