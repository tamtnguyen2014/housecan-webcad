// src/Optiframe/Handler/StairHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { RoomHandler } from './RoomHandler';
import { StairEntity, FacilityEntity, RoomEntity } from '../Entity';
import { HandlerRegistry } from './HandlerRegistry';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { StairItem, Category } from '../../Services';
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
      HandlerRegistry.getInstance().register(Category.STAIR, StairHandler.instance);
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

    // Convert stage position to local (meters) needed for snapping and room detection
    let localPos = {
      x: position.x / this.scale,
      y: position.y / -this.scale
    };

    // [SNAP BY EDGE] Apply snap to top-left corner when creating stair
    let snappedPosition = position; // Default to original position

    if (this.snapHandler && this.snapHandler.canSnap()) {
      // Get stair dimensions
      const width = stairEntity.width || 200; // Default if not set
      const height = stairEntity.height || 300; // Default if not set

      // Apply snap với options để snap theo biên
      // position là center, options sẽ giúp convert center <-> edge <-> snap <-> center
      const options = {
        width: width,
        height: height,
        isEdgeSnap: false // false = tự động convert center <-> edge
      };

      const snapped = this.snapHandler.applySnap(position, 'stair', false, options);
      if (snapped) {
        snappedPosition = snapped;
        // If we snapped, update localPos for room detection too!
        localPos = {
          x: snappedPosition.x / this.scale,
          y: snappedPosition.y / -this.scale
        };

        console.log('[STAIR CREATE] Edge snap applied:', {
          originalCenter: position,
          snappedCenter: snappedPosition,
          dimensions: { width, height },
          snapInfo: 'Top-left corner snapped to grid via options'
        });
      }
    }

    stairEntity.setPosition(snappedPosition);

    // Detect room containment immediately
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler) {
      // Use LOCAL pos (meters) for finding room
      const roomEntity = roomHandler.findRoomContainingPoint(localPos.x, localPos.y);
      if (roomEntity) {
        stairEntity.project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
        stairEntity.attributes.project_room_id = stairEntity.project_room_id;
        stairEntity.parentIdentifier = roomEntity.identifier;
      }
    }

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
   * Stair không giữ tỉ lệ khi resize — cho phép 2 trục resize độc lập
   * để cả 2 đều snap đúng vào grid (đặc biệt khi kéo anchor ở góc)
   */
  protected shouldKeepRatio(): boolean {
    return false;
  }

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
