// src/Optiframe/Handler/StairHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { StairEntity, FacilityEntity, RoomEntity } from '../Entity';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { StairItem } from '../../Services';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';

/**
 * Handler cho StairEntity
 * Xử lý tạo StairEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class StairHandler extends FacilityHandler {
  private static instance: StairHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của StairHandler
   * @returns StairHandler instance
   */
  static getInstance(): StairHandler {
    if (!StairHandler.instance) {
      StairHandler.instance = new StairHandler();
    }
    return StairHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (StairHandler.instance) {
      StairHandler.instance.clear();
      StairHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): StairEntity {
    const stairEntity = new StairEntity();
    this.addEntity(stairEntity);
    return stairEntity;
  }
  getEntity(identifier: string): StairEntity | null {
    return this.entities.getByIdentifier(identifier) as StairEntity | null;
  }

  createFromJson(rawData: any, rotation: number): StairEntity {
    const stairEntity = new StairEntity();
    stairEntity.setEntityByItem(rawData);
    return stairEntity;
  }

  createFromPosition(position: Point2D, item: StairItem): StairEntity {
    // Create entity first to get dimensions
    const stairEntity = new StairEntity();
    stairEntity.setEntityByItem(item as StairItem);

    // [SNAP BY EDGE] Apply snap to top-left corner when creating stair
    let snappedPosition = position;
    if (this.snapHandler && this.snapHandler.canSnap()) {
      const snapHelper = this.snapHandler.getSnapHelper();
      if (snapHelper) {
        // Get stair dimensions
        const width = stairEntity.width || 200; // Default if not set
        const height = stairEntity.height || 300; // Default if not set

        // Convert center position to top-left corner (world coordinates)
        const topLeft = {
          x: position.x - width / 2,
          y: position.y - height / 2
        };

        // Snap top-left corner
        const snapValue = undefined; // Stair uses current grid snap value
        const snappedTopLeft = this.snapHandler.applySnap(topLeft, snapValue);

        // Convert back to center position
        snappedPosition = {
          x: snappedTopLeft.x + width / 2,
          y: snappedTopLeft.y + height / 2
        };

        console.log('[STAIR CREATE] Edge snap applied:', { 
          originalCenter: position,
          topLeft: topLeft,
          snappedTopLeft: snappedTopLeft,
          snappedCenter: snappedPosition,
          dimensions: { width, height },
          snapInfo: 'Top-left corner snapped to grid'
        });
      }
    }

    stairEntity.setPosition(snappedPosition);
    this.addEntity(stairEntity);
    this.emitDataChangedEvent(stairEntity.id, stairEntity, true);
    return stairEntity;
  }

  createFromItem(item: StairItem): StairEntity {
    const stairEntity = new StairEntity();
    stairEntity.setEntityByItem(item as StairItem);
    return stairEntity;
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

    // Setup click listener riêng cho StairHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearStairSelection';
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
   * Override setupFacilityEventHandlers để truyền StairEntity cụ thể
   */
  // protected setupFacilityEventHandlers(
  //   facilityGroup: Konva.Group,
  //   facility: FacilityEntity
  // ): void {
  //   const stairEntity = facility as StairEntity;

  //   // Remove existing handlers to avoid duplicates
  //   facilityGroup.off('click');
  //   facilityGroup.off('dragstart');
  //   facilityGroup.off('dragmove');
  //   facilityGroup.off('dragend');
  //   facilityGroup.off('contextmenu');

  //   // Attach click handler to group
  //   facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
  //     this.handleClick(e, stairEntity);
  //   });

  //   facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragStart(e, stairEntity);
  //   });

  //   // Override dragmove
  //   facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragMove(e, stairEntity);

  //   });

  //   // Override dragend
  //   facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragEnd(e, stairEntity);
  //   });

  //   facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
  //     this.handleContextMenu(e, stairEntity);
  //   });
  // }

  // ============================================================================
  // Override Transformer Methods
  // ============================================================================

  /**
   * Create transformer for stair
   * Override để đảm bảo transformer được tạo đúng cách cho stair
   */
  protected createTransformer(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    console.log('[STAIR TRANSFORMER] Creating transformer for stair', {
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
    const stairEntity = facility as StairEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const stairData = convertEntityToJson(stairEntity);
    const roomEntity = this.getParentEntity(stairEntity);

    this.eventBus?.emit('stair-context-menu', {
      stairId: stairEntity.identifier || stairEntity.id,
      stairData: stairData,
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
    this.eventBus?.emit('stair-deselected', {
      stairId: identifier,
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
    const stairEntity = facility as StairEntity;
    const roomEntity = this.getParentEntity(stairEntity);

    this.eventBus?.emit('stair-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      stair: convertEntityToJson(stairEntity),
      roomId: roomId || null,
      roomEntity: roomEntity || null,
    });
  }

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const stairEntity = facility as StairEntity;
    const roomEntity = this.getParentEntity(stairEntity);

    this.eventBus?.emit('stair-resized', {
      id: facilityId,
      stair: convertEntityToJson(stairEntity),
      roomEntity: roomEntity || null,
    });
  }
}
