import { Point2D } from '../../FloorPlan/utils/MathUtils';
import { SnapHelper } from '../../FloorPlan/presentation/helpers/SnapHelper';
import { EventBus } from '../../FloorPlan/core/EventBus';

/**
 * SnapHandler - Quản lý tất cả logic snap chung cho các handler
 * Xử lý chuyển đổi tọa độ và áp dụng snap
 */
export class SnapHandler {
  private snapHelper: SnapHelper | null = null;
  private isSnapActive: boolean = true;
  private eventBus: EventBus | null = null;
  private currentGridSize: number = 90; // Default 90px (900mm)

  // Hằng số chuyển đổi: 1 meter = 100 pixels
  private static readonly METERS_TO_PIXELS = 100;

  constructor(eventBus?: EventBus) {
    this.eventBus = eventBus || null;

    // Lắng nghe snap state changes nếu có eventBus
    if (this.eventBus) {
      this.eventBus.on('snap-state-changed', (isActive: boolean) => {
        this.isSnapActive = isActive;
        // console.log('[SnapHandler] Snap state changed:', isActive);
      });

      // Lắng nghe grid-size-changed để đảm bảo SnapHelper được cập nhật
      this.eventBus.on('grid-size-changed', (gridModule: number) => {
        // Cập nhật currentGridSize từ gridModule (gridModule / 10)
        this.currentGridSize = gridModule / 10;
        // console.log('[SnapHandler] Grid size changed event received:', gridModule, '-> gridSize:', this.currentGridSize);
        // SnapHelper sẽ được cập nhật thông qua GridHelper
        // Nhưng chúng ta cần đảm bảo reference vẫn đúng
        if (this.snapHelper) {
          // console.log('[SnapHandler] Current grid spacing after change:', this.snapHelper.currentGridSpacing);
        }
      });
    }
  }

  /**
   * Set SnapHelper instance
   */
  public setSnapHelper(snapHelper: SnapHelper): void {
    this.snapHelper = snapHelper;
  }

  /**
   * Get SnapHelper instance
   */
  public getSnapHelper(): SnapHelper | null {
    return this.snapHelper;
  }

  /**
   * Set snap active state
   */
  public setSnapActive(active: boolean): void {
    this.isSnapActive = active;
  }

  /**
   * Get snap active state
   */
  public isActive(): boolean {
    return this.isSnapActive;
  }

  /**
   * Chuyển đổi từ local coordinates (meters) sang world coordinates (pixels)
   * @param pos - Position in meters
   * @returns Position in pixels
   */
  public convertToWorldCoordinates(pos: Point2D): Point2D {
    return {
      x: pos.x * SnapHandler.METERS_TO_PIXELS,
      y: pos.y * SnapHandler.METERS_TO_PIXELS,
    };
  }

  /**
   * Chuyển đổi từ world coordinates (pixels) sang local coordinates (meters)
   * @param pos - Position in pixels
   * @returns Position in meters
   */
  public convertToLocalCoordinates(pos: Point2D): Point2D {
    return {
      x: pos.x / SnapHandler.METERS_TO_PIXELS,
      y: pos.y / SnapHandler.METERS_TO_PIXELS,
    };
  }

  /**
   * Apply snap to position (expects world coordinates in pixels)
   * @param pos - Position in pixels (world coordinates)
   * @param categoryOrSnapValue - Either category string (e.g. 'window', 'fitting') or custom snap value ratio (e.g. 0.125 for 1/8)
   * @param useDoorSnap - DEPRECATED, use categoryOrSnapValue instead
   * @param options - Optional parameters including dimensions for edge snapping
   * @returns Snapped position in pixels or original position
   */
  public applySnap(
    pos: Point2D,
    categoryOrSnapValue?: string | number,
    useDoorSnap: boolean = false,
    options?: { width?: number; height?: number; isEdgeSnap?: boolean }
  ): Point2D {
    if (!this.isSnapActive || !this.snapHelper) {
      return pos;
    }

    // Determine category based on input type
    let category: string | undefined;
    if (typeof categoryOrSnapValue === 'string') {
      category = categoryOrSnapValue;
    }
    if (category === undefined) {
      category = "room";
    }
    // Sử dụng currentGridSize thay vì hard-code 90
    const snappedPos = this.snapHelper.findNearestSnapPoint(pos, this.currentGridSize, category, options);
    return snappedPos || pos;
  }

  /**
   * Apply snap với chuyển đổi tọa độ tự động
   * Chuyển từ local (meters) -> world (pixels) -> snap -> local (meters)
   * @param pos - Position in meters (local coordinates)
   * @param useDoorSnap - Use door snap points (1/8) instead of regular snap points
   * @returns Snapped position in meters
   */
  public applySnapWithConversion(pos: Point2D, useDoorSnap: boolean = false): Point2D {
    if (!this.isSnapActive || !this.snapHelper) {
      return pos;
    }

    // Convert to world coordinates (pixels)
    let worldPos = this.convertToWorldCoordinates(pos);

    // Apply snap (useDoorSnap is deprecated, pass undefined for category)
    worldPos = this.applySnap(worldPos, "room");

    // Convert back to local coordinates (meters)
    return this.convertToLocalCoordinates(worldPos);
  }

  /**
   * Kiểm tra xem có thể snap được không
   */
  public canSnap(): boolean {
    return this.isSnapActive && this.snapHelper !== null;
  }
}
