import { IEntity } from '../Interfaces';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { convertEntityToJson } from '../Utils';
import { BaseItem, FittingItem, RoomItem, StairItem, Category } from '../../Services';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { RoomEntity, FittingEntity, StairEntity, BaseEntity, EntityCollection } from '../Entity';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { State } from '../Properties/IUndo';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
import { HandlerRegistry } from './HandlerRegistry';
/**
 * Base Handler class cho tất cả Entity handlers
 */
export abstract class EntityHandler<TEntity extends IEntity> {
  protected eventBus?: EventBus;
  protected scale: number = 100;
  protected konvaLayer?: Konva.Layer;
  protected konvaGroup?: Konva.Group;
  protected entities: EntityCollection<TEntity> =
    new EntityCollection<TEntity>();
  protected transformer: Konva.Transformer | null = null;
  public backupState: State | null = null; // [COMMAND PATTERN] Shared backup state for undo/redo
  protected selectedIds: Set<string> = new Set();
  protected selectionEnabled: boolean = true;
  protected removedEntities: EntityCollection<TEntity> =
    new EntityCollection<TEntity>();

  protected rotationStep: number = 45;
  protected rotationSnaps: number[] = [0, 45, 90, 135, 180, 225, 270, 315];
  public setSelectionEnabled(enabled: boolean): void {
    this.selectionEnabled = enabled;
    if (!enabled) {
      this.clearSelection();
    }
  }

  // ============================================================================
  // Rendering Context Setup
  // ============================================================================

