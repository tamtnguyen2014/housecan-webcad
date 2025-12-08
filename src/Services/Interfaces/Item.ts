import { Category, StructureKey } from "../DataTypes/Category";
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

export interface RoomNameInfo {
  name_en: string;
  name_ja: string;
}

export const ROOM_ID_MAP: Record<number, RoomNameInfo> = {
  10002: { name_en: "Western Style Room", name_ja: "洋室" },
  10003: { name_en: "Japanese Style Room", name_ja: "和室" },
  10004: { name_en: "Entrance", name_ja: "玄関" },
  10005: { name_en: "Porch", name_ja: "ポーチ" },
  10006: { name_en: "Garage", name_ja: "ガレージ" },
  10007: { name_en: "Living", name_ja: "リビング" },
  10008: { name_en: "Dining", name_ja: "ダイニング" },
  10009: { name_en: "Kitchen", name_ja: "キッチン" },
  10010: { name_en: "Living Dining", name_ja: "リビングダイニング" },
  10011: { name_en: "LDK", name_ja: "LDK" },
  10012: { name_en: "Bathroom", name_ja: "浴室" },
  10013: { name_en: "Toilet", name_ja: "トイレ" },
  10014: { name_en: "Washroom", name_ja: "洗面所" },
  10015: { name_en: "Corridor Hallway", name_ja: "廊下" },
  10016: { name_en: "Balcony", name_ja: "バルコニー" },
  10017: { name_en: "Alcove", name_ja: "床の間" },
  10018: { name_en: "Veranda Wide Veranda", name_ja: "縁側" },
  10019: { name_en: "Atrium Void", name_ja: "吹抜け" },
  10020: { name_en: "Storage", name_ja: "収納" },
  10021: { name_en: "Doma Earthen Floor", name_ja: "土間" },
};
  