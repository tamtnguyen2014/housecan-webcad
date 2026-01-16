import { EntityHandler } from './EntityHandler';
import { FloorContainerEntity } from '../Entity/FloorContainerEntity';
import { RoomEntity } from '../Entity/RoomEntity';
import { Category, BaseItem } from '../../Services';
import { BaseEntity } from '../Entity';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';

/**
 * FloorContainerEntityHandler
 * - Handler cho FloorContainerEntity
 * - Quản lý việc tính toán và render floor container (bounding box của tất cả rooms)
 * - Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FloorContainerHandler extends EntityHandler<FloorContainerEntity> {
  private static instance: FloorContainerHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của FloorContainerEntityHandler
   */
  static getInstance(): FloorContainerHandler {
    if (!FloorContainerHandler.instance) {
      FloorContainerHandler.instance = new FloorContainerHandler();
    }
    return FloorContainerHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (FloorContainerHandler.instance) {
      FloorContainerHandler.instance.clear();
      FloorContainerHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  /**
   * Tạo entity từ BaseItem (không áp dụng cho FloorContainer)
   */
  createFromItem(item: BaseItem): BaseEntity {
    // FloorContainer không được tạo từ item
    throw new Error('FloorContainerEntity cannot be created from BaseItem');
  }

  /**
   * Tạo entity từ JSON data (không áp dụng cho FloorContainer)
   */
  createFromJson(rawData: any, rotation: number): FloorContainerEntity {
    // FloorContainer không được tạo từ JSON
    throw new Error('FloorContainerEntity cannot be created from JSON');
  }

  /**
   * Get hoặc tạo floor container entity
   */
  createEntity(): FloorContainerEntity {
    const floorContainerEntity = new FloorContainerEntity();
    this.addEntity(floorContainerEntity);
    return floorContainerEntity;
  }

  /**
   * Get floor container entity hiện tại
   */
  getEntity(identifier: string): FloorContainerEntity | null {
    return this.entities.getByIdentifier(identifier) as FloorContainerEntity | null;
  }

  // ============================================================================
  // Update Methods
  // ============================================================================


  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Override render để đảm bảo floor container luôn ở phía sau (z-order thấp)
   */
  render(entity: FloorContainerEntity): void {
    if (!this.isContextReady() || !this.validate(entity)) {
      console.warn(
        `[FloorContainerHandler] Cannot render: context not ready or invalid entity`
      );
      return;
    }

    const entityGroup = entity.render(this.scale);

    if (entityGroup && entityGroup instanceof Konva.Group) {
      const currentParent = entityGroup.getParent();

      if (currentParent === null) {
        this.konvaGroup?.add(entityGroup);
      }

      // Đặt floor container ở phía sau (z-order thấp) để không che các rooms
      entityGroup.moveToBottom();

      this.konvaLayer?.batchDraw();
    } else {
      console.warn(
        `[FloorContainerHandler] Entity.render() did not return a valid Konva.Group:`,
        entity.identifier
      );
    }
  }

  /**
   * Render tất cả entities (chỉ có floor container)
   * Tự động tính bounding box trước khi render nếu chưa có
   */
  renderAll(): void {
    if (!this.isContextReady()) {
      console.warn(`[FloorContainerHandler] Cannot render: context not ready`);
      return;
    }

    if (this.entities.items.length > 0 && this.validate(this.entities.items[0])) {
      const floorContainer = this.entities.items[0] as FloorContainerEntity;

      // Đảm bảo bounding box đã được tính
      const roomEntities = floorContainer.entities.getByCategory(Category.ROOM);
      if (roomEntities && roomEntities.length > 0) {
        // Tính bounding box nếu chưa có hoặc cần update
        floorContainer.calculateBoundingBox(true); // isScanDataOnly = true
      }

      this.render(floorContainer);
    }
  }

  // ============================================================================
  // Clear & Reset
  // ============================================================================

  /**
   * Clear floor container
   */
  clear(): void {
    super.clear();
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

    // Setup click listener riêng cho FloorContainerHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearFloorContainerSelection';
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
    // Clear selectedIds
    this.selectedIds.clear();

    // Destroy transformer
    this.destroyTransformer();

    // Batch draw để update UI
    this.konvaLayer?.batchDraw();

    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });
  }

  public refreshTransformer(): void {
    this.destroyTransformer();
  }
}

