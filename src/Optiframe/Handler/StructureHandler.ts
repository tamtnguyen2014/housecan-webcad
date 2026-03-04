// src/Optiframe/Handler/StructureHandler.ts
import { EntityHandler } from './EntityHandler';
import { BaseEntity } from '../Entity';
import Konva from 'konva';
import { StructureItem, BaseItem, Category } from '../../Services';
import { Point2D, MathUtils } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { IEntity } from '../Interfaces';
import { State } from '../Properties/IUndo';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { RoomHandler } from './RoomHandler';
import { GridHelper } from '../../FloorPlan/presentation/helpers/GridHelper';
import { SnapHandler } from './SnapHandler';
import * as THREE from 'three';

/**
 * Abstract base handler cho Structure entities (Wall, Pillar, etc.)
 * Concrete classes như WallHandler sẽ kế thừa từ class này
 * Được nâng cấp để tương đồng với FacilityHandler về khả năng interaction và snap
 */
export abstract class StructureHandler<TEntity extends BaseEntity> extends EntityHandler<TEntity> {
  protected snapThreshold: number = 0.5;
  private selectionClearListener: ((data: any) => void) | null = null;

  // Snap properties (similar to FacilityHandler)
  protected gridHelper?: GridHelper;
  protected snapHandler: SnapHandler;
  protected isSnapActive: boolean = true;

  protected constructor() {
    super();
    this.snapHandler = new SnapHandler(EventBus.getInstance());
  }

  // ============================================================================
  // Snap Configuration
  // ============================================================================

  /**
   * Set GridHelper để sử dụng snap logic (similar to FacilityHandler)
   */
  public setGridHelper(gridHelper: GridHelper): void {
    console.log('[STRUCTURE] setGridHelper called for', this.constructor.name);
    this.gridHelper = gridHelper;
    this.snapHandler.setSnapHelper(gridHelper.getSnapHelper());
    console.log('[STRUCTURE] SnapHandler configured with SnapHelper');
  }

  // ============================================================================
  // Entity Management - Abstract methods
  // ============================================================================

  abstract createFromPosition(position: Point2D, item: StructureItem): TEntity;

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

    // Setup cross-handler selection clearing
    if (this.selectionClearListener) {
      this.eventBus?.off('clear-all-other-selections', this.selectionClearListener);
    }

    this.selectionClearListener = (data: any) => {
      if (data.excludeHandler !== this.constructor.name) {
        this.clearSelection();
      }
    };
    this.eventBus?.on('clear-all-other-selections', this.selectionClearListener);

