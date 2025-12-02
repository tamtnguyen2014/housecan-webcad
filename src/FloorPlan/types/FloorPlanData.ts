import { RoomData } from './RoomData';
import { RawOpening } from './Opening';
import { RawWall } from './WallData';
export interface FloorData {
  transform: number[];
  [key: string]: unknown;
}

export interface RawDoor {
  transform: unknown;
  dimensions: number[];
  [key: string]: unknown;
}

export interface RawWindow {
  transform: unknown;
  dimensions: number[];
  [key: string]: unknown;
}

export interface RawFurniture {
  transform: unknown;
  dimensions: number[];
  category?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FloorPlanData {
  rooms: RoomData[];
  walls?: RawWall[];
  doors?: RawDoor[];
  windows?: RawWindow[];
  openings?: RawOpening[];
  objects?: RawFurniture[];
  furniture?: any[]; // Furniture (stairs, etc.)
  floors?: FloorData[];
  [key: string]: unknown;
}
