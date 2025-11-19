import { FittingItem, Item, RoomItem, StairItem } from "../../Services";
import { EntityType } from "../../FloorPlan/types/EntityType";
import { FittingType } from "../../FloorPlan/types/FittingType";
import { StairType } from "../../FloorPlan/types/StairType";
import { RoomType } from "../../FloorPlan/types/RoomData";
export function convertItemToType(item: Item): EntityType {
    const header = item.id.toString().charAt(0);
    switch (header) {
        case '1':
            const roomItem = item as RoomItem;
            return {
                id: roomItem.id.toString(),
                name: roomItem.name_ja || roomItem.name_en,
                imagePath: roomItem.file_url || '',
            } as RoomType;
        case '2':
            const doorItem = item as FittingItem;
            return {
                id: doorItem.id.toString(),
                name: doorItem.name_ja || doorItem.name_en,
                width: doorItem.width,
                height: doorItem.height,
                imagePath: doorItem.file_url || '',
            } as FittingType;
        case '3':
            const stairItem = item as StairItem;
            return {
                id: stairItem.id.toString(),
                name: stairItem.name_ja || stairItem.name_en,
                width: stairItem.width,
                height: stairItem.height,
                imagePath: stairItem.file_url || '',
            } as StairType;
        default:
            return {
                id: item.id.toString(),
                name: item.name_ja || item.name_en,
                imagePath: item.file_url || '',
            };
    }
}