import { FloorPlan } from './FloorPlan';
import { NewFormatItem } from '../../types/Data';
import * as THREE from 'three';

// Mock data based on the provided data.json
const mockRoomItem: NewFormatItem = {
    id: 40,
    created_at: "2025-11-14T17:07:38.061350+09:00",
    updated_at: "2025-11-14T17:07:38.063057+09:00",
    created_by: null,
    updated_by: null,
    deleted_at: null,
    client_id: 2,
    project_room_id: null,
    project_drawing2ds_id: null,
    type: "existing",
    category_spec_master_id: null,
    spec_master_id: null,
    element_master_id: null,
    specs_id: null,
    room_specs_id: null,
    object_type: null,
    annotation: {
        item_type: "room",
        referenceOriginTransform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        sections: [{ label: "Living Room" }],
        polygonCorners: [],
        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
        story: 0
    },
    project: 8,
    location: 64
};

const mockFloorItem: NewFormatItem = {
    id: 41,
    created_at: "2025-11-14T17:07:38.063394+09:00",
    updated_at: "2025-11-14T17:07:38.063411+09:00",
    created_by: null,
    updated_by: null,
    deleted_at: null,
    client_id: 2,
    project_room_id: 40,
    project_drawing2ds_id: null,
    type: "existing",
    category_spec_master_id: null,
    spec_master_id: null,
    element_master_id: null,
    specs_id: null,
    room_specs_id: null,
    object_type: null,
    annotation: {
        item_type: "floor",
        category: { floor: {} },
        completedEdges: [],
        confidence: { high: {} },
        curve: null,
        dimensions: [10, 0, 10],
        identifier: "2E2E2E42-69F0-4224-9DEA-6F6836339914",
        parentIdentifier: null,
        polygonCorners: [],
        story: 0,
        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    },
    project: 8,
    location: 64
};

const mockOpeningItem: NewFormatItem = {
    id: 42,
    created_at: "2025-11-14T17:07:38.063552+09:00",
    updated_at: "2025-11-14T17:07:38.063563+09:00",
    created_by: null,
    updated_by: null,
    deleted_at: null,
    client_id: 2,
    project_room_id: 40,
    project_drawing2ds_id: null,
    type: "existing",
    category_spec_master_id: null,
    spec_master_id: null,
    element_master_id: null,
    specs_id: null,
    room_specs_id: null,
    object_type: null,
    annotation: {
        item_type: "opening",
        category: { opening: {} },
        completedEdges: [],
        confidence: { high: {} },
        curve: null,
        dimensions: [1, 0.1, 2],
        identifier: "BA469787-3731-49C3-9487-649A95D5BDFF",
        parentIdentifier: "C5952A7D-F6FB-4D05-AA02-CF61F588E30E",
        polygonCorners: [],
        story: 0,
        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    },
    project: 8,
    location: 64
};

const mockWallItem: NewFormatItem = {
    id: 45,
    created_at: "2025-11-14T17:07:38.063908+09:00",
    updated_at: "2025-11-14T17:07:38.063917+09:00",
    created_by: null,
    updated_by: null,
    deleted_at: null,
    client_id: 2,
    project_room_id: 40,
    project_drawing2ds_id: null,
    type: "existing",
    category_spec_master_id: null,
    spec_master_id: null,
    element_master_id: null,
    specs_id: null,
    room_specs_id: null,
    object_type: null,
    annotation: {
        item_type: "wall",
        category: { wall: {} },
        completedEdges: [],
        confidence: { high: {} },
        curve: null,
        dimensions: [5, 0.2, 3],
        identifier: "860B726A-1ECC-4214-A9CF-193B5A65969D",
        parentIdentifier: null,
        polygonCorners: [],
        story: 0,
        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    },
    project: 8,
    location: 64
};

const mockData: NewFormatItem[] = [mockRoomItem, mockFloorItem, mockOpeningItem, mockWallItem];

