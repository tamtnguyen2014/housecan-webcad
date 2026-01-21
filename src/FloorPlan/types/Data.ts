import { WallEntity } from '../../Optiframe/Entity/WallEntity';
export interface JsonData {
  version?: string;
  rooms?: any[];
  [key: string]: unknown;
}

export interface AnnotationSection {
  center: number[];
  label: string;
  story: number;
}

// Thông tin tường trong annotation
export interface AnnotationWallInfo {
  id: string; // Wall identifier
  type: string; // 'external' | 'internal'
  startPoint: { x: number; y: number };
  endPoint: { x: number; y: number };
  center: { x: number; y: number };
  length: number;
  thickness: number;
  height: number;
  rotation: number;
  transform: number[]; // 16-element matrix
  scale: number;
  isScanData: boolean;
  isVisible: boolean;
  parentRoomId: string; // Room identifier
}

export interface AnnotationData {
  item_type: string;
  polygonCorners: number[][];
  transform: number[];
  referenceOriginTransform?: number[] | null;
  sections?: AnnotationSection[];
  category?: Record<string, Record<string, never>>;
  completedEdges?: any[];
  confidence?: Record<string, Record<string, never>>;
  curve?: any | null;
  dimensions?: [number, number, number];
  identifier?: string;
  parentIdentifier?: string | null;
  story?: number;
  attributes?: any;
  isScanData?: boolean;
  isRemoved: boolean;
  isVisible?: boolean; // Wall visibility state (used for hide/show walls)
  areaSquareMeters?: number; // Diện tích phòng (m²)
  perimeter?: number; // Chu vi phòng (m)
  walls?: AnnotationWallInfo[]; // Danh sách tường của phòng
  // Additional wall properties (for full wall data in JSON)
  startPoint?: { x: number; y: number };
  endPoint?: { x: number; y: number };
  center?: { x: number; y: number };
  rotation?: number;
  scale?: number;
}
export interface NewFormatItem {
  id: number;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  updated_by: number | null;
  deleted_at: string | null;
  client_id: number;
  project_room_id: string | null;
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
  annotation: AnnotationData;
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
    id: number; // ID from menu JSON (e.g., '10017' from room_menu.json)
    background_color?: string; // Background color from menu JSON
    wall_color?: string; // Wall color from menu JSON
    status: string;
    polygon: { x: number; y: number }[];
    center: { x: number; y: number };
    transform: number[];
    walls: WallEntity[];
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
  id: number;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  updated_by: number | null;
  deleted_at: string | null;
  client_id: number;
  project_room_id: string | null;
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
  id?: number;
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
  id: number;
  identifier: string;
}
