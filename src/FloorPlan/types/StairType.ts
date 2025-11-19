import { EntityType } from "./EntityType";
import { FacilityType } from "./FacilityType";
export interface StairType extends FacilityType {
}

export interface CreatedStairPayload {
  stair: any;
  stairType: StairType;
  width: number;
  height: number;
}
