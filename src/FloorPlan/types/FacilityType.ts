import { EntityType } from './EntityType';
import { StructureKey } from '../../Services/DataTypes/Category';
export interface FacilityType extends EntityType {
  width: number;
  height: number;
}

export interface StructureType extends FacilityType {
  type: StructureKey;
}
