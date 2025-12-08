import { IEntity } from '../Interfaces/IEntity';
import { BaseItem, FittingItem, RoomItem, StairItem } from '../../Services';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { Category } from '../../Services';
import { RoomEntity } from '../Entity/RoomEntity';
import { FittingEntity } from '../Entity/FittingEntity';
import { StairEntity } from '../Entity/StairEntity';
import Konva from 'konva';
import { BaseEntity } from '../Entity/BaseEntity';
import { EntityCollection } from '../Entity/EntityCollection';
import { Point2D } from '../Utils/MathUtils';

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
   * Add entity vào đúng handler collection dựa trên category
   * Uses dynamic imports to avoid circular dependencies
   */
  static async addEntityToHandler(entity: BaseEntity): Promise<void> {
    switch (entity.category) {
      case Category.ROOM:
        const { RoomHandler } = await import('./RoomHandler');
        RoomHandler.getInstance().addEntity(entity as any);
        break;

      case Category.FITTING:
        const { FittingHandler } = await import('./FittingHandler');
        FittingHandler.getInstance().addEntity(entity as any);
        break;

      case Category.STAIR:
        const { StairHandler } = await import('./StairHandler');
        StairHandler.getInstance().addEntity(entity as any);
        break;

      default:
        console.warn(`[EntityHandler] No handler found for category: ${entity.category}`);
    }
  }

  /**
   * Tạo entity từ BaseItem (menu item)
   */
  static createFromItem(item: BaseItem): BaseEntity {
    switch (item.category) {
      case Category.ROOM:
        const roomEntity = new RoomEntity();
        roomEntity.setEntityByItem(item as RoomItem);
        return roomEntity;

      case Category.FITTING:
        const fittingEntity = new FittingEntity();
        fittingEntity.setEntityByItem(item as FittingItem);
        return fittingEntity;

      case Category.STAIR:
        const stairEntity = new StairEntity();
        stairEntity.setEntityByItem(item as StairItem);
        return stairEntity;

      default:
        throw new Error(`Unsupported category: ${item.category}`);
    }
  }

  static async createFromPosition(position: Point2D, item: BaseItem): Promise<BaseEntity> {
    let entity: BaseEntity;

    switch (item.category) {
      case Category.ROOM:
        const roomEntity = new RoomEntity();
        roomEntity.setEntityByItem(item as RoomItem);
        roomEntity.setPosition(position);
        entity = roomEntity;
        break;

      case Category.FITTING:
        const fittingEntity = new FittingEntity();
        fittingEntity.setEntityByItem(item as FittingItem);
        fittingEntity.setPosition(position);
        entity = fittingEntity;
        break;

      case Category.STAIR:
        const stairEntity = new StairEntity();
        stairEntity.setEntityByItem(item as StairItem);
        stairEntity.setPosition(position);
        entity = stairEntity;
        break;

      default:
        throw new Error(`Unsupported category: ${item.category}`);
    }

    await EntityHandler.addEntityToHandler(entity);

    return entity;
  }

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
    if (!this.isContextReady()) {
      console.warn(`[EntityHandler] Cannot render: context not ready`);
      return;
    }

    const entitiesToRender = entities || this.entities.items;
    entitiesToRender.forEach((entity: TEntity) => {
      if (this.validate(entity)) {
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
