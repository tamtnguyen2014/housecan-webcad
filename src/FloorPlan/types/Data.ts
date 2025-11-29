import { Wall } from '../domain/models/RoomElements';
export interface JsonData {
  version?: string;
  rooms?: any[];
  [key: string]: unknown;
}

// New format interface for the array-based data structure
export interface NewFormatItem {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  updated_by: number | null;
  deleted_at: string | null;
  client_id: number;
  project_room_id: number | null;
  project_drawing2ds_id: number | null;
  type: string;
  category_spec_master_id: number | null;
  element_master_id: number | null;
  specs_id: number | null;
  room_specs_id: number | null;
  object_type: string | null;
  project: number;
  location: number;
  spec_master_id: number | null;
  annotation: {
    item_type: string;
    [key: string]: unknown;
  };
}

export interface FlattenedData {
  walls: any[];
  doors: any[];
  windows: any[];
  openings: any[];
  objects: any[];
  furniture: any[];
  rooms: {
    identifier: string; // UUID identifier for the room instance
    name: string;
    key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
    id?: string; // ID from menu JSON (e.g., '10017' from room_menu.json)
    background_color?: string; // Background color from menu JSON
    wall_color?: string; // Wall color from menu JSON
    status: string;
    polygon: { x: number; y: number }[];
    center: { x: number; y: number };
    transform: number[];
    walls: Wall[];
    zIndex?: number; // Thêm zIndex để hỗ trợ layering
    areaSquareMeters?: number;
    meta?: MetaData;
    spec_master_id?: any;
  }[];
  [key: string]: any;
}

export interface Delta {
  x: number;
  y: number;
  z?: number;
}

export interface MetaData {
  id: string;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  updated_by: number | null;
  deleted_at: string | null;
  client_id: number;
  project_room_id: number | null;
  project_drawing2ds_id: number | null;
  type: string;
  category_spec_master_id: number | null;
  element_master_id: number | null;
  specs_id: number | null;
  room_specs_id: number | null;
  object_type: string | null;
  project: number;
  location: number;
}
export interface FurnitureData {
  id?: string;
  identifier: string;
  name: string;
  type: string;
  width?: number;
  height?: number;
  size?: number;
  x: number;
  y: number;
  transform?: number[];
  meta: MetaData;
  spec_master_id: number;
  [key: string]: any;
}
export interface IBaseData {
  id: string;
  
}
