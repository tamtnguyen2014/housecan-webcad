import { EntityType } from './EntityType';
import { StructureKey } from '../../Services/DataTypes/Category';
export interface FacilityType extends EntityType {
  key?: string; // Key từ menu JSON (ví dụ: "10033_stair", "10043_fitting")
  width: number;
  height: number;
}

export interface StructureType extends FacilityType {
  type: StructureKey;
}
