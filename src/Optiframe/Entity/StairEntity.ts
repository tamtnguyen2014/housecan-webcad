import { BaseEntity, FacilityEntity } from "./";
import { IStair } from "../Interfaces";
import { StairItem } from "../../Services";
import { IEntity } from "../Interfaces";
export class StairEntity extends FacilityEntity implements IStair {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }
}