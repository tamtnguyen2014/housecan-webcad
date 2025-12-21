import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { ObjectEntity, FacilityEntity, RoomEntity } from '../Entity';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { ObjectItem, FacilityItem, BaseItem } from '../../Services';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho ObjectEntity
 * Xử lý tạo ObjectEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class ObjectHandler extends FacilityHandler {
  private static instance: ObjectHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của ObjectHandler
   * @returns ObjectHandler instance
   */
  static getInstance(): ObjectHandler {
    if (!ObjectHandler.instance) {
      ObjectHandler.instance = new ObjectHandler();
    }
    return ObjectHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (ObjectHandler.instance) {
      ObjectHandler.instance.clear();
      ObjectHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): ObjectEntity {
    const objectEntity = new ObjectEntity();
    this.addEntity(objectEntity);
    return objectEntity;
  }

  getEntity(identifier: string): ObjectEntity | null {
    return this.entities.getByIdentifier(identifier) as ObjectEntity | null;
  }

  createFromJson(rawData: any, rotation: number): ObjectEntity {
    const objectEntity = new ObjectEntity();
    objectEntity.setEntityByItem(rawData);
    return objectEntity;
  }

  createFromPosition(position: Point2D, item: FacilityItem): ObjectEntity {
    const objectEntity = new ObjectEntity();
    objectEntity.setEntityByItem(item as FacilityItem);
    objectEntity.setPosition(position);
    this.addEntity(objectEntity);
    return objectEntity;
  }

  createFromItem(item: BaseItem): ObjectEntity {
    const objectEntity = new ObjectEntity();
    objectEntity.setEntityByItem(item as FacilityItem);
    return objectEntity;
  }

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

    // Setup click listener riêng cho ObjectHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearObjectSelection';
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
    // Gọi super để clear selectedIds và destroy transformer
    super.clearSelection();
  }

  // ============================================================================
  // Override Setup Event Handlers to Pass Specific Entity Type
  // ============================================================================

  /**
   * Override setupFacilityEventHandlers để truyền ObjectEntity cụ thể
   */
  protected setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const objectEntity = facility as ObjectEntity;
    
    // Remove existing handlers to avoid duplicates
    facilityGroup.off('click');
    facilityGroup.off('dragstart');
    facilityGroup.off('dragmove');
    facilityGroup.off('dragend');
    facilityGroup.off('contextmenu');

    // Attach click handler to group
    facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, objectEntity);
    });

    facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, objectEntity);
    });

    // Override dragmove
    facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, objectEntity);
      this.detectEntityContainment(facilityGroup, objectEntity);
    });

    // Override dragend
    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, objectEntity);
      this.detectEntityContainment(facilityGroup, objectEntity);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, objectEntity);
    });
  }

  // ============================================================================
  // Override Transformer Methods
  // ============================================================================

  /**
   * Create transformer for object
   * Override để đảm bảo transformer được tạo đúng cách cho object
   */
  protected createTransformer(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    console.log('[OBJECT TRANSFORMER] Creating transformer for object', {
      facilityId: facility.identifier,
      targetNodeType: targetNode.className,
      targetNodeName: targetNode.name(),
    });
    
    // Gọi parent để tạo transformer với config mặc định
    super.createTransformer(targetNode, facilityGroup, facility);
  }

  // ============================================================================
  // Abstract Methods Implementation
  // ============================================================================

  /**
   * Handle context menu
   */
  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    const objectEntity = facility as ObjectEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const objectData = convertEntityToJson(objectEntity);
    const roomEntity = this.getRoomEntityFromParent(objectEntity);
    
    this.eventBus?.emit('object-context-menu', {
      objectId: objectEntity.identifier || objectEntity.id,
      objectData: objectData,
      top: mousePos.y,
      left: mousePos.x,
      roomEntity: roomEntity || null,
    });
  }

  /**
   * Get roomEntity from parent identifier
   */
  private getRoomEntityFromParent(facility: FacilityEntity): RoomEntity | null {
    if (!facility.parentIdentifier) {
      return null;
    }
    const roomHandler = RoomHandler.getInstance();
    return roomHandler.getEntity(facility.parentIdentifier) || null;
  }

  /**
   * Emit selected event
   */
  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    const objectEntity = this.getEntity(identifier);
    const objectJson = objectEntity ? convertEntityToJson(objectEntity) : facilityData;
    const roomEntity = objectEntity ? this.getRoomEntityFromParent(objectEntity) : null;
    
    this.eventBus?.emit('object-selected', {
      objectId: identifier,
      objectData: objectJson,
      roomEntity: roomEntity || null,
    });
  }

  /**
   * Emit deselected event
   */
  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('object-deselected', {
      objectId: identifier,
    });
  }

  /**
   * Emit moved event
   */
  protected emitMovedEvent(
    facilityId: string,
    x: number,
    y: number,
    rotation: number,
    facility: FacilityEntity,
    roomId: string | null
  ): void {
    const objectEntity = facility as ObjectEntity;
    const objectData = convertEntityToJson(objectEntity);
    const roomEntity = this.getRoomEntityFromParent(objectEntity);
    
    this.eventBus?.emit('object-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      object: objectData,
      roomId: roomId || null,
      roomEntity: roomEntity || null,
    });
  }

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const objectEntity = facility as ObjectEntity;
    const objectData = convertEntityToJson(objectEntity);
    const roomEntity = this.getRoomEntityFromParent(objectEntity);
    
    this.eventBus?.emit('object-resized', {
      id: facilityId,
      object: objectData,
      roomEntity: roomEntity || null,
    });
  }
}
