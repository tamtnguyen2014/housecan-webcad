import { IFitting } from "../Interfaces";
import { FittingItem } from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
import { Point2D } from "../Utils";

/**
 * FittingEntity
 * - Đại diện cho các facility loại FITTING (door, window, ...)
 * - Entity chỉ được tạo khi user click vào canvas (có position thật)
 * - Preview group được tạo trực tiếp từ createGroup (không qua entity)
 */
export class FittingEntity extends FacilityEntity implements IFitting {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: FittingItem) {
    super.setEntityByItem(item);
  }

  // ============================================================================
  // Position Management
  // ============================================================================

  /**
   * Set vị trí cho entity (chỉ dùng khi tạo entity thật từ click)
   */
  setPosition(position: Point2D): void {
    this.center = position;
  }
  setRotation(rotation: number): void {
    this.rotation = rotation;
  }
}