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
  private containmentState: Map<string, string | null> = new Map();
  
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

  addEntity(entity: TEntity): void {
    this.entities.add(entity);
  }

  /**
   * Add entity vào đúng handler collection dựa trên category
   */
  static addEntityToHandler(entity: BaseEntity): void {
    switch (entity.category) {
      case Category.ROOM:
        const { RoomHandler } = require('./RoomHandler');
        RoomHandler.getInstance().addEntity(entity as any);
        break;

      case Category.FITTING:
        const { FittingHandler } = require('./FittingHandler');
        FittingHandler.getInstance().addEntity(entity as any);
        break;

      case Category.STAIR:
        const { StairHandler } = require('./StairHandler');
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

  static createFromPosition(position: Point2D, item: BaseItem): BaseEntity {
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

    EntityHandler.addEntityToHandler(entity);
    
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

  /**
   * Render entity lên Konva
   */
  render(entity: TEntity): void {
    console.log(`[EntityHandler] render() called for entity:`, {
      identifier: entity.identifier,
      name: entity.name,
      category: entity.category,
      isContextReady: this.isContextReady(),
      isValid: this.validate(entity),
      scale: this.scale
    });

    if (!this.isContextReady() || !this.validate(entity)) {
      console.warn(`[EntityHandler] Cannot render entity: context not ready or invalid entity`, {
        isContextReady: this.isContextReady(),
        isValid: this.validate(entity)
      });
      return;
    }

    const entityGroup = (entity as any).render(this.scale);

    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();
      
      if (currentParent !== this.konvaGroup) {
        this.konvaGroup?.add(entityGroup);
        console.log(`[EntityHandler] Entity group added to konvaGroup:`, this.konvaGroup);
      } else {
        console.log(`[EntityHandler] Entity group already in konvaGroup, content updated`);
      }
      
      this.attachContainmentHandlers(entityGroup, entity);
      
      setTimeout(() => {
        console.log('[🔄 EntityHandler] Detecting containment for newly created entity:', {
          entityId: entity.identifier,
          entityName: entity.name,
          entityCategory: entity.category,
        });
        this.detectEntityContainment(entityGroup, entity);
      }, 0);
      
      this.konvaLayer?.batchDraw();
      console.log('Konva layer: ', this.konvaLayer);
    } else {
      console.warn(`[EntityHandler] Entity.render() did not return a valid Konva.Group:`, entity.identifier, entityGroup);
    }
  }

  /**
   * Render tất cả entities
   */
  renderAll(entities?: TEntity[]): void {
    console.log(`[EntityHandler] renderAll called`, {
      isContextReady: this.isContextReady(),
      entitiesCount: this.entities.items.length,
      hasEntitiesParam: !!entities,
      entitiesParamCount: entities?.length || 0
    });

    if (!this.isContextReady()) {
      console.warn(`[EntityHandler] Cannot render: context not ready`, {
        hasEventBus: !!this.eventBus,
        hasKonvaGroup: !!this.konvaGroup,
        hasKonvaLayer: !!this.konvaLayer,
        scale: this.scale
      });
      return;
    }

    const entitiesToRender = entities || this.entities.items;
    console.log('Entities to render: ', entitiesToRender);
    console.log(`[EntityHandler] Rendering ${entitiesToRender.length} entities`);
    entitiesToRender.forEach((entity: TEntity) => {
      const entityCenter = (entity as any).center;
      console.log(`[EntityHandler] Rendering entity:`, {
        identifier: entity.identifier,
        name: entity.name,
        category: entity.category,
        center: entityCenter,
        isValid: this.validate(entity)
      });
      
      if (this.validate(entity)) {
        console.log('[EntityHandler] Rendering entity:', entity.identifier, 'at position:', entityCenter);
        this.render(entity);
      } else {
        console.warn(`[EntityHandler] Entity validation failed:`, entity.identifier);
      }
    });

    this.konvaLayer?.batchDraw();
    console.log(`[EntityHandler] renderAll completed`, this.konvaLayer);
  }

  clear(): void {
    this.entities.clear();
    this.containmentState.clear();
  }

  /**
   * Gắn event handlers để detect room containment khi drag entity
   */
  private attachContainmentHandlers(
    entityGroup: Konva.Group,
    entity: TEntity
  ): void {
    if (!this.shouldDetectContainment(entity)) {
      return;
    }

    entityGroup.on('dragmove', () => {
      console.log('[🔄 EntityHandler] Drag move detected, checking containment...');
      this.detectEntityContainment(entityGroup, entity);
    });

    entityGroup.on('dragend', () => {
      console.log('[🔄 EntityHandler] Drag end detected, updating position and checking containment...');
      
      const newPosition = this.getEntityStagePosition(entityGroup, entity);
      
      if (entity && 'center' in entity) {
        (entity as any).center = { x: newPosition.x, y: newPosition.y };
        console.log('[✅ EntityHandler] Updated entity center after drag:', {
          entityId: entity.identifier,
          newCenter: newPosition,
        });
      }
      
      this.detectEntityContainment(entityGroup, entity);
    });
  }

  /**
   * Kiểm tra xem entity có cần detect containment không
   */
  private shouldDetectContainment(entity: TEntity): boolean {
    return (
      entity.category === Category.FITTING ||
      entity.category === Category.STAIR ||
      entity.category === Category.EQUIPMENT ||
      entity.category === Category.ELECTRICAL ||
      entity.category === Category.VENTILATION_EQUIPMENT
    );
  }

  /**
   * Detect room containment cho entity
   */
  private detectEntityContainment(
    entityGroup: Konva.Group,
    entity: TEntity
  ): void {
    if (!this.shouldDetectContainment(entity)) {
      return;
    }

    const position = this.getEntityStagePosition(entityGroup, entity);
    
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    
    const nextContainerId = roomEntity?.identifier ?? null;
    const previousContainerId = this.containmentState.get(entity.identifier) ?? null;
    
    if (previousContainerId === nextContainerId) {
      return;
    }

    this.containmentState.set(entity.identifier, nextContainerId);
    
    if (entity && 'parentIdentifier' in entity) {
      (entity as any).parentIdentifier = nextContainerId || '';
    }
    if (this.eventBus && roomEntity) {
      const roomMetadata = this.extractRoomMetadata(roomEntity);
      this.eventBus.emit('entity-container-detected', {
        id: entity.identifier,
        category: entity.category,
        entityName: entity.name,
        position: { x: position.x, y: position.y },
        container: roomMetadata,
      });
      
      console.log('[📤 EntityHandler] Emitted entity-container-detected event with room metadata:', {
        entityId: entity.identifier,
        entityName: entity.name,
        roomMetadata,
      });
    }

    console.log('[✅ EntityHandler] Containment detected:', {
      entityId: entity.identifier,
      entityName: entity.name,
      entityCategory: entity.category,
      position: { x: position.x, y: position.y },
      containerId: nextContainerId,
      containerName: roomEntity?.name,
      previousContainerId,
    });
  }

  /**
   * Lấy stage position của entity từ Konva group
   */
  private getEntityStagePosition(
    entityGroup: Konva.Group,
    entity: TEntity
  ): { x: number; y: number } {
    const center = {
      x: entityGroup.x(),
      y: entityGroup.y(),
    };
    
    return {
      x: center.x,
      y: center.y,
    };
  }

  /**
   * Extract metadata từ RoomEntity
   */
  private extractRoomMetadata(roomEntity: any): any {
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

  /**
   * Tạo entity từ JSON data (khi load từ file)
   */
  abstract createFromJson(rawData: any, rotation: number): TEntity;
}
