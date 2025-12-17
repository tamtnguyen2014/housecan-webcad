import { IElectrical } from "../Interfaces";
import { ElectricalItem } from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
import { Point2D } from "../Utils";

/**
 * ElectricalEntity
 * - Đại diện cho các facility loại ELECTRICAL
 * - Entity chỉ được tạo khi user click vào canvas (có position thật)
 * - Preview group được tạo trực tiếp từ createGroup (không qua entity)
 */
export class ElectricalEntity extends FacilityEntity implements IElectrical {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: ElectricalItem) {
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

