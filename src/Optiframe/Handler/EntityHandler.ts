import { IEntity } from '../Interfaces';
import { BaseItem, FittingItem, RoomItem, StairItem, Category } from '../../Services';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { RoomEntity, FittingEntity, StairEntity, BaseEntity, EntityCollection } from '../Entity';
import Konva from 'konva';
import { Point2D } from '../Utils';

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
      console.warn(`[EntityHandler] Entity.render() did not return a valid Konva.Group:`, entity.identifier);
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
  deleteEntity(identifier: string): boolean {
    const entity = this.entities.getByIdentifier(identifier);
    if (!entity) {
      console.warn(`[EntityHandler] Entity not found for removal:`, identifier);
      return false;
    }

    // Destroy Konva group if exists
    const entityWithGroup = entity as any;
    if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group) {
      entityWithGroup.group.destroy();
    }

    // Remove from collection
    this.entities.remove(entity);

    // Redraw layer
    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }

    console.log(`[EntityHandler] Entity removed:`, identifier);
    return true;
  }

  removeEntity(identifier: string): boolean {
    const entity = this.entities.getByIdentifier(identifier);
    if (!entity) {
      console.warn(`[EntityHandler] Entity not found for removal:`, identifier);
      return false;
    }

    // Destroy Konva group if exists
    const entityWithGroup = entity as any;
    if (entityWithGroup.group && entityWithGroup.group instanceof Konva.Group) {
      entityWithGroup.group.destroy();
    }

    // Remove from collection
    entity.isRemoved = true;
    this.removedEntities.add(entity);
    this.entities.remove(entity);

    // Redraw layer
    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }

    console.log(`[EntityHandler] Entity removed:`, identifier);
    return true;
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

}
