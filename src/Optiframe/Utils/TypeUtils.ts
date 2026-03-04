import { FittingItem, BaseItem, RoomItem, StairItem, Category, ShapeItem, EquipmentItem, StructureItem, FacilityItem, StructureKey } from "../../Services";
import { EntityType } from "../../FloorPlan/types/EntityType";
import { FittingType } from "../../FloorPlan/types/FittingType";
import { StairType } from "../../FloorPlan/types/StairType";
import { RoomType } from "../../FloorPlan/types/RoomData";
import { StructureType, FacilityType } from "../../FloorPlan/types/FacilityType";
import { BaseEntity, RoomEntity, WallEntity, WindowEntity, FittingEntity, StairEntity, EquipmentEntity, StructureEntity, PillarEntity, VentilationEquipmentEntity, ElectricalEntity, FacilityEntity } from "../Entity";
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
    // Debug log to check category
    if (!entity.category) {
        console.warn('[convertEntityToJson] Entity has no category or category is NONE:', {
            identifier: entity.identifier,
            category: entity.category,
            entityType: entity.constructor.name
        });
        return undefined;
    }

    // Validate entity has identifier
    if (!entity.identifier) {
        console.warn('[convertEntityToJson] Entity missing identifier:', {
            category: entity.category,
            entityType: entity.constructor.name,
            entity: entity
        });
        return undefined;
    }

    switch (entity.category) {
        case Category.ROOM: {
            const object = entity as RoomEntity;

            // 1. REVERT TRANSFORM for Rooms
            // Logic: The loaded transform includes a Global Rotation AND a mirror transformation.
            // Step 1: Revert mirror (makeScale(-1, 1, 1))
            // Step 2: Revert rotation
            // 1. REVERT TRANSFORM for Rooms
            let transformArray: number[];
            if (object.isScanData && RoomEntity.needRotation) {
                // Logic: The loaded transform includes a Global Rotation AND a mirror transformation.
                // Step 1: Revert mirror (makeScale(-1, 1, 1))
                // Step 2: Revert rotation
                let transformToRevert = object.transform ? object.transform.clone() : new THREE.Matrix4();

                // Revert mirror: RoomEntity.setEntityByItem applies makeScale(-1, 1, 1)
                const mirrorMatrix = new THREE.Matrix4().makeScale(-1, 1, 1);
                transformToRevert.premultiply(mirrorMatrix);

                // Revert rotation
                transformArray = MathUtils.revertTransformToJsonFormat(transformToRevert, object.rotation);
            } else if (RoomEntity.needRotation === false) {
                // User data: Save transform directly as it is the world transform
                let transformToRevert = object.transform ? object.transform.clone() : new THREE.Matrix4();
                const mirrorMatrix = new THREE.Matrix4().makeScale(1, 1, -1);
                transformToRevert.premultiply(mirrorMatrix);
                transformArray = transformToRevert.toArray();
            }
            else {
                // User data: Save transform directly as it is the world transform
                transformArray = object.transform ? object.transform.toArray() : new THREE.Matrix4().toArray();
            }

            // Build annotation data
            // Build walls info for room annotation - đầy đủ thông tin như trong console log
            const wallsInfo = object.wallEntities?.map(wall => ({
                id: wall.identifier,
                type: wall.wallType || 'external',
                startPoint: wall.startPoint ? { x: wall.startPoint.x, y: wall.startPoint.y } : { x: 0, y: 0 },
                endPoint: wall.endPoint ? { x: wall.endPoint.x, y: wall.endPoint.y } : { x: 0, y: 0 },
                center: wall.center ? { x: wall.center.x, y: wall.center.y } : { x: 0, y: 0 },
                length: wall.length || 0,
                thickness: wall.thickness || 12,
                height: wall.height || 0,
                rotation: wall.rotation !== undefined ? wall.rotation : 0,
                transform: wall.transform ? wall.transform.toArray() : new THREE.Matrix4().toArray(),
                scale: wall.scale !== undefined ? wall.scale : 100,
                isScanData: wall.isScanData !== undefined ? wall.isScanData : true,
                isVisible: wall.isVisible !== undefined ? wall.isVisible : true,
                parentRoomId: entity.identifier,
                isRemoved: wall.isRemoved,
            })) || [];

            const annotationData: AnnotationData = {
                item_type: 'room',
                polygonCorners: object.polygon.map(p => [p.x, p.y, 0]),
                transform: transformArray,
                referenceOriginTransform: object.attributes.referenceOriginTransform || null,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                story: object.story && !isNaN(parseInt(object.story)) ? parseInt(object.story) : 0,
                // Spread existing attributes to preserve scan data properties
                ...(object.attributes.sections && { sections: object.attributes.sections }),
                ...(object.attributes.category && { category: object.attributes.category }),
                ...(object.attributes.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes.curve && { curve: object.attributes.curve }),
                ...(object.attributes.dimensions && { dimensions: object.attributes.dimensions }),
                isScanData: object.isScanData,
                isRemoved: object.isRemoved,
                // Thêm diện tích và chu vi phòng
                areaSquareMeters: object.areaSquareMeters || 0,
                perimeter: object.floorPerimeter || 0,
                // Thêm thông tin walls
                walls: wallsInfo
            };

            const newFormatItem: NewFormatItem = {
                id: object.attributes.id || object.object_id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || object.metaData.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || object.id || null,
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
            console.log('object transform:', object.transform.toArray());
            // 1. PREPARE TRANSFORM
            let transformToRevert = object.transform ? object.transform.clone() : new THREE.Matrix4();

            // 2. REVERT MIRROR (Crucial for Scan Data Cycle)
            // Logic: RoomEntity.addWallsFromJson applies a Mirror (Scale -1, 1, -1).
            // Current = Mirror * (Rotation * JSON)
            // To get JSON back: We must apply Inverse(Mirror) first.
            // Since Mirror * Mirror = Identity, we premultiply by Mirror again.
            // Note: Must use the SAME mirror matrix as in addWallsFromJson: makeScale(-1, 1, -1)
            const mirrorMatrix = new THREE.Matrix4().makeScale(-1, 1, -1);
            transformToRevert.premultiply(mirrorMatrix);
            console.log('transformToRevert:', transformToRevert.toArray());
            // 3. REVERT ROTATION
            // Fix: Use Parent Room's rotation instead of Wall's rotation
            // The loading logic (addWallsFromJson) applies the ROOM's rotation to the JSON transform.
            // Therefore, to get the JSON back, we must revert the ROOM's rotation.
            let rotationToRevert = 0;
            if (object.parent && object.parent instanceof RoomEntity) {
                rotationToRevert = object.parent.rotation || 0;
            } else {
                console.warn('[convertEntityToJson] Wall has no parent Room or parent is not RoomEntity, using 0 rotation', {
                    wallId: object.identifier,
                    parentId: object.parentIdentifier
                });
            }

            const transformArray = MathUtils.revertTransformToJsonFormat(transformToRevert, rotationToRevert);
            if (!object.isScanData) {
                transformArray[12] = -transformArray[12];
                transformArray[14] = -transformArray[14];
            }
            const annotationData: AnnotationData = {
                item_type: Category.WALL,
                polygonCorners: [],
                transform: transformArray,
                identifier: object.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: [object.length || 0, object.thickness || 12, object.height || 0],
                isScanData: object.isScanData !== undefined ? object.isScanData : true,
                isVisible: object.isVisible !== undefined ? object.isVisible : true,
                // Lưu đầy đủ thông tin wall như trong onChange payload
                startPoint: object.startPoint || { x: 0, y: 0 },
                endPoint: object.endPoint || { x: 0, y: 0 },
                center: object.center || { x: 0, y: 0 },
                rotation: object.rotation ?? 0,
                scale: object.scale ?? 100,
                isRemoved: object.isRemoved,
            };

            return {
                id: object.attributes.id || object.object_id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.metaData.project_room_id || object.attributes.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || object.id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };
        }

        case Category.WINDOW:
        case Category.FITTING:
        case Category.OPENING:
        case Category.DOOR:
        case Category.STAIR:
        case Category.EQUIPMENT:
        case Category.VENTILATION_EQUIPMENT:
        case Category.ELECTRICAL: {
            const object = entity as FacilityEntity;

            let itemType: string = entity.category;
            if (entity.category === Category.DOOR || entity.category === Category.OPENING) {
                itemType = Category.FITTING;
            }

            let transformToRevert = object.transform.clone();

            // Kiểm tra nếu position khác gốc tọa độ và transform x, y đang là 0,0
            if (object.transform && object.center) {
                const transformArray = object.transform.clone().toArray();
                const transformX = transformArray[12];
                const transformY = transformArray[14];
                const centerX = object.center.x;
                const centerY = object.center.y;

                // Nếu transform x, y = 0,0 và position khác 0,0
                if (Math.abs(transformX) < 0.001 && Math.abs(transformY) < 0.001 &&
                    (Math.abs(centerX) > 0.001 || Math.abs(centerY) > 0.001)) {
                    // Tạo transform mới từ position và rotation
                    const newTransform = new THREE.Matrix4();
                    const rotationRad = ((object.rotation || 0) * Math.PI) / 180;

                    // Set rotation
                    newTransform.makeRotationY(rotationRad);

                    // Set position (convert từ cm sang m và đảo y)
                    const position3D = new THREE.Vector3(centerX / 100, 0, -centerY / 100);
                    newTransform.setPosition(position3D);

                    transformToRevert = newTransform;
                }
                // transformToRevert.elements[0] = 1
                // transformToRevert.elements[2] = 0
                // transformToRevert.elements[8] = 0
                // transformToRevert.elements[10] = 1
            }


            let transformArray: number[] = transformToRevert.toArray();
            if ((entity as BaseEntity).isScanData && RoomEntity.needRotation) {
                let rotationToRevert = object.rotation;
                // If isScanData, the rotation applied during loading (and thus to be reverted) was the Room's rotation.
                // We must retrieve it from the parent if possible.
                if (object.parent && object.parent instanceof RoomEntity && object.parent.rotation !== null) {
                    rotationToRevert = object.parent.rotation;
                }

                transformArray = transformToRevert
                    ? MathUtils.revertTransformToJsonFormat(transformToRevert, rotationToRevert)
                    : new THREE.Matrix4().toArray();
            }

            // Handle dimensions: Use unified format [w, h, 0] for all types
            const dimensions: [number, number, number] | undefined = (object.width && object.height)
                ? [object.width / 100, object.height / 100, 0]
                : undefined;

            const annotationData: AnnotationData = {
                item_type: itemType,
                attributes: object.attributes || {},
                polygonCorners: [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                dimensions: dimensions,
                story: 0,
                ...(object.attributes?.category && { category: object.attributes.category }),
                ...(object.attributes?.completedEdges && { completedEdges: object.attributes.completedEdges }),
                ...(object.attributes?.confidence && { confidence: object.attributes.confidence }),
                ...(object.attributes?.curve && { curve: object.attributes.curve }),
                ...(object.attributes?.sections && { sections: object.attributes.sections }),
                isScanData: object.isScanData,
                isRemoved: object.isRemoved,
            };

            const result: NewFormatItem = {
                id: object.attributes?.id || object.object_id,
                created_at: object.attributes?.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes?.created_by || null,
                updated_by: object.attributes?.updated_by || null,
                deleted_at: object.attributes?.deleted_at || null,
                client_id: object.attributes?.client_id || 0,
                project_room_id: object.attributes.project_room_id || object.metaData.project_room_id || (object as any).project_room_id || null,
                project_drawing2ds_id: object.attributes?.project_drawing2ds_id || null,
                type: object.attributes?.type || 'existing',
                category_spec_master_id: object.attributes?.category_spec_master_id || null,
                element_master_id: object.attributes?.element_master_id || object.id || null,
                specs_id: object.attributes?.specs_id || null,
                room_specs_id: object.attributes?.room_specs_id || null,
                object_type: object.attributes?.object_type || null,
                project: object.attributes?.project || 0,
                location: object.attributes?.location || 0,
                spec_master_id: object.attributes?.spec_master_id || null,
                annotation: annotationData,
            };

            // Log converted data for debugging
            console.log(`[convertEntityToJson] [EMIT] ${itemType.toUpperCase().replace('_', ' ')} converted - ${itemType}: ${result.annotation.identifier || result.id}`, {
                [`${itemType}Id`]: result.annotation.identifier,
                [`${itemType}Name`]: result.annotation.attributes?.name || result.id,
                id: result.id,
                itemType: result.annotation.item_type,
                dimensions: result.annotation.dimensions,
                transform: result.annotation.transform,
                fullResult: result
            });

            return result;
        }

        case Category.PILLAR: {
            const object = entity as PillarEntity;
            let transformToRevert = object.transform;
            const transformArray = transformToRevert
                ? MathUtils.revertTransformToJsonFormat(transformToRevert, object.rotation)
                : new THREE.Matrix4().toArray();
            const annotationData: AnnotationData = {
                item_type: object.category,
                attributes: object.attributes,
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
                isScanData: object.isScanData,
                isRemoved: object.isRemoved,
            };

            const result: NewFormatItem = {
                id: object.attributes.id || object.object_id,
                created_at: object.attributes.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes.created_by || null,
                updated_by: object.attributes.updated_by || null,
                deleted_at: object.attributes.deleted_at || null,
                client_id: object.attributes.client_id || 0,
                project_room_id: object.attributes.project_room_id || object.metaData.project_room_id || null,
                project_drawing2ds_id: object.attributes.project_drawing2ds_id || null,
                type: object.attributes.type || 'existing',
                category_spec_master_id: object.attributes.category_spec_master_id || null,
                element_master_id: object.attributes.element_master_id || object.id || null,
                specs_id: object.attributes.specs_id || null,
                room_specs_id: object.attributes.room_specs_id || null,
                object_type: object.attributes.object_type || null,
                project: object.attributes.project || 0,
                location: object.attributes.location || 0,
                spec_master_id: object.attributes.spec_master_id || null,
                annotation: annotationData,
            };

            // Log converted pillar data for debugging
            console.log(`[convertEntityToJson] [EMIT] PILLAR converted - Pillar: ${result.annotation.identifier || result.id}`, {
                pillarId: result.annotation.identifier,
                pillarName: result.annotation.attributes?.name || result.id,
                id: result.id,
                element_master_id: result.element_master_id,
                dimensions: result.annotation.dimensions,
                transform: result.annotation.transform,
                itemType: result.annotation.item_type,
                parentIdentifier: result.annotation.parentIdentifier,
                attributes: result.annotation.attributes,
                fullResult: result
            });
            return result;
        }
        case Category.ROOF: {
            const object = entity as any; // Cast as any because RoofEntity might missing some properties locally
            const transformToRevert = object.transform || new THREE.Matrix4();
            const transformArray = transformToRevert.toArray();

            const attributes = {
                ...(object.attributes || {}),
                roofStyle: object.roofStyle || 'hip',
                overhang: object.overhang ?? 400,
                eaveOverhang: object.eaveOverhang ?? 0,       // Hiên (eave overhang for gable)
                gableOverhang: object.gableOverhang ?? 0,     // Hồi (gable end overhang)
                rise: object.rise ?? 1000,
                run: object.run ?? 2000,
                shedDirection: object.shedDirection || null,
                eaveHeight: object.eaveHeight ?? 0,           // 軒高
                eaveHeightOffset: object.eaveHeightOffset ?? 0, // 軒高±
                finishId: object.finishId ?? null,            // 仕上げ
                substrateId: object.substrateId ?? null,      // 下地
            };

            const annotationData: AnnotationData = {
                item_type: Category.ROOF,
                polygonCorners: object.polygon ? object.polygon.map((p: any) => [p.x, p.y, 0]) : [],
                transform: transformArray,
                identifier: entity.identifier,
                parentIdentifier: object.parentIdentifier || null,
                story: 0,
                isScanData: object.isScanData || false,
                isRemoved: object.isRemoved || false,
                attributes: attributes,
            };

            const result: NewFormatItem = {
                id: object.attributes?.id || object.object_id || "0",
                created_at: object.attributes?.created_at || new Date().toISOString(),
                updated_at: new Date().toISOString(),
                created_by: object.attributes?.created_by || null,
                updated_by: object.attributes?.updated_by || null,
                deleted_at: object.attributes?.deleted_at || null,
                client_id: object.attributes?.client_id || 0,
                project_room_id: object.attributes?.project_room_id || null,
                project_drawing2ds_id: object.attributes?.project_drawing2ds_id || null,
                type: object.attributes?.type || 'existing',
                category_spec_master_id: object.attributes?.category_spec_master_id || null,
                element_master_id: object.attributes?.element_master_id || object.id || null,
                specs_id: object.attributes?.specs_id || null,
                room_specs_id: object.attributes?.room_specs_id || null,
                object_type: object.attributes?.object_type || null,
                project: object.attributes?.project || 0,
                location: object.attributes?.location || 0,
                spec_master_id: object.attributes?.spec_master_id || null,
                annotation: annotationData,
            };
            return result;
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
        isScanData: false,
        isRemoved: shapeData.isRemoved,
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