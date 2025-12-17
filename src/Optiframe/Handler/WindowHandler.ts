// src/Optiframe/Handler/WindowHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { WindowEntity, FacilityEntity } from '../Entity';
import Konva from 'konva';
import * as THREE from 'three';
import { WindowItem } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';

/**
 * Handler cho WindowEntity
 * Xử lý tạo WindowEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class WindowHandler extends FacilityHandler {
  private static instance: WindowHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của WindowHandler
   * @returns WindowHandler instance
   */
  static getInstance(): WindowHandler {
    if (!WindowHandler.instance) {
      WindowHandler.instance = new WindowHandler();
    }
    return WindowHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (WindowHandler.instance) {
      WindowHandler.instance.clear();
      WindowHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): WindowEntity {
    const windowEntity = new WindowEntity();
    this.addEntity(windowEntity);
    return windowEntity;
  }

  getEntity(identifier: string): WindowEntity | null {
    return this.entities.getByIdentifier(identifier) as WindowEntity | null;
  }

  createFromJson(rawData: any, rotation: number): WindowEntity {
    const windowEntity = new WindowEntity();
    windowEntity.setEntityByItem(rawData);
    return windowEntity;
  }

  createFromPosition(position: Point2D, item: WindowItem): WindowEntity {
    const windowEntity = new WindowEntity();
    windowEntity.setEntityByItem(item as WindowItem);
    windowEntity.setPosition(position);
    this.addEntity(windowEntity);
    return windowEntity;
  }
  
  createFromItem(item: WindowItem): WindowEntity {
    const windowEntity = new WindowEntity();
    windowEntity.setEntityByItem(item as WindowItem);
    return windowEntity;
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

    // Setup click listener riêng cho WindowHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearWindowSelection';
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
   * Override setupFacilityEventHandlers để truyền WindowEntity cụ thể
   */
  protected setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const windowEntity = facility as WindowEntity;
    
    // Remove existing handlers to avoid duplicates
    facilityGroup.off('click');
    facilityGroup.off('dragstart');
    facilityGroup.off('dragmove');
    facilityGroup.off('dragend');
    facilityGroup.off('contextmenu');

    // Attach click handler to group
    facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, windowEntity);
    });

    facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, windowEntity);
    });

    facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, windowEntity);
      this.detectEntityContainment(facilityGroup, windowEntity);
    });

    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, windowEntity);
      this.detectEntityContainment(facilityGroup, windowEntity);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, windowEntity);
    });
  }

  // ============================================================================
  // Abstract Methods Implementation
  // ============================================================================

  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    const windowEntity = facility as WindowEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    this.eventBus?.emit('window-context-menu', {
      windowId: windowEntity.identifier || windowEntity.id,
      windowData: this.convertEntityToRawData(windowEntity),
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    this.eventBus?.emit('window-selected', {
      windowId: identifier,
      windowData: facilityData,
    });
  }

  protected emitDeselectedEvent(identifier: string | null): void {
    this.eventBus?.emit('window-deselected', {
      windowId: identifier,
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
    const windowEntity = facility as WindowEntity;
    this.eventBus?.emit('window-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      window: this.convertEntityToRawData(windowEntity),
      roomId: roomId || null,
    });
  }

  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const windowEntity = facility as WindowEntity;
    const windowData = this.convertEntityToRawData(windowEntity);
    
    this.eventBus?.emit('window-resized', {
      id: facilityId,
      window: windowData,
    });
  }
}

