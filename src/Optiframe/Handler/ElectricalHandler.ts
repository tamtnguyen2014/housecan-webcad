// src/Optiframe/Handler/ElectricalHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { ElectricalEntity, FacilityEntity, RoomEntity } from '../Entity';
import { HandlerRegistry } from './HandlerRegistry';
import Konva from 'konva';
import * as THREE from 'three';
import { ElectricalItem, Category } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho ElectricalEntity
 * Xử lý tạo ElectricalEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class ElectricalHandler extends FacilityHandler {
  private static instance: ElectricalHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của ElectricalHandler
   * @returns ElectricalHandler instance
   */
  static getInstance(): ElectricalHandler {
    if (!ElectricalHandler.instance) {
      ElectricalHandler.instance = new ElectricalHandler();
      HandlerRegistry.getInstance().register(Category.ELECTRICAL, ElectricalHandler.instance);
    }
    return ElectricalHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (ElectricalHandler.instance) {
      ElectricalHandler.instance.clear();
      ElectricalHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): ElectricalEntity {
    const electricalEntity = new ElectricalEntity();
    this.addEntity(electricalEntity);
    return electricalEntity;
  }

  getEntity(identifier: string): ElectricalEntity | null {
    return this.entities.getByIdentifier(identifier) as ElectricalEntity | null;
  }

  createFromJson(rawData: any, rotation: number): ElectricalEntity {
    const electricalEntity = new ElectricalEntity();
    electricalEntity.setEntityByItem(rawData);
    return electricalEntity;
  }

  createFromPosition(position: Point2D, item: ElectricalItem): ElectricalEntity {
    const electricalEntity = new ElectricalEntity();
    electricalEntity.setEntityByItem(item as ElectricalItem);
    electricalEntity.setPosition(position);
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
        electricalEntity.project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
        electricalEntity.attributes.project_room_id = electricalEntity.project_room_id;
        electricalEntity.parentIdentifier = roomEntity.identifier;
      }
    }

    this.addEntity(electricalEntity);
    this.emitDataChangedEvent(electricalEntity.id, electricalEntity, true);
    return electricalEntity;
  }

  createFromItem(item: ElectricalItem): ElectricalEntity {
    const electricalEntity = new ElectricalEntity();
    electricalEntity.setEntityByItem(item as ElectricalItem);
    return electricalEntity;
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

    // Setup click listener riêng cho ElectricalHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearElectricalSelection';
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
   * Override setupFacilityEventHandlers để truyền ElectricalEntity cụ thể
   */
  // protected setupFacilityEventHandlers(
  //   facilityGroup: Konva.Group,
  //   facility: FacilityEntity
  // ): void {
  //   const electricalEntity = facility as ElectricalEntity;

  //   // Remove existing handlers to avoid duplicates
  //   facilityGroup.off('click');
  //   facilityGroup.off('dragstart');
  //   facilityGroup.off('dragmove');
  //   facilityGroup.off('dragend');
  //   facilityGroup.off('contextmenu');

  //   // Attach click handler to group
  //   facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
  //     this.handleClick(e, electricalEntity);
  //   });

  //   facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragStart(e, electricalEntity);
  //   });

  //   facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragMove(e, electricalEntity);
  //   });

  //   facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragEnd(e, electricalEntity);
  //   });

  //   facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
  //     this.handleContextMenu(e, electricalEntity);
  //   });
  // }

  // ============================================================================
  // Abstract Methods Implementation
  // ============================================================================

  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    const electricalEntity = facility as ElectricalEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const electricalData = convertEntityToJson(electricalEntity);
    const roomEntity = this.getParentEntity(electricalEntity);

    this.eventBus?.emit('electrical-context-menu', {
      electricalId: electricalEntity.identifier || electricalEntity.id,
      electricalData: electricalData,
      top: mousePos.y,
      left: mousePos.x,
      roomEntity: roomEntity || null,
    });
  }

  // getParentEntity and emitSelectedEvent are now handled by FacilityHandler base class

  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('electrical-deselected', {
      electricalId: identifier,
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
    const electricalEntity = facility as ElectricalEntity;
    const electricalData = convertEntityToJson(electricalEntity);
    const roomEntity = this.getParentEntity(electricalEntity);

    this.eventBus?.emit('electrical-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      electrical: electricalData,
      roomId: roomId || null,
      roomEntity: roomEntity || null,
    });
  }

  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const electricalEntity = facility as ElectricalEntity;
    const electricalData = convertEntityToJson(electricalEntity);
    const roomEntity = this.getParentEntity(electricalEntity);

    this.eventBus?.emit('electrical-resized', {
      id: facilityId,
      electrical: electricalData,
      roomEntity: roomEntity || null,
    });
  }
}

