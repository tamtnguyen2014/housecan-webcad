import { EntityType } from "./EntityType";
export interface StairType extends EntityType {
  width: number; // Optional width in pixels
  height: number; // Optional height in pixels
}

export interface CreatedStairPayload {
  stair: any;
  stairType: StairType;
  width: number;
  height: number;
}
