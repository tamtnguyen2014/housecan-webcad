import { FittingItem, BaseItem, RoomItem, StairItem, Category, ShapeItem, EquipmentItem, StructureItem, FacilityItem } from "../../Services";
import { EntityType } from "../../FloorPlan/types/EntityType";
import { FittingType } from "../../FloorPlan/types/FittingType";
import { StairType } from "../../FloorPlan/types/StairType";
import { RoomType } from "../../FloorPlan/types/RoomData";
import { StructureType, FacilityType } from "../../FloorPlan/types/FacilityType";
import { StructureKey } from "../../Services/DataTypes/Category";
export function convertItemToType(item: BaseItem): EntityType {
    
    switch (item.category) {
        case Category.ROOM:
            const roomItem = item as RoomItem;
            return {
                id: roomItem.id.toString(),
                key: roomItem.key, // Include key from menu JSON
                category: Category.ROOM,
                name: roomItem.name_ja || roomItem.name_en,
                imagePath: roomItem.file_url || '',
                background_color: roomItem.background_color, // Include background_color from menu JSON
                wall_color: roomItem.wall_color, // Include wall_color from menu JSON
            } as RoomType;
        case Category.STRUCTURE:
            const structureItem = item as StructureItem;
            return {
                id: structureItem.id.toString(),
                category: Category.STRUCTURE,
                type: structureItem.id.toString() as StructureKey,
                name: structureItem.name_ja || structureItem.name_en,
                imagePath: structureItem.file_url || '',
            } as StructureType;
        // case Category.FITTING:
        //     const doorItem = item as FittingItem;
        //     return {
        //         id: doorItem.id.toString(),
        //         category: Category.FITTING,
        //         name: doorItem.name_ja || doorItem.name_en,
        //         width: doorItem.width,
        //         height: doorItem.height,
        //         imagePath: doorItem.file_url || '',
        //     } as FittingType;
        // case Category.STAIR:
        //     const stairItem = item as StairItem;
        //     return {
        //         id: stairItem.id.toString(),
        //         category: Category.STAIR,
        //         name: stairItem.name_ja || stairItem.name_en,
        //         width: stairItem.width,
        //         height: stairItem.height,
        //         imagePath: stairItem.file_url || '',
        //     } as StairType;
        // case Category.SHAPE:
        //     const shapeItem = item as ShapeItem;
        //     return {
        //         id: shapeItem.id.toString(),
        //         name: shapeItem.name_ja || shapeItem.name_en,
        //         imagePath: shapeItem.file_url || '',
        //     } as ShapeType;
        default:
            const facilityItem = item as FacilityItem;
            return {
                id: facilityItem.id.toString(),
                key: facilityItem.key, // Thêm key từ menu JSON
                category: facilityItem.category as Category,
                name: facilityItem.name_ja || facilityItem.name_en,
                width: facilityItem.width,
                height: facilityItem.height,
                imagePath: facilityItem.file_url || '',
            } as FacilityType;
    }
}

// Re-export getLocalImageUrl from ImageUrlMapper for convenience
export { getLocalImageUrl } from '../../Services/ImageUrlMapper';