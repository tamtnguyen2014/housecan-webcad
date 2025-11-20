import { FittingItem, BaseItem, RoomItem, StairItem, Category, ShapeItem, EquipmentItem } from "../../Services";
import { EntityType } from "../../FloorPlan/types/EntityType";
import { FittingType } from "../../FloorPlan/types/FittingType";
import { StairType } from "../../FloorPlan/types/StairType";
import { RoomType } from "../../FloorPlan/types/RoomData";
export function convertItemToType(item: BaseItem): EntityType {
    
    switch (item.category) {
        case Category.ROOM:
            const roomItem = item as RoomItem;
            return {
                id: roomItem.id.toString(),
                category: Category.ROOM,
                name: roomItem.name_ja || roomItem.name_en,
                imagePath: roomItem.file_url || '',
            } as RoomType;
        case Category.FITTING:
            const doorItem = item as FittingItem;
            return {
                id: doorItem.id.toString(),
                category: Category.FITTING,
                name: doorItem.name_ja || doorItem.name_en,
                width: doorItem.width,
                height: doorItem.height,
                imagePath: doorItem.file_url || '',
            } as FittingType;
        case Category.STAIR:
            const stairItem = item as StairItem;
            return {
                id: stairItem.id.toString(),
                category: Category.STAIR,
                name: stairItem.name_ja || stairItem.name_en,
                width: stairItem.width,
                height: stairItem.height,
                imagePath: stairItem.file_url || '',
            } as StairType;
        // case Category.SHAPE:
        //     const shapeItem = item as ShapeItem;
        //     return {
        //         id: shapeItem.id.toString(),
        //         name: shapeItem.name_ja || shapeItem.name_en,
        //         imagePath: shapeItem.file_url || '',
        //     } as ShapeType;
        default:
            return {
                id: item.id.toString(),
                category: item.category as Category,
                name: item.name_ja || item.name_en,
                imagePath: item.file_url || '',
            };
    }
}

// Re-export getLocalImageUrl from ImageUrlMapper for convenience
export { getLocalImageUrl } from '../../Services/ImageUrlMapper';