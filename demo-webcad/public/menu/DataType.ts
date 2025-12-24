import { Category } from "./DataEnum";

export interface BaseItem {
  id: number;
  key?: string;
  category?: Category;
  file_url?: string;
  name_en?: string;
  name_ja?: string;
  attributes?: any;
};

export interface RoomItem extends BaseItem {
  category: Category.ROOM;
  wall_color?: string;
  background_color?: string;
};

export interface StairItem extends BaseItem {
  category: Category.STAIR;
  width?: number;
  height?: number;
};
export interface FittingItem extends BaseItem {
  category: Category.FITTING | Category.OPENING | Category.DOOR;
  width?: number;
  height?: number;
};
export interface EquipmentItem extends BaseItem {
  category: Category.EQUIPMENT;
  width?: number;
  height?: number;
};
export interface ElectricalItem extends BaseItem {
  category: Category.ELECTRICAL;
  width?: number;
  height?: number;
};
export interface VentilationItem extends BaseItem {
  category: Category.VENTILATION_EQUIPMENT;
  width?: number;
  height?: number;
};
export interface WindowItem extends BaseItem {
  category: Category.WINDOW;
  width?: number;
  height?: number;
};
export interface StructureItem extends BaseItem {
  category: Category.STRUCTURE;
  width?: number;
  height?: number;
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