describe('FloorPlan', () => {
    // Helper to access private static methods
    const FloorPlanPrivate = FloorPlan as any;

    describe('extractMetaData', () => {
        it('should extract metadata correctly from a NewFormatItem', () => {
            const metaData = FloorPlanPrivate.extractMetaData(mockRoomItem);
            
            expect(metaData).toEqual({
                id: 40,
                created_at: "2025-11-14T17:07:38.061350+09:00",
                updated_at: "2025-11-14T17:07:38.063057+09:00",
                created_by: null,
                updated_by: null,
                deleted_at: null,
                client_id: 2,
                project_room_id: null,
                project_drawing2ds_id: null,
                type: "existing",
                category_spec_master_id: null,
                element_master_id: null,
                specs_id: null,
                room_specs_id: null,
                object_type: null,
                project: 8,
                location: 64
            });
        });
    });

    describe('convertAnnotationToOldFormat', () => {
        it('should convert annotation to old format correctly', () => {
            const result = FloorPlanPrivate.convertAnnotationToOldFormat(mockWallItem);
            
            expect(result.item_type).toBe('wall');
            expect(result.identifier).toBe("860B726A-1ECC-4214-A9CF-193B5A65969D");
            expect(result.dimensions).toEqual([5, 0.2, 3]);
            expect(result.meta).toBeDefined();
            expect(result.meta.id).toBe(45);
        });

        it('should use item.id as identifier if annotation.identifier is missing', () => {
            const itemWithoutIdentifier = {
                ...mockWallItem,
                annotation: { ...mockWallItem.annotation, identifier: undefined }
            };
            const result = FloorPlanPrivate.convertAnnotationToOldFormat(itemWithoutIdentifier);
            expect(result.identifier).toBe("45");
        });
    });

    describe('convertToElementData', () => {
        it('should convert to ElementData correctly', () => {
            const result = FloorPlanPrivate.convertToElementData(mockOpeningItem);
            
            expect(result.identifier).toBe("BA469787-3731-49C3-9487-649A95D5BDFF");
            expect(result.category).toEqual({ opening: {} });
            expect(result.story).toBe('0');
            expect(result.parentIdentifier).toBe("C5952A7D-F6FB-4D05-AA02-CF61F588E30E");
            expect(result.transform).toEqual(mockOpeningItem.annotation.transform);
            expect(result.dimensions).toEqual([1, 0.1, 2]);
        });
    });

    describe('convertNewFormatToRoomData', () => {
        it('should convert new format items to RawRoomData', () => {
            const result = FloorPlanPrivate.convertNewFormatToRoomData(mockRoomItem, mockData);
            
            expect(result.id).toBe("40");
            expect(result.name).toBe("Living Room");
            expect(result.story).toBe("0");
            
            // Check if children are populated
            expect(result.walls).toHaveLength(1);
            expect(result.walls[0].identifier).toBe("860B726A-1ECC-4214-A9CF-193B5A65969D");
            
            expect(result.openings).toHaveLength(1);
            expect(result.openings[0].identifier).toBe("BA469787-3731-49C3-9487-649A95D5BDFF");
            
            expect(result.floors).toHaveLength(1);
            expect(result.floors[0].identifier).toBe("2E2E2E42-69F0-4224-9DEA-6F6836339914");
            
            expect(result.meta).toBeDefined();
        });
    });

    describe('fromNewFormat', () => {
        it('should create a FloorPlan instance from new format array', () => {
            const floorPlan = FloorPlan.fromNewFormat(mockData);
            
            expect(floorPlan).toBeInstanceOf(FloorPlan);
            expect(floorPlan.rooms).toHaveLength(1);
            
            const room = floorPlan.rooms[0];
            // Room constructor generates a new UUID, ignoring the input ID
            expect(room.id).toBe("mock-uuid-v4");
            expect(room.name).toBe("Living Room");
            
            // Check if room has elements
            expect(room.walls).toHaveLength(1);
            expect(room.openings).toHaveLength(1);
        });

        it('should handle standalone items', () => {
            const standaloneWall = {
                ...mockWallItem,
                id: 999,
                project_room_id: null, // Not attached to any room
                annotation: {
                    ...mockWallItem.annotation,
                    identifier: "standalone-wall-id"
                }
            };
            
            const dataWithStandalone = [...mockData, standaloneWall];
            const floorPlan = FloorPlan.fromNewFormat(dataWithStandalone);
            
            expect(floorPlan.walls).toHaveLength(1);
            expect(floorPlan.walls[0].identifier).toBe("standalone-wall-id");
        });
    });

    describe('fromJson', () => {
        it('should detect new format (array) and call fromNewFormat', () => {
            const spy = jest.spyOn(FloorPlan, 'fromNewFormat');
            const floorPlan = FloorPlan.fromJson(mockData);
            
            expect(spy).toHaveBeenCalledWith(mockData);
            expect(floorPlan).toBeInstanceOf(FloorPlan);
            expect(floorPlan.rooms).toHaveLength(1);
            
            spy.mockRestore();
        });

        it('should detect old format (object) and process it', () => {
            const oldFormatData = {
                version: "1.0",
                rooms: [{
                    id: "old-room-1",
                    name: "Old Room",
                    floors: [{
                        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
                        category: { floor: {} }
                    }],
                    walls: [],
                    doors: [],
                    windows: [],
                    openings: [],
                    objects: []
                }]
            };
            
            const floorPlan = FloorPlan.fromJson(oldFormatData as any);
            
            expect(floorPlan).toBeInstanceOf(FloorPlan);
            expect(floorPlan.rooms).toHaveLength(1);
            // Room constructor generates a new UUID
            expect(floorPlan.rooms[0].id).toBe("mock-uuid-v4");
            expect(floorPlan.version).toBe("1.0");
        });
    });
});
