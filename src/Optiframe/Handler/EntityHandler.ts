// src/Optiframe/Handler/EntityHandler.ts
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
 * CHỈ chứa các abstract methods thực sự chung cho TẤT CẢ entities
 */
export abstract class EntityHandler<TEntity extends IEntity> {
  protected eventBus?: EventBus;
  protected scale: number = 100;
  protected konvaLayer?: Konva.Layer;
  protected konvaGroup?: Konva.Group;
  protected entities: EntityCollection<TEntity> =
    new EntityCollection<TEntity>();
  /**
   * Set rendering context (EventBus, scale, konvaGroup)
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

  // ========== CONCRETE METHODS (dùng switch case) ==========

  addEntity(entity: TEntity): void {
    this.entities.add(entity);
  }

  /**
   * Static helper method để add entity vào đúng handler collection
   * Dựa trên category của entity để tìm handler tương ứng
   */
  static addEntityToHandler(entity: BaseEntity): void {
    // Lazy import để tránh circular dependency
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
   * Sử dụng switch case để phân loại category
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

      // Thêm các cases khác khi có Entity classes tương ứng
      // case Category.EQUIPMENT:
      //   return new EquipmentEntity(item as any) as TEntity;
      // case Category.ELECTRICAL:
      //   return new ElectricalEntity(item as any) as TEntity;
      // case Category.VENTILATION_EQUIPMENT:
      //   return new VentilationEquipmentEntity(item as any) as TEntity;
      // case Category.WINDOW:
      //   return new WindowEntity(item as any) as TEntity;
      // case Category.STRUCTURE:
      //   return new StructureEntity(item as any) as TEntity;
      // case Category.SHAPE:
      //   return new ShapeEntity(item as any) as TEntity;
      // case Category.OBJECT:
      //   return new ObjectEntity(item as any) as TEntity;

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

    // Tự động add entity vào đúng handler collection
    EntityHandler.addEntityToHandler(entity);
    
    return entity;
  }

  // ========== CONCRETE METHODS (generic implementation) ==========

  /**
   * Validate entity data
   * Generic validation cho tất cả entities
   * Các handler con có thể override để thêm validation riêng
   */
  validate(entity: TEntity): boolean {
    // Basic validation: entity phải có identifier và name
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
   * Generic render: gọi entity.render(scale) và add vào konvaGroup
   * Các handler con có thể override để thêm logic riêng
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

    // Gọi entity.render() để lấy Konva.Group
    console.log(`[EntityHandler] Calling entity.render(${this.scale}) for:`, entity.identifier);
    const entityGroup = (entity as any).render(this.scale);
    
    console.log(`[EntityHandler] entity.render() returned:`, {
      hasGroup: !!entityGroup,
      isKonvaGroup: entityGroup instanceof Konva.Group,
      groupId: entityGroup?.id(),
      groupName: entityGroup?.name()
    });

    if (entityGroup && entityGroup instanceof Konva.Group) {
      // Add vào konvaGroup (container cho tất cả entities)      console.log(`[EntityHandler] Entity group added to konvaGroup. Children count:`, this.konvaGroup?.children.length);
      // Batch draw để update layer
      //this.konvaLayer?.add(entityGroup);
      this.konvaGroup?.add(entityGroup);
      this.konvaLayer?.batchDraw();
    } else {
      console.warn(`[EntityHandler] Entity.render() did not return a valid Konva.Group:`, entity.identifier, entityGroup);
    }
  }

  /**
   * Render tất cả entities
   * Nếu không có entities parameter, dùng this.entities
   * Các handler con có thể override để thêm logic riêng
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

    // Clear old containers trước khi render
    this.konvaGroup?.destroyChildren();

    // Dùng entities từ parameter hoặc this.entities.items
    const entitiesToRender = entities || this.entities.items;

    console.log(`[EntityHandler] Rendering ${entitiesToRender.length} entities`);

    // Render từng entity
    entitiesToRender.forEach((entity: TEntity) => {
      console.log(`[EntityHandler] Rendering entity:`, {
        identifier: entity.identifier,
        name: entity.name,
        category: entity.category,
        isValid: this.validate(entity)
      });
      
      if (this.validate(entity)) {
        this.render(entity);
      } else {
        console.warn(`[EntityHandler] Entity validation failed:`, entity.identifier);
      }
    });

    // Batch draw để update layer
    this.konvaLayer?.batchDraw();
    console.log(`[EntityHandler] renderAll completed`);
  }

  clear(): void {
    this.entities.clear();
  }

  // ========== ABSTRACT METHODS (chỉ những methods thực sự chung) ==========

  /**
   * Tạo entity từ JSON data (khi load từ file)
   * Tất cả entities đều có thể load từ JSON
   */
  abstract createFromJson(rawData: any, rotation: number): TEntity;
}
