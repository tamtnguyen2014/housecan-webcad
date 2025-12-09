import { EntityHandler } from './EntityHandler';
import { FloorContainerEntity } from '../Entity/FloorContainerEntity';
import { RoomEntity } from '../Entity/RoomEntity';
import { Category, BaseItem } from '../../Services';
import { BaseEntity } from '../Entity';
import Konva from 'konva';

/**
 * FloorContainerEntityHandler
 * - Handler cho FloorContainerEntity
 * - Quản lý việc tính toán và render floor container (bounding box của tất cả rooms)
 * - Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FloorContainerEntityHandler extends EntityHandler<FloorContainerEntity> {
  private static instance: FloorContainerEntityHandler | null = null;
  private floorContainer: FloorContainerEntity | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của FloorContainerEntityHandler
   */
  static getInstance(): FloorContainerEntityHandler {
    if (!FloorContainerEntityHandler.instance) {
      FloorContainerEntityHandler.instance = new FloorContainerEntityHandler();
    }
    return FloorContainerEntityHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (FloorContainerEntityHandler.instance) {
      FloorContainerEntityHandler.instance.clear();
      FloorContainerEntityHandler.instance = null;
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
  createEntity(): void {
    const floorContainerEntity = new FloorContainerEntity();
    this.addEntity(floorContainerEntity);
  }

  /**
   * Get floor container entity hiện tại
   */
  getEntity(identifier: string): FloorContainerEntity | null {
    return this.entities.getByIdentifier(identifier) as FloorContainerEntity | null;
  }

  /**
   * Get hoặc tạo floor container entity
   */
  getOrCreateFloorContainer(): FloorContainerEntity {
    if (!this.floorContainer) {
      this.floorContainer = new FloorContainerEntity();
      this.addEntity(this.floorContainer);
    }
    return this.floorContainer;
  }

  /**
   * Get floor container entity hiện tại
   */
  getFloorContainer(): FloorContainerEntity | null {
    return this.floorContainer;
  }

  // ============================================================================
  // Update Methods
  // ============================================================================

  /**
   * Update floor container từ danh sách rooms
   * Logic tính bounding box đã được di chuyển vào FloorContainerEntity
   * @param rooms - Array of RoomEntity
   * @param isScanData - Nếu true: chỉ tính từ rooms có isScanData = true, nếu false: tính từ toàn bộ rooms
   * @returns true nếu update thành công
   */
  updateFromRooms(rooms: RoomEntity[], isScanData: boolean = true): boolean {
    const container = this.getOrCreateFloorContainer();
    
    // Clear entities cũ và add rooms mới vào entities của container
    container.entities.clear();
    rooms.forEach((room) => {
      container.entities.add(room);
    });
    
    // Tính bounding box từ rooms (logic đã được di chuyển vào entity)
    const success = container.calculateBoundingBox(isScanData);

    if (!success) {
      console.warn(
        `[FloorContainerHandler] Cannot update: no valid ${isScanData ? 'scan data' : ''} rooms found`
      );
      return false;
    }

    // Render nếu context đã sẵn sàng
    if (this.isContextReady()) {
      this.render(container);
    }

    return true;
  }

  /**
   * Update floor container từ bounding box trực tiếp
   */
  updateFromBoundingBox(boundingBox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  }): void {
    const container = this.getOrCreateFloorContainer();
    container.setBoundingBoxFromObject(boundingBox);

    // Render nếu context đã sẵn sàng
    if (this.isContextReady()) {
      this.render(container);
    }
  }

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

      if (currentParent !== this.konvaGroup) {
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
   */
  renderAll(): void {
    if (!this.isContextReady()) {
      console.warn(`[FloorContainerHandler] Cannot render: context not ready`);
      return;
    }

    if (this.floorContainer && this.validate(this.floorContainer)) {
      this.render(this.floorContainer);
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
    this.floorContainer = null;
  }
}

