import { FacilityEntity } from "./FacilityEntity";
import { IObject } from "../Interfaces";
import { ObjectItem } from "../../Services";

export class ObjectEntity extends FacilityEntity implements IObject {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }
  // ============================================================================
  // Override Base Methods
  // ============================================================================

  setEntityByItem(item: ObjectItem) {
    super.setEntityByItem(item);
    if (!this.name) {
      this.name = "object";
    }
  }
}
