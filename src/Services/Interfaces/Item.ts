import { Category } from "../DataTypes/Category";

export interface Item {
    id: number;
    key: string;
    category: Category;
    name_en: string;
    name_ja: string;    
    file_url?: string;
}

export interface RoomItem extends Item {
    wall_color: string;
    background_color: string;
}

export interface ShapeItem extends Item {
    border_color: string;
    background_color: string;
    text_color: string;
}

export interface StairItem extends FacilityItem{
}

export interface FittingItem extends FacilityItem{
}

export interface FacilityItem extends Item {
    height: number;
    width: number;
}

export interface Element<T extends Item> {
    id: number;
    name_en: string,
    name_ja: string,
    category: Category;
    items: T[];
}

export interface Dimension {
    width: number,
    height: number,
    length: number,
}