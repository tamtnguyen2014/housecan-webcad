import { FittingItem, BaseItem, RoomItem, StairItem, Category, ShapeItem, EquipmentItem, StructureItem, FacilityItem, StructureKey } from "../../Services";
import { EntityType } from "../../FloorPlan/types/EntityType";
import { FittingType } from "../../FloorPlan/types/FittingType";
import { StairType } from "../../FloorPlan/types/StairType";
import { RoomType } from "../../FloorPlan/types/RoomData";
import { StructureType, FacilityType } from "../../FloorPlan/types/FacilityType";
import { BaseEntity, RoomEntity, WallEntity, WindowEntity, FittingEntity, StairEntity, EquipmentEntity, StructureEntity } from "../Entity";
import { NewFormatItem, AnnotationData } from "../../FloorPlan/types/Data";
import * as THREE from 'three';
import { ShapeData, ShapeType } from "../Types/ShapeTypes";
import { IEntity } from "../Interfaces";
import { MathUtils } from "./MathUtils";

// Import your types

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
                type: structureItem.id as StructureKey,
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

export function convertEntityToJson(entity: IEntity): NewFormatItem | undefined {
    // Debug log để kiểm tra category
    if (!entity.category || entity.category === Category.NONE) {
        console.warn('[convertEntityToJson] Entity has no category or category is NONE:', {
            identifier: entity.identifier,
            category: entity.category,
            entityType: entity.constructor.name
        });
    }
    
    switch (entity.category) {
        case Category.ROOM: {
            const object = entity as RoomEntity;
            // Revert transform về format JSON gốc (đảo dấu lại 2,6,14 và revert rotation)
            const originalTransform = object.transform ? object.transform.toArray() : new THREE.Matrix4().toArray();
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation)
                : new THREE.Matrix4().toArray();
            
            // Log để test transform revert
            console.log(`[convertEntityToJson] Room: ${entity.identifier}`, {
                originalTransform: originalTransform,
                revertedTransform: transformArray,
                rotation: object.rotation,
                transformElements: object.transform ? {
                    elements_2: object.transform.elements[2],
                    elements_6: object.transform.elements[6],
                    elements_14: object.transform.elements[14],
                } : null
            });
    
            // Build annotation data
            const annotationData: AnnotationData = {
                item_type: 'room',
                polygonCorners: object.polygon.map(p => [p.x, p.y, 0]),
                transform: transformArray,
                referenceOriginTransform: object.attributes.referenceOriginTransform || null,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                story: object.story ? parseInt(object.story) : 0,
                // Add other fields from attributes if they exist
                ...(object.attributes.sections && { sections: object.attributes.sections }),
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.dimensions && { dimensions: object.attributes.dimensions }),
            };

            const newFormatItem: NewFormatItem = {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
            return newFormatItem;
        }
        
        case Category.WALL: {
            const object = entity as WallEntity;
            // Revert transform về format JSON gốc
            // Wall transform được tạo từ rotateMatrix nhưng không đảo dấu elements 2,6,14
            // Nên chỉ cần revert rotation, không cần đảo dấu (skipFlipSign = true)
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();
    
            const annotationData: AnnotationData = {
                item_type: 'wall',
                polygonCorners: [],
                transform: transformArray,
                identifier: object.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: [object.length, object.thickness, object.height],
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }
        
        case Category.WINDOW: {
            const object = entity as WindowEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const annotationData: AnnotationData = {
                item_type: 'window',
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, object.height / 100, 0] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.OPENING:
        case Category.DOOR: {
            const object = entity as FittingEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const itemType = entity.category === Category.DOOR ? 'door' : 'opening';

            const annotationData: AnnotationData = {
                item_type: itemType,
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, 0, object.height / 100] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.STAIR: {
            const object = entity as StairEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const annotationData: AnnotationData = {
                item_type: 'stair',
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, object.height / 100, 0] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.FITTING: {
            const object = entity as FittingEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const annotationData: AnnotationData = {
                item_type: 'fitting',
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, object.height / 100, 0] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.EQUIPMENT: {
            const object = entity as EquipmentEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const annotationData: AnnotationData = {
                item_type: 'equipment',
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, object.height / 100, 0] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.STRUCTURE: {
            const object = entity as StructureEntity;
            const transformArray = object.transform 
                ? MathUtils.revertTransformToJsonFormat(object.transform, object.rotation, true)
                : new THREE.Matrix4().toArray();

            const annotationData: AnnotationData = {
                item_type: 'structure',
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: object.width && object.height 
                    ? [object.width / 100, object.height / 100, 0] 
                    : undefined,
                story: 0,
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.sections && { sections: object.attributes.sections }),
            };

            return {
                id: object.attributes.id || object.id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }      
        
        default:
            return undefined;
    }
}


export function convertShapeDataToJson(shapeData: ShapeData): NewFormatItem {
    // 1. Create transform matrix
    const transformMatrix = new THREE.Matrix4();
    
    // Apply translation
    transformMatrix.makeTranslation(shapeData.x, shapeData.y, 0);
    
    // Apply rotation
    if (shapeData.rotation) {
        const rotationMatrix = new THREE.Matrix4();
        // Convert degrees to radians
        rotationMatrix.makeRotationZ((shapeData.rotation * Math.PI) / 180); 
        transformMatrix.multiply(rotationMatrix);
    }
    
    // Apply scale
    // Check if scale exists (default to 1)
    const sX = shapeData.scaleX ?? 1;
    const sY = shapeData.scaleY ?? 1;

    if (sX !== 1 || sY !== 1) {
        const scaleMatrix = new THREE.Matrix4();
        scaleMatrix.makeScale(sX, sY, 1);
        transformMatrix.multiply(scaleMatrix);
    }
    
    const transformArray = transformMatrix.toArray();
    
    // 2. Build polygonCorners and dimensions based on specific Shape Type
    let polygonCorners: number[][] = [];
    let dimensions: [number, number, number] | undefined;

    switch (shapeData.type) {
        // --- Geometry: Points Based ---
        case ShapeType.LINE:
        case ShapeType.ARROW:
        case ShapeType.TRIANGLE_STROKE:
        case ShapeType.TRIANGLE_FILL:
        case ShapeType.FREE_DRAW:
            // TypeScript knows these shapes have 'points'
            if (shapeData.points) {
                for (let i = 0; i < shapeData.points.length; i += 2) {
                    if (i + 1 < shapeData.points.length) {
                        polygonCorners.push([shapeData.points[i], shapeData.points[i + 1]]);
                    }
                }
            }
            break;

        // --- Geometry: Rectangle / Text ---
        case ShapeType.RECT_STROKE:
        case ShapeType.RECT_FILL:
        case ShapeType.TEXT:
            // TypeScript knows these shapes have width/height
            const w = shapeData.width;
            const h = shapeData.height;
            
            polygonCorners = [
                [0, 0],
                [w, 0],
                [w, h],
                [0, h]
            ];
            dimensions = [w, h, 0];
            break;

        // --- Geometry: Circle ---
        case ShapeType.CIRCLE_STROKE:
        case ShapeType.CIRCLE_FILL:
            // TypeScript knows this has radius
            polygonCorners = [[0, 0]]; // Center point
            dimensions = [shapeData.radius * 2, shapeData.radius * 2, 0];
            break;

        // --- Geometry: Oval ---
        case ShapeType.OVAL_STROKE:
        case ShapeType.OVAL_FILL:
            // TypeScript knows this has radiusX/Y
            polygonCorners = [[0, 0]]; // Center point
            dimensions = [shapeData.radiusX * 2, shapeData.radiusY * 2, 0];
            break;
    }
    
    // 3. Prepare Attributes for Category
    // We explicitly pull common optional properties that exist on BaseShapeData 
    // or specific shapes to avoid TS errors.
    const shapeAttributes = {
        type: shapeData.type,
        fill: shapeData.fill,
        stroke: shapeData.stroke,
        strokeWidth: shapeData.strokeWidth,
    };

    // 4. Build annotation data
    const annotationData: AnnotationData = {
        item_type: shapeData.type || 'shape',
        polygonCorners: polygonCorners,
        transform: transformArray,
        identifier: shapeData.identifier,
        parentIdentifier: null,
        story: 0,
        ...(dimensions && { dimensions }),
        // Cast as any because AnnotationData definition of category 
        // is Record<string, Record<string, never>> which forbids content
        category: {
            shape: shapeAttributes
        } as any, 
    };
    
    // 5. Build NewFormatItem
    // Access metaData from IMetaData format: meta.metaData
    const metaData = shapeData.meta?.metaData;
    const newFormatItem: NewFormatItem = {
        id: shapeData.id,
        created_at: metaData?.created_at || new Date().toISOString(),
        updated_at: metaData?.updated_at || new Date().toISOString(),
        created_by: metaData?.created_by || null,
        updated_by: metaData?.updated_by || null,
        deleted_at: metaData?.deleted_at || null,
        client_id: metaData?.client_id || 0,
        project_room_id: metaData?.project_room_id || null,
        project_drawing2ds_id: metaData?.project_drawing2ds_id || null,
        type: metaData?.type || 'existing',
        category_spec_master_id: metaData?.category_spec_master_id || null,
        element_master_id: metaData?.element_master_id || null,
        specs_id: metaData?.specs_id || null,
        room_specs_id: metaData?.room_specs_id || null,
        object_type: metaData?.object_type || 'shape',
        project: metaData?.project || 0,
        location: metaData?.location || 0,
        spec_master_id: metaData?.spec_master_id || null,
        annotation: annotationData,
    };
    
    return newFormatItem;
}
export { getLocalImageUrl } from './ImageUrlMapper';