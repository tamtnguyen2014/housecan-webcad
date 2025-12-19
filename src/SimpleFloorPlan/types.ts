/**
 * Simple Floor Plan Types
 * Simplified types for basic Wall and Room rendering
 */

export interface Point2D {
  x: number;
  y: number;
}

export interface WallItem {
  id: string;
  item_type: 'wall';
  transform: number[]; // 4x4 transform matrix
  dimensions: number[]; // [width, height, depth]
  identifier?: string; // Unique identifier for the wall
}

export interface RoomItem {
  id: string;
  item_type: 'room';
  transform: number[]; // 4x4 transform matrix
  polygonCorners: number[][]; // Array of [x, y, z] coordinates
  label?: string;
  referenceOriginTransform?: number[]; // 4x4 transform matrix
}

export interface FloorPlanDataItem {
  id: number;
  element_master_id?: number;
  annotation: {
    item_type: string;
    transform: number[];
    dimensions?: number[];
    polygonCorners?: number[][];
    sections?: Array<{
      label?: string;
      center?: number[];
    }>;
    identifier?: string; // Unique identifier for walls, doors, etc.
    parentIdentifier?: string; // Parent identifier for doors/windows (points to wall)
    referenceOriginTransform?: number[]; // 4x4 transform matrix
  };
}

export interface CountingObjectItem {
  id: number;
  element_master: number;
  annotation: {
    label: string;
    element_id: number;
    x: number;
    y: number;
    z: number;
  };
  width: number;
  height: number;
}

export interface FacilityItem {
  id: string;
  item_type: 'door' | 'opening' | 'window';
  transform: number[]; // 4x4 transform matrix
  dimensions: number[]; // [width, height, depth]
  element_master_id: number;
  parentIdentifier?: string; // Parent wall identifier
}

export interface SimpleFloorPlanData {
  walls: WallItem[];
  rooms: RoomItem[];
  facilities?: FacilityItem[];
  countingObjects?: CountingObjectItem[];
}
