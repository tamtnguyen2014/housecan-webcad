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

    // Setup click listener để clear selection khi click vào vùng trống
    const stage = konvaLayer.getStage();
    if (stage) {
      stage.off('click.clearEntitySelection');
      stage.on('click.clearEntitySelection', (e: Konva.KonvaEventObject<MouseEvent>) => {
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
            this.selectedIds.clear();
            this.destroyTransformer();
            this.konvaLayer?.batchDraw();
            
            // Emit event để notify UI
            this.eventBus?.emit('entity-deselected', {
              entityId: null,
            });
          }
        }
      });
    }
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
  render(entity: TEntity): void {
    if (!this.isContextReady() || !this.validate(entity)) {
      console.warn(`[EntityHandler] Cannot render entity: context not ready or invalid entity`);
      return;
    }

    const entityGroup = (entity as any).render(this.scale);
    
    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();
      
      if (currentParent !== this.konvaGroup) {
        this.konvaGroup?.add(entityGroup);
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
    console.log(`[EntityHandler.renderAll] Entities to render: ${entitiesToRender.length}`);
    entitiesToRender.forEach((entity: TEntity) => {
      if (this.validate(entity)) {
        console.log(`[EntityHandler.renderAll] Rendering entity: ${entity.identifier}`);
        this.render(entity);
      } else {
        console.warn(`[EntityHandler] Entity validation failed:`, entity.identifier);
      }
    });

    this.konvaLayer?.batchDraw();
  }

  clear(): void {
    this.entities.clear();
  }

  /**
   * Destroy transformer - helper method chung cho tất cả handlers
   */
  protected destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  /**
   * Clear selection - default implementation
   * Clear selectedIds, destroy transformer, remove event listener, và emit event
   */
  clearSelection(): void {
    // Remove event listener
    const stage = this.konvaLayer?.getStage();
    if (stage) {
      stage.off('click.clearEntitySelection');
    }
    
    // Clear selectedIds
    this.selectedIds.clear();
    
    // Destroy transformer
    this.destroyTransformer();
    
    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });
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
}
