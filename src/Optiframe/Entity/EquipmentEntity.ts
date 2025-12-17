import { IEquipment } from "../Interfaces";
import { EquipmentItem } from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
import { Point2D } from "../Utils";

/**
 * EquipmentEntity
 * - Đại diện cho các facility loại EQUIPMENT
 * - Entity chỉ được tạo khi user click vào canvas (có position thật)
 * - Preview group được tạo trực tiếp từ createGroup (không qua entity)
 */
export class EquipmentEntity extends FacilityEntity implements IEquipment {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: EquipmentItem) {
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
}

