// src/Optiframe/Handler/VentilationEquipmentHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { VentilationEquipmentEntity, FacilityEntity, RoomEntity } from '../Entity';
import Konva from 'konva';
import * as THREE from 'three';
import { VentilationItem } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho VentilationEquipmentEntity
 * Xử lý tạo VentilationEquipmentEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class VentilationEquipmentHandler extends FacilityHandler {
  private static instance: VentilationEquipmentHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của VentilationEquipmentHandler
   * @returns VentilationEquipmentHandler instance
   */
  static getInstance(): VentilationEquipmentHandler {
    if (!VentilationEquipmentHandler.instance) {
      VentilationEquipmentHandler.instance = new VentilationEquipmentHandler();
    }
    return VentilationEquipmentHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (VentilationEquipmentHandler.instance) {
      VentilationEquipmentHandler.instance.clear();
      VentilationEquipmentHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): VentilationEquipmentEntity {
    const ventilationEquipmentEntity = new VentilationEquipmentEntity();
    this.addEntity(ventilationEquipmentEntity);
    return ventilationEquipmentEntity;
  }

  getEntity(identifier: string): VentilationEquipmentEntity | null {
    return this.entities.getByIdentifier(identifier) as VentilationEquipmentEntity | null;
  }

  createFromJson(rawData: any, rotation: number): VentilationEquipmentEntity {
    const ventilationEquipmentEntity = new VentilationEquipmentEntity();
    ventilationEquipmentEntity.setEntityByItem(rawData);
    return ventilationEquipmentEntity;
  }

  createFromPosition(position: Point2D, item: VentilationItem): VentilationEquipmentEntity {
    const ventilationEquipmentEntity = new VentilationEquipmentEntity();
    ventilationEquipmentEntity.setEntityByItem(item as VentilationItem);
    ventilationEquipmentEntity.setPosition(position);
    this.addEntity(ventilationEquipmentEntity);
    return ventilationEquipmentEntity;
  }
  
  createFromItem(item: VentilationItem): VentilationEquipmentEntity {
    const ventilationEquipmentEntity = new VentilationEquipmentEntity();
    ventilationEquipmentEntity.setEntityByItem(item as VentilationItem);
    return ventilationEquipmentEntity;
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

    // Setup click listener riêng cho VentilationEquipmentHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearVentilationEquipmentSelection';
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
   * Override setupFacilityEventHandlers để truyền VentilationEquipmentEntity cụ thể
   */
  protected setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const ventilationEquipmentEntity = facility as VentilationEquipmentEntity;
    
    // Remove existing handlers to avoid duplicates
    facilityGroup.off('click');
    facilityGroup.off('dragstart');
    facilityGroup.off('dragmove');
    facilityGroup.off('dragend');
    facilityGroup.off('contextmenu');

    // Attach click handler to group
    facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, ventilationEquipmentEntity);
    });

    facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, ventilationEquipmentEntity);
    });

    facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, ventilationEquipmentEntity);
      this.detectEntityContainment(facilityGroup, ventilationEquipmentEntity);
    });

    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, ventilationEquipmentEntity);
      this.detectEntityContainment(facilityGroup, ventilationEquipmentEntity);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, ventilationEquipmentEntity);
    });
  }

  // ============================================================================
  // Abstract Methods Implementation
  // ============================================================================

  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    const ventilationEquipmentEntity = facility as VentilationEquipmentEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const ventilationEquipmentData = convertEntityToJson(ventilationEquipmentEntity);
    const roomEntity = this.getRoomEntityFromParent(ventilationEquipmentEntity);
    
    this.eventBus?.emit('ventilation-equipment-context-menu', {
      ventilationEquipmentId: ventilationEquipmentEntity.identifier || ventilationEquipmentEntity.id,
      ventilationEquipmentData: ventilationEquipmentData,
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

  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    const ventilationEquipmentEntity = this.getEntity(identifier);
    const ventilationEquipmentJson = ventilationEquipmentEntity ? convertEntityToJson(ventilationEquipmentEntity) : facilityData;
    const roomEntity = ventilationEquipmentEntity ? this.getRoomEntityFromParent(ventilationEquipmentEntity) : null;
    
    this.eventBus?.emit('ventilation-equipment-selected', {
      ventilationEquipmentId: identifier,
      ventilationEquipmentData: ventilationEquipmentJson,
      roomEntity: roomEntity || null,
    });
  }

  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('ventilation-equipment-deselected', {
      ventilationEquipmentId: identifier,
    });
  }

  protected emitMovedEvent(
    facilityId: string,
    x: number,
    y: number,
    rotation: number,
    facility: FacilityEntity,
    roomId: string | null
  ): void {
    const ventilationEquipmentEntity = facility as VentilationEquipmentEntity;
    const ventilationEquipmentData = convertEntityToJson(ventilationEquipmentEntity);
    const roomEntity = this.getRoomEntityFromParent(ventilationEquipmentEntity);
    
    this.eventBus?.emit('ventilation-equipment-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      ventilationEquipment: ventilationEquipmentData,
      roomId: roomId || null,
      roomEntity: roomEntity || null,
    });
  }

  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const ventilationEquipmentEntity = facility as VentilationEquipmentEntity;
    const ventilationEquipmentData = convertEntityToJson(ventilationEquipmentEntity);
    const roomEntity = this.getRoomEntityFromParent(ventilationEquipmentEntity);
    
    this.eventBus?.emit('ventilation-equipment-resized', {
      id: facilityId,
      ventilationEquipment: ventilationEquipmentData,
      roomEntity: roomEntity || null,
    });
  }
}

