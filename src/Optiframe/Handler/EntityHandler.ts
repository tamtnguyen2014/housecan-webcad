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
// Không cần import FloorPlan và FurnitureContainmentHelper nữa
// Sẽ dùng RoomHandler để tìm room container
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
  private containmentState: Map<string, string | null> = new Map(); // Track containment state
  
  /**
   * Set rendering context (EventBus, scale, konvaGroup, konvaLayer)
   * Không cần floorPlan nữa, sẽ dùng RoomHandler để tìm room container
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
    // Đối với RoomEntity, kiểm tra cluster mode để quyết định có vẽ tường hay không
    // let drawWalls = true;
    // if (entity.category === Category.ROOM) {
    //   const { RoomHandler } = require('./RoomHandler');
    //   const roomHandler = RoomHandler.getInstance();
    //   drawWalls = !roomHandler.isRoomClusterModeEnabled();
    // }
    
    // console.log(`[EntityHandler] Calling entity.render(${this.scale}, drawWalls=${drawWalls}) for:`, entity.identifier);
    const entityGroup = (entity as any).render(this.scale);
    
    // console.log(`[EntityHandler] entity.render() returned:`, {
    //   hasGroup: !!entityGroup,
    //   isKonvaGroup: entityGroup instanceof Konva.Group,
    //   groupId: entityGroup?.id(),
    //   groupName: entityGroup?.name()
    // });

    if (entityGroup && entityGroup instanceof Konva.Group) {
      // ✅ Kiểm tra xem group đã được add vào parent chưa (tránh add duplicate)
      const currentParent = entityGroup.getParent();
      
      if (currentParent !== this.konvaGroup) {
        // Add vào konvaGroup (container cho tất cả entities)        
        this.konvaGroup?.add(entityGroup);
        console.log(`[EntityHandler] Entity group added to konvaGroup:`, this.konvaGroup);
      } else {
        // Group đã có trong konvaGroup, chỉ cần update nội dung (không cần destroy/add lại)
        console.log(`[EntityHandler] Entity group already in konvaGroup, content updated`);
      }
      
      // ✅ Gắn event handlers để detect room containment khi drag
      this.attachContainmentHandlers(entityGroup, entity);
      
      // ✅ Detect containment ngay khi tạo mới entity (click place)
      // Sử dụng setTimeout để đảm bảo group đã được add vào layer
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

    // ⚠️ KHÔNG clear children ở đây vì có thể có entities từ flow cũ (RoomRenderer, etc.)
    // Chỉ clear children của entities được quản lý bởi handler này
    // this.konvaGroup?.destroyChildren(); // ❌ Comment out để không xóa entities từ flow cũ

    // Dùng entities từ parameter hoặc this.entities.items
    const entitiesToRender = entities || this.entities.items;
    console.log('Entities to render: ', entitiesToRender);

    console.log(`[EntityHandler] Rendering ${entitiesToRender.length} entities`);

    // Render từng entity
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

    // Batch draw để update layer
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
    // Chỉ detect containment cho các entity có thể nằm trong room (facility entities)
    if (!this.shouldDetectContainment(entity)) {
      return;
    }

    // Gắn dragmove để detect containment trong khi drag
    entityGroup.on('dragmove', () => {
      console.log('[🔄 EntityHandler] Drag move detected, checking containment...');
      this.detectEntityContainment(entityGroup, entity);
    });

    // Gắn dragend để detect containment và update entity position sau khi drag xong
    entityGroup.on('dragend', () => {
      console.log('[🔄 EntityHandler] Drag end detected, updating position and checking containment...');
      
      // ✅ Update entity.center để sync với Konva group position
      // Lấy position từ Konva group (đã được transform theo scale)
      const newPosition = this.getEntityStagePosition(entityGroup, entity);
      
      // Update center của entity (nếu entity có center property)
      if (entity && 'center' in entity) {
        (entity as any).center = { x: newPosition.x, y: newPosition.y };
        console.log('[✅ EntityHandler] Updated entity center after drag:', {
          entityId: entity.identifier,
          newCenter: newPosition,
        });
      }
      
      // Detect containment sau khi update position
      this.detectEntityContainment(entityGroup, entity);
    });
  }

  /**
   * Kiểm tra xem entity có cần detect containment không
   */
  private shouldDetectContainment(entity: TEntity): boolean {
    // Chỉ detect cho facility entities (fitting, stair, equipment, etc.)
    // Không detect cho room entity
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
   * Sử dụng RoomHandler để tìm room container thay vì floorPlan
   */
  private detectEntityContainment(
    entityGroup: Konva.Group,
    entity: TEntity
  ): void {
    if (!this.shouldDetectContainment(entity)) {
      return;
    }

    // Lấy position của entity từ Konva group
    const position = this.getEntityStagePosition(entityGroup, entity);
    
    // ✅ Dùng RoomHandler để tìm room container (thay vì floorPlan)
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    
    const nextContainerId = roomEntity?.identifier ?? null;
    const previousContainerId = this.containmentState.get(entity.identifier) ?? null;
    
    // Nếu không thay đổi, không cần update
    if (previousContainerId === nextContainerId) {
      return;
    }

    // Cập nhật containment state
    this.containmentState.set(entity.identifier, nextContainerId);
    
    // Cập nhật parentIdentifier của entity
    if (entity && 'parentIdentifier' in entity) {
      (entity as any).parentIdentifier = nextContainerId || '';
    }

    // Emit event để notify các component khác với đầy đủ metadata của roomEntity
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
    // Lấy position từ Konva group (đã được transform theo scale)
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
   * Extract đầy đủ metadata từ RoomEntity
   */
  private extractRoomMetadata(roomEntity: any): any {
    return {
      // Basic properties
      identifier: roomEntity.identifier,
      id: roomEntity.id,
      name: roomEntity.name,
      category: roomEntity.category,
      
      // Room-specific properties
      wallColor: roomEntity.wallColor,
      backgroundColor: roomEntity.backgroundColor,
      status: roomEntity.status,
      story: roomEntity.story,
      areaSquareMeters: roomEntity.areaSquareMeters,
      
      // Geometry properties
      center: roomEntity.center,
      polygon: roomEntity.polygon,
      polygonLength: roomEntity.polygon?.length || 0,
      
      // Transform properties
      transform: roomEntity.transform ? roomEntity.transform.toArray() : null,
      rotation: roomEntity.rotation,
      scale: roomEntity.scale,
      
      // Relationship properties
      parentIdentifier: roomEntity.parentIdentifier,
      hasParent: !!roomEntity.parent,
      
      // Collection properties
      entitiesCount: roomEntity.entities?.items?.length || 0,
      
      // Metadata và attributes
      metaData: roomEntity.metaData || {},
      attributes: roomEntity.attributes || {},
      
      // Image path
      imagePath: roomEntity.imagePath,
    };
  }

  // ========== ABSTRACT METHODS (chỉ những methods thực sự chung) ==========

  /**
   * Tạo entity từ JSON data (khi load từ file)
   * Tất cả entities đều có thể load từ JSON
   */
  abstract createFromJson(rawData: any, rotation: number): TEntity;
}