    const stage = konvaLayer.getStage();
    if (stage) {
      const handlerName = this.constructor.name;
      const eventName = `click.clearStructureSelection.${handlerName}`;
      stage.off(eventName);
      stage.on(eventName, (e: Konva.KonvaEventObject<MouseEvent>) => {
        const target = e.target;
        const targetType = target.getType();

        let isEntityGroup = false;
        if (target instanceof Konva.Group && target.id()) {
          const targetId = target.id();
          isEntityGroup = this.entities.items.some(entity => entity.identifier === targetId);
        }

        if ((targetType === 'Stage' || targetType === 'Layer') && !isEntityGroup) {
          if (this.selectedIds.size > 0) {
            this.clearSelection();
          }
        }
      });
    }
  }

  // ============================================================================
  // Rendering & Event Binding
  // ============================================================================

  render(entity: TEntity, callback?: () => void): void {
    super.render(entity, callback);

    setTimeout(() => {
      let entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (!entityGroup && entity.id) {
        entityGroup = this.konvaGroup?.findOne(`#${entity.id}`) as Konva.Group;
      }

      if (entityGroup) {
        (entity as any).group = entityGroup;
        if (entityGroup.id() !== entity.identifier) {
          entityGroup.id(entity.identifier);
        }

        this.setupStructureEventHandlers(entityGroup, entity);
      }
    }, 0);
  }

  protected setupStructureEventHandlers(group: Konva.Group, entity: TEntity): void {
    group.off('click');
    group.off('dragstart');
    group.off('dragmove');
    group.off('dragend');
    group.off('contextmenu');
    group.off('mousedown');
    group.off('dblclick');

    group.on('mousedown', (e) => this.handleMouseDown(e as Konva.KonvaEventObject<MouseEvent>, entity));
    group.on('click', (e) => this.handleClick(e as Konva.KonvaEventObject<MouseEvent>, entity));
    group.on('dragstart', (e) => this.handleDragStart(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('dragmove', (e) => this.handleDragMove(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('dragend', (e) => this.handleDragEnd(e as Konva.KonvaEventObject<DragEvent>, entity));
    group.on('contextmenu', (e) => this.handleContextMenu(e as Konva.KonvaEventObject<PointerEvent>, entity));
    group.on('dblclick', (e) => this.handleDoubleClick(e as Konva.KonvaEventObject<MouseEvent>, entity));
  }

  // ============================================================================
  // Interaction Handlers (Base Implementation)
  // ============================================================================

  protected handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>, entity: TEntity): void {
    if (e.evt.ctrlKey || e.evt.metaKey) return;
    if (e.evt.button !== 0) return;
    if (!this.selectionEnabled) return;

    e.cancelBubble = true;

    if (!this.selectedIds.has(entity.identifier)) {
      this.clearSelection();
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });

      this.selectedIds.add(entity.identifier);
      const entityData = convertEntityToJson(entity);
      this.emitSelectedEvent(entity.identifier, entityData);

      this.konvaGroup?.getLayer()?.batchDraw();
    }
  }

  protected handleClick(e: Konva.KonvaEventObject<MouseEvent>, entity: TEntity): void {
    e.cancelBubble = true;
    if (!this.selectionEnabled) return;

    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.has(entity.identifier) && this.selectedIds.size === 1) return;

      if (this.selectedIds.size !== 1 || !this.selectedIds.has(entity.identifier)) {
        this.clearSelection();
      }
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });
    }

    if (this.selectedIds.has(entity.identifier)) {
      if (isCtrlPressed) {
        this.selectedIds.delete(entity.identifier);
        this.emitDeselectedEvent(entity.identifier);
      }
    } else {
      this.selectedIds.add(entity.identifier);
      const entityData = convertEntityToJson(entity);
      this.emitSelectedEvent(entity.identifier, entityData);
    }
  }

  protected handleDragStart(e: Konva.KonvaEventObject<DragEvent>, entity: TEntity): void {
    if (!this.selectionEnabled) {
      e.evt.preventDefault();
      return;
    }

    const group = e.target as Konva.Group;

    this.backupState = {
      entity: {
        position: { ...entity.center },
        rotation: (entity as any).rotation || 0,
        dimensions: {
          width: (entity as any).width || 0,
          height: (entity as any).height || 0
        }
      },
      groupAttrs: group.toObject().attrs,
      childrenAttrs: group.getChildren().map(c => c.toObject().attrs)
    };

    group.setAttr('startPos', { x: group.x(), y: group.y() });
  }

  protected handleDragMove(e: Konva.KonvaEventObject<DragEvent>, entity: TEntity): void {
    const mousePoint = this.getMousePointFromEvent(e);
    if (mousePoint) {
      this.detectEntityContainment(mousePoint, entity);
    }
  }

  protected handleDragEnd(e: Konva.KonvaEventObject<DragEvent>, entity: TEntity): void {
    const group = e.target as Konva.Group;

    if (entity.center) {
      entity.center = { x: group.x(), y: group.y() };
    }
    if ((entity as any).rotation !== undefined) {
      (entity as any).rotation = group.rotation();
    }

    this.commitTransformCommand(entity, group, null);

    // Detect parent container at final position
    const mousePoint = this.getMousePointFromEvent(e);
    let nextContainerId: string | null = null;
    if (mousePoint) {
      const roomHandler = RoomHandler.getInstance();
      const roomEntity = roomHandler.findRoomContainingPoint(mousePoint.x, mousePoint.y);
      nextContainerId = roomEntity?.identifier ?? null;
      if (roomEntity) {
        (entity as any).parentIdentifier = roomEntity.identifier;
        (entity as any).parent = roomEntity;
        (entity as any).project_room_id = roomEntity.attributes?.project_room_id?.toString() || roomEntity.metaData?.project_room_id?.toString() || null;
      }
    }

    this.emitDataChangedEvent(entity.id, entity, true);
    this.emitMovedEvent(entity.identifier, group.x(), group.y(), group.rotation(), entity, nextContainerId);
  }

  protected handleContextMenu(e: Konva.KonvaEventObject<PointerEvent>, entity: TEntity): void {
    if (e.evt.button !== 2) return;
    e.evt.preventDefault();
    e.cancelBubble = true;
    this.eventBus?.emit('entity-context-menu', { event: e, entity });
  }

  /**
   * Handle double click event
   * Emit entity-double-clicked event but keep transformer (don't clear selection)
   */
  protected handleDoubleClick(e: Konva.KonvaEventObject<MouseEvent>, entity: TEntity): void {
    e.cancelBubble = true;

    const entityData = convertEntityToJson(entity);

    // Find parent room container
    let parentEntityJson = null;
    const parentId = (entity as any).parentIdentifier;
    if (parentId) {
      const roomHandler = RoomHandler.getInstance();
      const parentRoom = roomHandler.getEntity(parentId);
      if (parentRoom) {
        parentEntityJson = convertEntityToJson(parentRoom);
      }
    }
    // Fallback: find room containing this entity's position
    if (!parentEntityJson && entity.center) {
      const roomHandler = RoomHandler.getInstance();
      const containingRoom = roomHandler.findRoomContainingPoint(entity.center.x, entity.center.y);
      if (containingRoom) {
        parentEntityJson = convertEntityToJson(containingRoom);
      }
    }

    this.eventBus?.emit('entity-double-clicked', {
      entityId: entity.identifier,
      entityData: entityData,
      category: entity.category,
      parentEntity: parentEntityJson,
    });
  }

  // ============================================================================
  // Helpers
  // ============================================================================

  clearSelection(): void {
    this.selectedIds.clear();
    this.destroyTransformer();
    this.konvaLayer?.batchDraw();
    this.emitDeselectedEvent(null);
    this.eventBus?.emit('entity-deselected', { entityId: null });
  }

  public refreshTransformer(): void {
    this.destroyTransformer();
  }

  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('structure-deselected', { entityId: identifier, type: Category.STRUCTURE });
  }

  protected emitSelectedEvent(identifier: string, entityData: any): void {
    // Get the actual entity to access its category property
    const entity = this.getEntity(identifier);

    this.eventBus?.emit('structure-selected', { id: identifier, entity: entityData });
    this.eventBus?.emit('entity-selected', {
      entityId: identifier,
      entityData: entityData,
      category: entityData.annotation.item_type || entity?.category || entityData.category,
      parentEntity: null
    });
  }

  protected emitDataChangedEvent(id: string | number | undefined, entity: any, isNew: boolean = false) {
    const structureData = convertEntityToJson(entity);
    const payload = {
      structureId: id,
      structureData: structureData,
      isCreated: isNew,
    };
    this.eventBus?.emit('structure-data-changed', payload);
  }

  protected emitMovedEvent(entityId: string, x: number, y: number, rotation: number, entity: any, containerId: string | null) {
    this.eventBus?.emit('entity-moved', { entityId, x, y, rotation, entity, containerId });
  }

  protected commitTransformCommand(
    entity: BaseEntity,
    group: Konva.Group,
    targetNode: Konva.Node | null,
  ): void {
    if (!this.backupState) return;

    const newState: State = {
      entity: {
        position: entity.center as Point2D,
        rotation: group.rotation(),
        dimensions: {
          width: (entity as any).width || 0,
          height: (entity as any).height || 0
        },
      },
      groupAttrs: group.toObject().attrs,
      childrenAttrs: group.getChildren().map(child => child.toObject().attrs)
    };

    const command = new TransformEntityCommand(
      this as any,
      entity,
      this.backupState,
      newState
    );
    Invoker.getInstance().addToHistory(command);
    this.backupState = null;
  }

  protected getMousePointFromEvent(e: Konva.KonvaEventObject<DragEvent>): Point2D | null {
    const stage = e.target.getStage();
    if (!stage) return null;

    const pointer = stage.getPointerPosition();
    if (!pointer) return null;

    const transform = stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return {
      x: localPos.x / this.scale,
      y: -localPos.y / this.scale
    };
  }

  protected detectEntityContainment(
    mousePoint: Point2D,
    entity: TEntity
  ): void {
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) return;

    const roomEntity = roomHandler.findRoomContainingPoint(mousePoint.x, mousePoint.y);
    const nextContainerId = roomEntity?.identifier ?? null;

    const entityAny = entity as any;
    const previousContainerId = entityAny.parentIdentifier || null;

    if (previousContainerId === nextContainerId) return;

    entityAny.parentIdentifier = nextContainerId || '';

    if (roomEntity) {
      entityAny.parent = roomEntity;
      entityAny.project_room_id = roomEntity.attributes?.project_room_id?.toString() || null;
    }

    if (this.eventBus && roomEntity) {
      const roomMetadata = this.extractRoomMetadata(roomEntity);

      this.eventBus.emit('entity-container-detected', {
        id: entity.identifier,
        category: entity.category,
        entityName: entity.name,
        position: { x: mousePoint.x, y: mousePoint.y },
        container: roomMetadata,
      });
    }
  }

  /**
   * Tìm điểm snap gần nhất trên wall (dựa trên Room Polygon logic)
   * Copy từ FacilityHandler
   */
  public findNearestWallSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null
  ): { x: number; y: number; rotation: number } | null {
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) return null;

    const rooms = (roomHandler as any).entities?.items;
    if (!rooms || rooms.length === 0) return null;

    let minDistance = this.snapThreshold;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier !== roomId) continue;
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;
      const transformData = roomEntity.transform;

      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );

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

        if (result.distance < minDistance) {
          minDistance = result.distance;
          let dx = endPoint.x - startPoint.x;
          let dy = endPoint.y - startPoint.y;
          if (roomEntity.isScanData) {
            dx = -endPoint.x + startPoint.x;
            dy = -endPoint.y + startPoint.y;
          }
          const wallAngle = Math.atan2(dy, dx) * (180 / Math.PI);
          snapPoint = {
            x: result.point.x,
            y: result.point.y,
            rotation: wallAngle,
          };
        }
      }
    }

    return snapPoint;
  }
}
