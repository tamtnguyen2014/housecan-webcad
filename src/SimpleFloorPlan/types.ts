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
}

export interface RoomItem {
  id: string;
  item_type: 'room';
  transform: number[]; // 4x4 transform matrix
  polygonCorners: number[][]; // Array of [x, y, z] coordinates
  label?: string;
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
}

export interface SimpleFloorPlanData {
  walls: WallItem[];
  rooms: RoomItem[];
  facilities?: FacilityItem[];
  countingObjects?: CountingObjectItem[];
}
