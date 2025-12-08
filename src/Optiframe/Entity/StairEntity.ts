import { BaseEntity } from "./BaseEntity";
import { IStair } from "../Interfaces/IStair";
import { StairItem } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { FacilityEntity } from "./FacilityEntity";
export class StairEntity extends FacilityEntity implements IStair {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }
}