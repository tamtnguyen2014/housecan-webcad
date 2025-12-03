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

  /**
   * Tạo entity từ BaseItem (menu item)
   * Sử dụng switch case để phân loại category
   */
  createFromItem(item: BaseItem): BaseEntity {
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

  // ========== ABSTRACT METHODS (chỉ những methods thực sự chung) ==========

  /**
   * Tạo entity từ JSON data (khi load từ file)
   * Tất cả entities đều có thể load từ JSON
   */
  abstract createFromJson(rawData: any, rotation: number): TEntity;

  /**
   * Validate entity data
   * Tất cả entities đều cần validate
   */
  abstract validate(entity: TEntity): boolean;

  /**
   * Render entity lên Konva
   * Tất cả entities đều cần render
   */
  abstract render(entity: TEntity): void;

  /**
   * Render tất cả entities
   * Tất cả entities đều cần render all
   */
  abstract renderAll(entities: TEntity[]): void;
}