  /**
   * Set rendering context
   */
  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    this.eventBus = eventBus;
    this.scale = scale;
    this.konvaGroup = konvaGroup;
    this.konvaLayer = konvaLayer;
  }

  /**
   * Check if rendering context has been set up
   */
  isContextReady(): boolean {
    return !!(
      this.eventBus &&
      this.konvaGroup &&
      this.konvaLayer &&
      this.scale > 0
    );
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  addEntity(entity: TEntity): void {
    this.entities.add(entity);
  }
  restoreEntity(entity: TEntity): void {
    if (this.floorPlan) {
      this.floorPlan.restoreEntity(entity);
    }

    entity.isRemoved = false;
    this.removedEntities.remove(entity);
    this.entities.add(entity);

    // If the entity belongs to a room, re-add it to that room's entities collection
    this._syncParentRoomEntitiesAdd(entity);

    this.eventBus?.emit('facility-added', {
      identifier: entity.identifier,
      category: entity.category,
      entity: entity
    });
  }
  /**
   * Tạo entity từ BaseItem (menu item)
   */
  abstract createEntity(): TEntity;
  abstract getEntity(identifier: string): BaseEntity | null;
  abstract createFromItem(item: BaseItem): BaseEntity;
  /**
   * Validate entity data
   */
  validate(entity: TEntity): boolean {
    if (!entity.identifier || entity.identifier.trim() === '') {
      console.warn(`[EntityHandler] Entity must have an identifier`);
      return false;
    }

    if (!entity.name || entity.name.trim() === '') {
      console.warn(`[EntityHandler] Entity must have a name:`, entity.identifier);
      return false;
    }

    if (!entity.category || entity.category === Category.NONE) {
      console.warn(`[EntityHandler] Entity must have a valid category:`, entity.identifier);
      return false;
    }

    return true;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Render entity lên Konva
   */
  render(entity: TEntity, callback?: () => void): void {
    if (!this.isContextReady() || !this.validate(entity)) {
      console.warn(`[EntityHandler] Cannot render entity: context not ready or invalid entity`);
      return;
    }

    const entityGroup = (entity as any).render(this.scale, callback);

    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();

      if (currentParent !== this.konvaGroup) {
        this.konvaGroup?.add(entityGroup);
        // console.log(`[EntityHandler] Added entity group to konvaGroup:`, entity.identifier);
      } else {
        // console.log(`[EntityHandler] Entity group already in parent:`, entity.identifier);
      }

      this.konvaLayer?.batchDraw();
    } else {
      // console.warn(`[EntityHandler] Entity.render() did not return a valid Konva.Group:`, entity.identifier);
    }
  }

  /**
   * Render tất cả entities
   */
  renderAll(entities?: TEntity[]): void {
    console.log(`[EntityHandler.renderAll] START - Handler: ${this.constructor.name}`);
    if (!this.isContextReady()) {
      console.warn(`[EntityHandler] Cannot render: context not ready`);
      return;
    }

    const entitiesToRender = entities || this.entities.items;
    // console.log(`[EntityHandler.renderAll] Entities to render: ${entitiesToRender.length}`);
    entitiesToRender.forEach((entity: TEntity) => {
      if (this.validate(entity)) {
        // console.log(`[EntityHandler.renderAll] Rendering entity: ${entity.identifier}`);
        this.render(entity);
      } else {
        console.warn(`[EntityHandler] Entity validation failed:`, entity.identifier);
      }
    });

    this.konvaLayer?.batchDraw();
  }

  clear(): void {
    this.clearSelection();
    this.entities.clear();
  }

  /**
   * Remove entity from collection and destroy its Konva group
   * @param identifier - Entity identifier to remove
   * @returns true if entity was found and removed
   */
  protected floorPlan: any | null = null;
  public getFloorPlan(): any | null {
    return this.floorPlan;
  }

  public setFloorPlan(floorPlan: any): void {
    this.floorPlan = floorPlan;
  }

  /**
   * Remove entity from collection and destroy its Konva group
   * @param identifier - Entity identifier to remove
   * @returns true if entity was found and removed
   */
  deleteEntity(identifier: string): boolean {
    const eventBus = EventBus.getInstance();
    const entity = this.entities.getByIdentifier(identifier);
    if (!entity) {
      console.warn(`[EntityHandler] Entity not found for removal:`, identifier);
      return false;
    }

    // If the entity belongs to a room, remove it from that room's entities collection
    this._syncParentRoomEntitiesRemove(entity);

    if (this.floorPlan) {
      this.floorPlan.deleteEntity(entity);
    }

    // Destroy Konva group if exists
    const entityWithGroup = entity as any;
    if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group) {
      entityWithGroup.group.destroy();
      entityWithGroup.group = null;
    }

    // Remove from collection
    this.entities.remove(entity);
    eventBus.emit('facility-deleted', {
      identifier: entity?.identifier,
      name: entity?.name,
      timestamp: Date.now(),
      facilityData: convertEntityToJson(entity),
    });
    // Redraw layer
    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }

    console.log(`[EntityHandler] Entity removed:`, identifier);
    return true;
  }

  removeEntity(identifier: string): boolean {
    const eventBus = EventBus.getInstance();
    const entity = this.entities.getByIdentifier(identifier);
    if (!entity) {
      console.warn(`[EntityHandler] Entity not found for removal:`, identifier);
      return false;
    }

    // If the entity belongs to a room, remove it from that room's entities collection
    this._syncParentRoomEntitiesRemove(entity);

    if (this.floorPlan) {
      this.floorPlan.removeEntity(entity);
    } else {
      console.warn('[EntityHandler] FloorPlan not set, cannot update removedEntities in model');
      // Fallback local logic if no floorPlan (though usually there should be one)
      entity.isRemoved = true;
    }

    // Destroy Konva group if exists
    const entityWithGroup = entity as any;
    if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group) {
      entityWithGroup.group.destroy();
      entityWithGroup.group = null;
    }

    // Remove from collection
    // Note: FloorPlan.removeEntity also sets isRemoved=true and modifies its collections.
    // We also need to update Handler's collection.
    if (!entity.isRemoved) entity.isRemoved = true; // Ensure flag is set
    this.removedEntities.add(entity);
    this.entities.remove(entity);

    eventBus.emit('facility-removed', {
      identifier: entity?.identifier,
      name: entity?.name,
      timestamp: Date.now(),
      facilityData: convertEntityToJson(entity),
    });
    // Redraw layer
    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }

    console.log(`[EntityHandler] Entity removed:`, identifier);
    return true;
  }
  // ============================================================================
  // Parent Room Entity Sync Helpers
  // ============================================================================

  /**
   * If the entity has a parentIdentifier that maps to a RoomEntity, remove the entity
   * from that room's entities collection. Called during deleteEntity and removeEntity.
   */
  protected _syncParentRoomEntitiesRemove(entity: TEntity): void {
    const parentId = (entity as any).parentIdentifier;
    if (!parentId) return;

    try {
      const roomHandler = HandlerRegistry.getInstance().getRoomHandler();
      const parentRoom = roomHandler?.getEntity(parentId);
      if (parentRoom && parentRoom.entities) {
        parentRoom.entities.remove(entity as any);
        console.log(`[EntityHandler] Removed entity ${entity.identifier} from parent room ${parentId}.entities`);
      }
    } catch (err) {
      console.warn(`[EntityHandler] Could not sync parent room entities (remove) for ${entity.identifier}:`, err);
    }
  }

  /**
   * If the entity has a parentIdentifier that maps to a RoomEntity, add the entity
   * back to that room's entities collection. Called during restoreEntity.
   */
  protected _syncParentRoomEntitiesAdd(entity: TEntity): void {
    const parentId = (entity as any).parentIdentifier;
    if (!parentId) return;

    try {
      const roomHandler = HandlerRegistry.getInstance().getRoomHandler();
      const parentRoom = roomHandler?.getEntity(parentId);
      if (parentRoom && parentRoom.entities) {
        // Only add if not already present
        const existing = parentRoom.entities.getByIdentifier(entity.identifier);
        if (!existing) {
          parentRoom.entities.add(entity as any);
          console.log(`[EntityHandler] Added entity ${entity.identifier} back to parent room ${parentId}.entities`);
        }
      }
    } catch (err) {
      console.warn(`[EntityHandler] Could not sync parent room entities (add) for ${entity.identifier}:`, err);
    }
  }

  /**
   * Destroy transformer - helper method chung cho tất cả handlers
   */
  protected destroyTransformer(): void {
    if (this.transformer) {
      console.log(`[EntityHandler] Destroying transformer for ${this.constructor.name}`);
      const layer = this.transformer.getLayer();
      this.transformer.destroy();
      this.transformer = null;
      if (layer) {
        layer.batchDraw();
      }
    } else {
      console.log(`[EntityHandler] No transformer to destroy for ${this.constructor.name}`);
    }
  }

  /**
   * Clear selection - abstract method
   * Mỗi concrete handler phải implement logic riêng
   */
  abstract clearSelection(): void;

  /**
   * Refresh transformer state (e.g. check lock status and show/hide transformer)
   * without changing selection
   */
  abstract refreshTransformer(): void;

  /**
   * Enable or disable draggable for all entities in this handler
   * Used when entering/exiting drawing mode to prevent entity dragging
   */
  public setEntitiesDraggable(enabled: boolean): void {
    this.entities.items.forEach((entity: TEntity) => {
      // Check if entity has group property (IGroupEntity)
      const entityWithGroup = entity as any;
      if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group) {
        entityWithGroup.group.draggable(enabled);
      }
    });

    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Extract metadata từ RoomEntity
   * Helper method chung có thể được sử dụng bởi các handlers khác nhau
   */
  protected extractRoomMetadata(roomEntity: any): any {
    return {
      identifier: roomEntity.identifier,
      id: roomEntity.id,
      name: roomEntity.name,
      category: roomEntity.category,
      wallColor: roomEntity.wallColor,
      backgroundColor: roomEntity.backgroundColor,
      status: roomEntity.status,
      story: roomEntity.story,
      areaSquareMeters: roomEntity.areaSquareMeters,
      center: roomEntity.center,
      polygon: roomEntity.polygon,
      polygonLength: roomEntity.polygon?.length || 0,
      transform: roomEntity.transform ? roomEntity.transform.toArray() : null,
      rotation: roomEntity.rotation,
      scale: roomEntity.scale,
      parentIdentifier: roomEntity.parentIdentifier,
      hasParent: !!roomEntity.parent,
      entitiesCount: roomEntity.entities?.items?.length || 0,
      metaData: roomEntity.metaData || {},
      attributes: roomEntity.attributes || {},
      imagePath: roomEntity.imagePath,
    };
  }

  // ============================================================================
  // Abstract Methods
  // ============================================================================

  /**
   * Tạo entity từ JSON data (khi load từ file)
   */
  abstract createFromJson(rawData: any, rotation: number): TEntity;

  /**
   * Update rotation snaps based on step
   * @param step - Step angle in degrees (e.g. 45)
   */
  public updateRotationSnaps(step: number): void {
    this.rotationStep = step;

    // Calculate snaps
    const snaps: number[] = [];
    if (step > 0) {
      for (let i = 0; i < 360; i += step) {
        snaps.push(i);
      }
    } else {
      snaps.push(0);
    }
    this.rotationSnaps = snaps;

    // Update existing transformer if exists
    if (this.transformer) {
      this.transformer.rotationSnaps(this.rotationSnaps);
      this.transformer.getLayer()?.batchDraw();
    }
  }


  /**
   * Restore entity state (Undo/Redo logic)
   * Must be implemented by subclasses to handle specific logic.
   */
  /**
   * Restore entity state (Undo/Redo logic)
   * Base implementation handles data update and generic visual update for Groups.
   * Can be overridden by subclasses for specific logic.
   */
  public restoreState(entity: TEntity, state: State): void {
    const entityState = state.entity;
    // 1. Data Update (Generic)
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

    if (entityState?.transform && (entity as any).transform) {
      if (typeof (entity as any).transform.fromArray === 'function') {
        (entity as any).transform.fromArray(entityState.transform);
      }
    }

    if (entityState?.polygon) {
      (entity as any).polygon = JSON.parse(JSON.stringify(entityState.polygon));
    }

    if (entityState?.nodes) {
      (entity as any).nodes = JSON.parse(JSON.stringify(entityState.nodes));
    }

    // Call updateCalculatedData if available
    if (typeof (entity as any).updateCalculatedData === 'function') {
      (entity as any).updateCalculatedData();
    }



    // 2. Visual Update
    const entityWithGroup = entity as any;
    if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group && state.groupAttrs) {
      const group = entityWithGroup.group as Konva.Group;
      const layer = group.getLayer();

      // Helper to reset node to defaults
      const resetNode = (node: Konva.Node) => {
        node.x(0);
        node.y(0);
        node.rotation(0);
        node.scaleX(1);
        node.scaleY(1);
        node.skewX(0);
        node.skewY(0);
        node.offsetX(0);
        node.offsetY(0);
        node.opacity(1);
        node.visible(true);
        node.listening(true);
        node.width(0);
        node.height(0);
      };

      // Reset group transform
      resetNode(group);

      const groupPool = { ...state.groupAttrs };
      if (groupPool.children) delete groupPool.children;
      group.setAttrs(groupPool);

      const children = group.getChildren();
      if (state.childrenAttrs && Array.isArray(state.childrenAttrs)) {
        state.childrenAttrs.forEach((childAttr: any) => {
          // Try to find matching child by name or id
          const targetName = childAttr.name;
          const targetId = childAttr.id;
          // Also handle the case where childAttr is generic attrs
          const targetAttrs = childAttr.attrs || childAttr;
          const nameToFind = targetName || targetAttrs.name || targetAttrs.id;

          let targetChild: Konva.Node | undefined;

          if (nameToFind) {
            targetChild = children.find(c => c.name() === nameToFind || c.id() === nameToFind);
          }

          if (targetChild) {
            resetNode(targetChild);
            targetChild.setAttrs(targetAttrs);
          }
        });
      }

      layer?.batchDraw();
    } else {
      // Fallback to full render if no group state or no group
      this.render(entity);
    }
  }


  public createTransformCommand(
    entity: BaseEntity
  ): void {
    if (!this.backupState) {
      // console.warn("[EntityHandler] No backup state to create transform command");
      return;
    }

    const entityAny = entity as any;
    const group = entityAny.group as Konva.Group;

    // Capture End State
    const groupAttrs = group ? group.toObject().attrs : {};
    const childrenAttrs = group ? group.getChildren().map((c: any) => c.toObject().attrs) : [];

    const endState: State = {
      entity: {
        position: entity.center ? { x: entity.center.x, y: entity.center.y } : { x: 0, y: 0 },
        rotation: entityAny.rotation || 0,
        dimensions: {
          width: entityAny.width || 0,
          height: entityAny.height || 0,
          depth: entityAny.depth || 0
        },
        polygon: entityAny.polygon ? JSON.parse(JSON.stringify(entityAny.polygon)) : undefined,
        nodes: entityAny.nodes ? JSON.parse(JSON.stringify(entityAny.nodes)) : undefined,
        transform: entityAny.transform && typeof entityAny.transform.toArray === 'function' ? entityAny.transform.toArray() : undefined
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
}
