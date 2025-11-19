import { EntityType } from "./EntityType";
/**
 * FittingType interface
 * Unified interface for door types used throughout the application
 */
export interface FittingType extends EntityType {  
  width: number; // Optional width in pixels
  height: number; // Optional height in pixels
  thickness?: number; // Optional thickness
}
