import { Category, StructureKey } from "../DataTypes";
export interface Element<T extends BaseItem> {
    id: number;
    name_en: string,
    name_ja: string,
    category: Category;
    items: T[];
  }
  
  export interface BaseItem {
    id: number;
    key: string;
    category: Category;
    file_url: string;
    name_en: string;
    name_ja: string;
    attributes?: any;
  };
  
  export interface FacilityItem extends BaseItem {
    width: number;
    height: number;
  };
  
  export interface RoomItem extends BaseItem {
    category: Category.ROOM;
    wall_color?: string;
    background_color?: string;        
  };
  
  export interface StairItem extends FacilityItem {
    category: Category.STAIR;
  };
  export interface FittingItem extends FacilityItem {
    category: Category.FITTING;
  };
  export interface EquipmentItem extends FacilityItem {
    category: Category.EQUIPMENT;
  };
  export interface ElectricalItem extends FacilityItem {
    category: Category.ELECTRICAL;
  };
  export interface VentilationItem extends FacilityItem {
    category: Category.VENTILATION_EQUIPMENT;
  };
  export interface WindowItem extends FacilityItem {
    category: Category.WINDOW;
  };
  export interface StructureItem extends BaseItem {
    category: Category.STRUCTURE;
    type: StructureKey;
  };
  
  export interface ShapeItem extends BaseItem {
    category: Category.SHAPE;
    text_color?: string | null; // Màu chữ
    fill_color?: string | null; // Màu nền
    stroke_color?: string | null; // Màu viền
    stroke_width?: number | null; // Độ rộng viền
    font_size?: number | null; // Kích thước chữ
  };
  
  export interface ObjectItem extends BaseItem {
    category: Category.OBJECT;
    width?: number;
    height?: number;
    background_color?: string | null; // Màu nền của ảnh nếu có, nếu null thì transparent
  };

// Re-export RoomNameInfo từ Optiframe/Utils để backward compatibility
export type { RoomNameInfo } from '../../Optiframe/Utils/RoomIdMap';
// Re-export ROOM_ID_MAP từ Optiframe/Utils để backward compatibility
export { ROOM_ID_MAP } from '../../Optiframe/Utils/RoomIdMap';
  