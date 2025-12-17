import { IVentilationEquipment } from "../Interfaces";
import { VentilationItem } from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
import { Point2D } from "../Utils";

/**
 * VentilationEquipmentEntity
 * - Đại diện cho các facility loại VENTILATION_EQUIPMENT
 * - Entity chỉ được tạo khi user click vào canvas (có position thật)
 * - Preview group được tạo trực tiếp từ createGroup (không qua entity)
 */
export class VentilationEquipmentEntity extends FacilityEntity implements IVentilationEquipment {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: VentilationItem) {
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

