// src/Optiframe/Handler/EquipmentHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { EquipmentEntity, FacilityEntity, RoomEntity } from '../Entity';
import { HandlerRegistry } from './HandlerRegistry';
import Konva from 'konva';
import * as THREE from 'three';
import { EquipmentItem, Category } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho EquipmentEntity
 * Xử lý tạo EquipmentEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class EquipmentHandler extends FacilityHandler {
  private static instance: EquipmentHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của EquipmentHandler
   * @returns EquipmentHandler instance
   */
  static getInstance(): EquipmentHandler {
    if (!EquipmentHandler.instance) {
      EquipmentHandler.instance = new EquipmentHandler();
      HandlerRegistry.getInstance().register(Category.EQUIPMENT, EquipmentHandler.instance);
    }
    return EquipmentHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (EquipmentHandler.instance) {
      EquipmentHandler.instance.clear();
      EquipmentHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): EquipmentEntity {
    const equipmentEntity = new EquipmentEntity();
    this.addEntity(equipmentEntity);
    return equipmentEntity;
  }

  getEntity(identifier: string): EquipmentEntity | null {
    return this.entities.getByIdentifier(identifier) as EquipmentEntity | null;
  }

  createFromJson(rawData: any, rotation: number): EquipmentEntity {
    const equipmentEntity = new EquipmentEntity();
    equipmentEntity.setEntityByItem(rawData);
    return equipmentEntity;
  }

  createFromPosition(position: Point2D, item: EquipmentItem): EquipmentEntity {
    const equipmentEntity = new EquipmentEntity();
    equipmentEntity.setEntityByItem(item as EquipmentItem);
    equipmentEntity.setPosition(position);
    // Convert stage position to local (meters)
    const localPos = {
      x: position.x / this.scale,
      y: position.y / -this.scale
    };
    // Detect room containment immediately
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler) {
      const roomEntity = roomHandler.findRoomContainingPoint(localPos.x, localPos.y);
      if (roomEntity) {
        equipmentEntity.project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
        equipmentEntity.attributes.project_room_id = equipmentEntity.project_room_id;
        equipmentEntity.parentIdentifier = roomEntity.identifier;
      }
    }

    this.addEntity(equipmentEntity);
    this.emitDataChangedEvent(equipmentEntity.id, equipmentEntity, true);
    return equipmentEntity;
  }

  createFromItem(item: EquipmentItem): EquipmentEntity {
    const equipmentEntity = new EquipmentEntity();
    equipmentEntity.setEntityByItem(item as EquipmentItem);
    return equipmentEntity;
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

    // Setup click listener riêng cho EquipmentHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearEquipmentSelection';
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
   * Override setupFacilityEventHandlers để truyền EquipmentEntity cụ thể
   */
  // protected setupFacilityEventHandlers(
  //   facilityGroup: Konva.Group,
  //   facility: FacilityEntity
  // ): void {
  //   const equipmentEntity = facility as EquipmentEntity;

  //   // Remove existing handlers to avoid duplicates
  //   facilityGroup.off('click');
  //   facilityGroup.off('dragstart');
  //   facilityGroup.off('dragmove');
  //   facilityGroup.off('dragend');
  //   facilityGroup.off('contextmenu');

  //   // Attach click handler to group
  //   facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
  //     this.handleClick(e, equipmentEntity);
  //   });

  //   facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragStart(e, equipmentEntity);
  //   });

  //   facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragMove(e, equipmentEntity);
  //   });

  //   facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragEnd(e, equipmentEntity);
  //   });

  //   facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
  //     this.handleContextMenu(e, equipmentEntity);
  //   });
  // }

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
    const equipmentEntity = facility as EquipmentEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const equipmentData = convertEntityToJson(equipmentEntity);
    const roomEntity = this.getParentEntity(equipmentEntity);

    this.eventBus?.emit('equipment-context-menu', {
      equipmentId: equipmentEntity.identifier || equipmentEntity.id,
      equipmentData: equipmentData,
      top: mousePos.y,
      left: mousePos.x,
      roomEntity: roomEntity || null,
    });
  }

  // getParentEntity and emitSelectedEvent are now handled by FacilityHandler base class

  /**
   * Emit deselected event
   */
  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('equipment-deselected', {
      equipmentId: identifier,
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
    const equipmentEntity = facility as EquipmentEntity;
    const equipmentData = convertEntityToJson(equipmentEntity);
    const roomEntity = this.getParentEntity(equipmentEntity);

    this.eventBus?.emit('equipment-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      equipment: equipmentData,
      roomId: roomId || null,
      roomEntity: roomEntity || null,
    });
  }

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const equipmentEntity = facility as EquipmentEntity;
    const equipmentData = convertEntityToJson(equipmentEntity);
    const roomEntity = this.getParentEntity(equipmentEntity);

    this.eventBus?.emit('equipment-resized', {
      id: facilityId,
      equipment: equipmentData,
      roomEntity: roomEntity || null,
    });
  }
}

