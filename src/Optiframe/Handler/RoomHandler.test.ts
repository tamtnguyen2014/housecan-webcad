import { RoomHandler } from './RoomHandler';
import { RoomEntity } from '../Entity/RoomEntity';
import { Point2D } from '../Utils/MathUtils';
import { Category } from '../../Services';
import { MathUtils } from '../Utils/MathUtils';
import {EventBus} from '../../FloorPlan/core/EventBus';
import * as THREE from 'three' 
// Mock Konva
jest.mock('konva', () => ({
  Group: jest.fn().mockImplementation(() => ({
    position: () => ({ x: 0, y: 0 }),
    rotation: () => 0,
    scaleX: () => 1,
    scaleY: () => 1,
    findOne: jest.fn(),
    children: [], // Ensure this is here from the previous fix
    getChildren: jest.fn().mockReturnValue([]),
    remove: jest.fn(),
    destroy: jest.fn(),
    destroyChildren: jest.fn(),
    getParent: jest.fn(() => ({})),
    moveToTop: jest.fn(),
    draggable: jest.fn(),
    off: jest.fn(),
    on: jest.fn(),
    add: jest.fn(),
    opacity: jest.fn(),
    listening: jest.fn(),
    getLayer: jest.fn().mockReturnValue({ batchDraw: jest.fn() }),
  })),
  Line: jest.fn().mockImplementation(() => ({
    points: () => [],
    name: () => '',
  })),
  Layer: jest.fn().mockImplementation(() => ({
    batchDraw: jest.fn(),
    add: jest.fn(),
    find: jest.fn().mockReturnValue([]),
  })),
  Transformer: jest.fn().mockImplementation(() => ({
    destroy: jest.fn(),
    forceUpdate: jest.fn(),
    moveToTop: jest.fn(),
  })),
  // --- ADDED THESE MOCKS ---
  Text: jest.fn().mockImplementation(() => ({
    width: () => 0,
    height: () => 0,
    offsetX: jest.fn(),
    offsetY: jest.fn(),
  })),
  Circle: jest.fn().mockImplementation(() => ({
    // Mock for wall nodes
  })),
}));

describe('RoomHandler - Merge Room', () => {
  let roomHandler: RoomHandler;
  let mockFloorPlan: any;

  beforeEach(() => {
    // Reset singleton instance
    (RoomHandler as any).instance = undefined;
    
    mockFloorPlan = {
      entities: {
        add: jest.fn(),
        remove: jest.fn(),
        getEntitiesByCategory: jest.fn(() => []),
      },
      removeEntity: jest.fn(),
    };

    roomHandler = RoomHandler.getInstance();
    (roomHandler as any).floorPlan = mockFloorPlan;
    (roomHandler as any).konvaGroup = null;
    (roomHandler as any).konvaLayer = null;
  });

  describe('_mergeRoomIntoCache', () => {
    it('should merge polygon and update cachedPolygonCorners', () => {
      // Setup initial cached polygon
      const initialPolygon: Point2D[] = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];
      (roomHandler as any).cachedPolygonCorners = initialPolygon;

      // New room polygon to merge
      const newRoomPolygon: Point2D[] = [
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 },
      ];

      // Call merge
      (roomHandler as any)._mergeRoomIntoCache(newRoomPolygon);

      // Check that cachedPolygonCorners was updated (not the same reference)
      const updatedPolygon = (roomHandler as any).cachedPolygonCorners;
      expect(updatedPolygon).not.toBe(initialPolygon);
      expect(updatedPolygon).toBeDefined();
      expect(Array.isArray(updatedPolygon)).toBe(true);
    });

    it('should handle empty cachedPolygonCorners', () => {
      (roomHandler as any).cachedPolygonCorners = null;

      const newRoomPolygon: Point2D[] = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ];

      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      (roomHandler as any)._mergeRoomIntoCache(newRoomPolygon);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[RoomCluster] No cached polygon corners, cannot merge'
      );
      consoleSpy.mockRestore();
    });

    it('should handle invalid merged polygon result', () => {
      const initialPolygon: Point2D[] = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ];
      (roomHandler as any).cachedPolygonCorners = initialPolygon;

      // Mock mergePolygons to return invalid result
      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const originalMerge = MathUtils.mergePolygons;
      MathUtils.mergePolygons = jest.fn(() => []); // Return empty array

      const consoleSpy = jest.spyOn(console, 'warn').mockImplementation();
      (roomHandler as any)._mergeRoomIntoCache([
        { x: 20, y: 0 },
        { x: 30, y: 0 },
      ]);

      expect(consoleSpy).toHaveBeenCalledWith(
        '[RoomCluster] Merged polygon has less than 3 points, cannot create valid polygon'
      );

      // Restore
      MathUtils.mergePolygons = originalMerge;
      consoleSpy.mockRestore();
    });
  });

  describe('createMergedRoom', () => {
    it('should create merged room from selected rooms', () => {
      // Create mock rooms
      const room1 = new RoomEntity();
      room1.identifier = 'room1';
      room1.id = 1;
      room1.name = 'Room 1';
      room1.isScanData = false;

      const room2 = new RoomEntity();
      room2.identifier = 'room2';
      room2.id = 2;
      room2.name = 'Room 2';
      room2.isScanData = false;

      // Setup selected rooms
      (roomHandler as any).selectedRooms = new Map([
        ['room1', room1],
        ['room2', room2],
      ]);
      (roomHandler as any).firstSelectedRoomId = 'room1';
      (roomHandler as any).cachedPolygonCorners = [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 0, y: 10 },
      ];
      (roomHandler as any).selectedRoomGroups = new Map();
      (roomHandler as any).selectedRoomCluster = new Set();
      (roomHandler as any).entities = {
        add: jest.fn(),
        remove: jest.fn(),
      };
      (roomHandler as any).render = jest.fn();

      const mergedRoom = roomHandler.createMergedRoom();

      expect(mergedRoom).not.toBeNull();
      expect(mergedRoom?.name).toBe('Room 1');
      expect(mergedRoom?.attributes.isMergedRoom).toBe(true);
      expect((roomHandler as any).entities.add).toHaveBeenCalledWith(mergedRoom);
    });

    it('should return null if cachedPolygonCorners is invalid', () => {
      (roomHandler as any).cachedPolygonCorners = null;
      (roomHandler as any).selectedRooms = new Map([['room1', new RoomEntity()]]);
      (roomHandler as any).firstSelectedRoomId = 'room1';

      const result = roomHandler.createMergedRoom();
      expect(result).toBeNull();
    });

    it('should return null if no rooms selected', () => {
      (roomHandler as any).cachedPolygonCorners = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
      ];
      (roomHandler as any).selectedRooms = new Map();
      (roomHandler as any).firstSelectedRoomId = null;

      const result = roomHandler.createMergedRoom();
      expect(result).toBeNull();
    });
  });

  describe('_handleRoomClusterClick', () => {
    it('should cache polygon on first room selection', () => {
      const room = new RoomEntity();
      room.identifier = 'room1';
      room.polygon = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];
      room.transform = new (require('three').Matrix4)();

      // Mock getPolygonPoints to return polygon
      room.getPolygonPoints = jest.fn(() => room.polygon);

      (roomHandler as any).cachedPolygonCorners = null;
      (roomHandler as any).selectedRooms = new Map();
      (roomHandler as any).selectedRoomGroups = new Map();
      (roomHandler as any).firstSelectedRoomId = null;
      (roomHandler as any)._selectRoomForCluster = jest.fn();
      (roomHandler as any)._updatePreviewShape = jest.fn();

      (roomHandler as any)._handleRoomClusterClick(room);

      expect((roomHandler as any).cachedPolygonCorners).toEqual(room.polygon);
      expect((roomHandler as any).firstSelectedRoomId).toBe('room1');
    });

    it('should merge polygon on subsequent room selection', () => {
      const room1 = new RoomEntity();
      room1.identifier = 'room1';
      room1.polygon = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];

      const room2 = new RoomEntity();
      room2.identifier = 'room2';
      room2.polygon = [
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 },
      ];

      // Setup initial state
      (roomHandler as any).cachedPolygonCorners = room1.polygon;
      (roomHandler as any).selectedRooms = new Map([['room1', room1]]);
      (roomHandler as any).selectedRoomGroups = new Map();
      (roomHandler as any).firstSelectedRoomId = 'room1';
      (roomHandler as any)._selectRoomForCluster = jest.fn();
      (roomHandler as any)._mergeRoomIntoCache = jest.fn();
      (roomHandler as any)._updatePreviewShape = jest.fn();

      // Mock getPolygonPoints and arePolygonsAdjacent
      room2.getPolygonPoints = jest.fn(() => room2.polygon);
      const MathUtils = require('../Utils/MathUtils').MathUtils;
      MathUtils.arePolygonsAdjacent = jest.fn(() => true);

      (roomHandler as any)._handleRoomClusterClick(room2);

      expect((roomHandler as any)._mergeRoomIntoCache).toHaveBeenCalledWith(room2.polygon);
    });
  });

  describe('Merge 4 rooms sequentially with overlapping polygons', () => {
    it('should merge 4 overlapping polygons and verify each point after each click', () => {
      // Tạo 4 phòng với polygon có overlap (chung tường)
      const room1 = new RoomEntity();
      room1.identifier = 'room1';
      // Phòng 1: hình chữ nhật
      room1.polygon = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];
      room1.transform = new (require('three').Matrix4)();
      room1.getPolygonPoints = jest.fn(() => room1.polygon);

      const room2 = new RoomEntity();
      room2.identifier = 'room2';
      // Phòng 2: chung tường với room1 ở x=10 (overlap)
      room2.polygon = [
        { x: 10, y: 0 },  // Điểm chung với room1
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 }, // Điểm chung với room1
      ];
      room2.transform = new (require('three').Matrix4)();
      room2.getPolygonPoints = jest.fn(() => room2.polygon);

      const room3 = new RoomEntity();
      room3.identifier = 'room3';
      // Phòng 3: chung tường với room1 ở y=10 (overlap)
      room3.polygon = [
        { x: 0, y: 10 },  // Điểm chung với room1
        { x: 10, y: 10 }, // Điểm chung với room1 và room2
        { x: 10, y: 20 },
        { x: 0, y: 20 },
      ];
      room3.transform = new (require('three').Matrix4)();
      room3.getPolygonPoints = jest.fn(() => room3.polygon);

      const room4 = new RoomEntity();
      room4.identifier = 'room4';
      // Phòng 4: chung tường với room2 ở y=10 và room3 ở x=10 (overlap)
      room4.polygon = [
        { x: 10, y: 10 }, // Điểm chung với room1, room2, room3
        { x: 20, y: 10 }, // Điểm chung với room2
        { x: 20, y: 20 },
        { x: 10, y: 20 }, // Điểm chung với room3
      ];
      room4.transform = new (require('three').Matrix4)();
      room4.getPolygonPoints = jest.fn(() => room4.polygon);

      // Setup mocks
      (roomHandler as any).selectedRooms = new Map();
      (roomHandler as any).selectedRoomGroups = new Map();
      (roomHandler as any).selectedRoomCluster = new Set();
      (roomHandler as any).firstSelectedRoomId = null;
      (roomHandler as any).cachedPolygonCorners = null;
      (roomHandler as any)._selectRoomForCluster = jest.fn((room) => {
        (roomHandler as any).selectedRooms.set(room.identifier, room);
      });
      (roomHandler as any)._updatePreviewShape = jest.fn();

      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const ADJACENCY_THRESHOLD = 0.2;
      const originalAreAdjacent = MathUtils.arePolygonsAdjacent;
      MathUtils.arePolygonsAdjacent = jest.fn(() => true);

      // Tính toán polygon mong đợi sau mỗi bước merge
      const expectedAfterStep1 = room1.polygon; // Bước 1: chỉ có room1
      const expectedAfterStep2 = MathUtils.mergePolygons(room1.polygon, room2.polygon, ADJACENCY_THRESHOLD); // Bước 2: room1 + room2
      const expectedAfterStep3 = MathUtils.mergePolygons(expectedAfterStep2, room3.polygon, ADJACENCY_THRESHOLD); // Bước 3: (room1+room2) + room3
      const expectedAfterStep4 = MathUtils.mergePolygons(expectedAfterStep3, room4.polygon, ADJACENCY_THRESHOLD); // Bước 4: (room1+room2+room3) + room4

      // Helper function để so sánh chính xác từng điểm
      const comparePolygonsExact = (actual: Point2D[], expected: Point2D[], step: string) => {
        console.log(`\n${step}:`);
        console.log(`  Expected points: ${expected.length}`);
        console.log(`  Actual points: ${actual.length}`);
        
        // So sánh số điểm
        expect(actual.length).toBe(expected.length);
        
        // So sánh từng điểm một cách chính xác (cho phép sai số 0.01 do làm tròn)
        for (let i = 0; i < actual.length; i++) {
          const actualPoint = actual[i];
          const expectedPoint = expected[i];
          
          expect(actualPoint.x).toBeCloseTo(expectedPoint.x, 2);
          expect(actualPoint.y).toBeCloseTo(expectedPoint.y, 2);
          
          console.log(`  Point ${i}: expected (${expectedPoint.x.toFixed(2)}, ${expectedPoint.y.toFixed(2)}) vs actual (${actualPoint.x.toFixed(2)}, ${actualPoint.y.toFixed(2)})`);
        }
        
        // So sánh diện tích để đảm bảo polygon đúng
        const actualArea = MathUtils.calculateArea(actual);
        const expectedArea = MathUtils.calculateArea(expected);
        expect(actualArea).toBeCloseTo(expectedArea, 2);
        
        console.log(`  Area: expected ${expectedArea.toFixed(2)} vs actual ${actualArea.toFixed(2)}`);
      };

      // Bước 1: Click room1 - cache polygon đầu tiên
      (roomHandler as any)._handleRoomClusterClick(room1);
      expect((roomHandler as any).firstSelectedRoomId).toBe('room1');
      expect((roomHandler as any).selectedRooms.size).toBe(1);
      comparePolygonsExact((roomHandler as any).cachedPolygonCorners, expectedAfterStep1, 'Bước 1: Click room1');

      // Bước 2: Click room2 - merge với room1
      (roomHandler as any)._handleRoomClusterClick(room2);
      expect((roomHandler as any).selectedRooms.size).toBe(2);
      comparePolygonsExact((roomHandler as any).cachedPolygonCorners, expectedAfterStep2, 'Bước 2: Click room2 (merge room1+room2)');

      // Bước 3: Click room3 - merge với cachedPolygonCorners (đã merge room1+room2)
      (roomHandler as any)._handleRoomClusterClick(room3);
      expect((roomHandler as any).selectedRooms.size).toBe(3);
      comparePolygonsExact((roomHandler as any).cachedPolygonCorners, expectedAfterStep3, 'Bước 3: Click room3 (merge room1+room2+room3)');

      // Bước 4: Click room4 - merge với cachedPolygonCorners (đã merge room1+room2+room3)
      (roomHandler as any)._handleRoomClusterClick(room4);
      expect((roomHandler as any).selectedRooms.size).toBe(4);
      comparePolygonsExact((roomHandler as any).cachedPolygonCorners, expectedAfterStep4, 'Bước 4: Click room4 (merge all 4 rooms)');

      // Restore
      MathUtils.arePolygonsAdjacent = originalAreAdjacent;
    });

    it('should correctly merge JSON rooms (isScanData) and preserve transform', () => {
      // Tạo 2 phòng JSON (isScanData = true) với transform
      const room1 = new RoomEntity();
      room1.identifier = 'room1';
      room1.isScanData = true;
      room1.polygon = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];
      // Set transform cho JSON room
      const transform1 = new (require('three').Matrix4)();
      transform1.makeTranslation(5, 5, 0);
      room1.transform = transform1;
      room1.getPolygonPoints = jest.fn(() => {
        // Apply transform để get world coordinates
        return MathUtils.applyTransform(room1.polygon, room1.transform);
      });

      const room2 = new RoomEntity();
      room2.identifier = 'room2';
      room2.isScanData = true;
      room2.polygon = [
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 },
      ];
      const transform2 = new (require('three').Matrix4)();
      transform2.makeTranslation(5, 5, 0);
      room2.transform = transform2;
      room2.getPolygonPoints = jest.fn(() => {
        return MathUtils.applyTransform(room2.polygon, room2.transform);
      });

      // Setup mocks
      (roomHandler as any).selectedRooms = new Map();
      (roomHandler as any).selectedRoomGroups = new Map();
      (roomHandler as any).selectedRoomCluster = new Set();
      (roomHandler as any).firstSelectedRoomId = null;
      (roomHandler as any).cachedPolygonCorners = null;
      (roomHandler as any)._selectRoomForCluster = jest.fn((room) => {
        (roomHandler as any).selectedRooms.set(room.identifier, room);
      });
      (roomHandler as any)._updatePreviewShape = jest.fn();
      (roomHandler as any).entities = {
        add: jest.fn(),
        remove: jest.fn(),
      };
      (roomHandler as any).render = jest.fn();
      (roomHandler as any).floorPlan = {
        entities: {
          add: jest.fn(),
        },
      };

      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const ADJACENCY_THRESHOLD = 0.2;
      const originalAreAdjacent = MathUtils.arePolygonsAdjacent;
      MathUtils.arePolygonsAdjacent = jest.fn(() => true);

      // Tính toán polygon mong đợi (world coordinates sau khi apply transform)
      const room1World = room1.getPolygonPoints();
      const room2World = room2.getPolygonPoints();
      const expectedMerged = MathUtils.mergePolygons(room1World, room2World, ADJACENCY_THRESHOLD);

      // Bước 1: Click room1
      (roomHandler as any)._handleRoomClusterClick(room1);
      const cached1 = (roomHandler as any).cachedPolygonCorners;
      console.log('After room1 click - cachedPolygonCorners:', JSON.stringify(cached1, null, 2));
      expect(cached1).toEqual(room1World);

      // Bước 2: Click room2 - merge với room1
      (roomHandler as any)._handleRoomClusterClick(room2);
      const cached2 = (roomHandler as any).cachedPolygonCorners;
      console.log('After room2 click - cachedPolygonCorners:', JSON.stringify(cached2, null, 2));
      console.log('Expected merged:', JSON.stringify(expectedMerged, null, 2));
      
      // So sánh từng điểm
      expect(cached2.length).toBe(expectedMerged.length);
      for (let i = 0; i < cached2.length; i++) {
        expect(cached2[i].x).toBeCloseTo(expectedMerged[i].x, 2);
        expect(cached2[i].y).toBeCloseTo(expectedMerged[i].y, 2);
      }

      // Test createMergedRoom với JSON rooms
      const mergedRoom = roomHandler.createMergedRoom();
      expect(mergedRoom).not.toBeNull();
      expect(mergedRoom?.isScanData).toBe(true); // mergedRoom nên giữ isScanData từ firstRoom
      
      // Kiểm tra polygon của mergedRoom
      console.log('Merged room polygon:', JSON.stringify(mergedRoom?.polygon, null, 2));
      console.log('Merged room transform:', mergedRoom?.transform?.toArray());
      
      // Polygon của mergedRoom nên khớp với cachedPolygonCorners (world coordinates)
      // Nhưng sau khi setPolygon, nó sẽ được convert về local coordinates
      expect(mergedRoom?.polygon).toBeDefined();
      expect(mergedRoom?.polygon.length).toBeGreaterThanOrEqual(3);

      // Restore
      MathUtils.arePolygonsAdjacent = originalAreAdjacent;
    });

    it('should correctly merge 4-point polygon with 8-point polygon', () => {
      // Test case: union 4 điểm với 8 điểm
      const poly4Points = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];

      const poly8Points = [
        { x: 10, y: 0 },
        { x: 12, y: 2 },
        { x: 15, y: 3 },
        { x: 18, y: 2 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 15, y: 12 },
        { x: 10, y: 10 },
      ];

      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const ADJACENCY_THRESHOLD = 0.2;

      console.log('\n=== Test: Union 4 points with 8 points ===');
      console.log('Poly4Points:', JSON.stringify(poly4Points, null, 2));
      console.log('Poly8Points:', JSON.stringify(poly8Points, null, 2));

      const result = MathUtils.mergePolygons(poly4Points, poly8Points, ADJACENCY_THRESHOLD);

      console.log('Result:', JSON.stringify(result, null, 2));
      console.log('Result points count:', result.length);

      // Kiểm tra kết quả
      expect(result.length).toBeGreaterThanOrEqual(3);
      expect(result.length).toBeLessThanOrEqual(12); // Không nên có quá nhiều điểm

      // Kiểm tra điểm đầu và cuối không trùng nhau
      if (result.length > 0) {
        const first = result[0];
        const last = result[result.length - 1];
        const dx = Math.abs(last.x - first.x);
        const dy = Math.abs(last.y - first.y);
        expect(dx).toBeGreaterThan(0.01); // Không trùng nhau
        expect(dy).toBeGreaterThan(0.01);
      }

      // Kiểm tra diện tích hợp lý
      const area = MathUtils.calculateArea(result);
      expect(area).toBeGreaterThan(0);
      console.log('Result area:', area);
    });

    it('should correctly merge 4-point polygon with 4-point polygon', () => {
      // Test case: union 4 điểm với 4 điểm (trường hợp đúng)
      const poly1 = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 },
      ];

      const poly2 = [
        { x: 10, y: 0 },
        { x: 20, y: 0 },
        { x: 20, y: 10 },
        { x: 10, y: 10 },
      ];

      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const ADJACENCY_THRESHOLD = 0.2;

      console.log('\n=== Test: Union 4 points with 4 points (should work) ===');
      console.log('Poly1:', JSON.stringify(poly1, null, 2));
      console.log('Poly2:', JSON.stringify(poly2, null, 2));

      const result = MathUtils.mergePolygons(poly1, poly2, ADJACENCY_THRESHOLD);

      console.log('Result:', JSON.stringify(result, null, 2));
      console.log('Result points count:', result.length);

      // Kiểm tra kết quả
      expect(result.length).toBeGreaterThanOrEqual(3);
      
      // Kiểm tra điểm đầu và cuối không trùng nhau
      if (result.length > 0) {
        const first = result[0];
        const last = result[result.length - 1];
        const dx = Math.abs(last.x - first.x);
        const dy = Math.abs(last.y - first.y);
        expect(dx).toBeGreaterThan(0.01); // Không trùng nhau
        expect(dy).toBeGreaterThan(0.01);
      }

      // Kiểm tra diện tích hợp lý
      const area = MathUtils.calculateArea(result);
      expect(area).toBeGreaterThan(0);
      console.log('Result area:', area);
    });
  });
});

describe('handleRoomResizeEnd', () => {
    // --- FIX 1: Declare roomHandler here ---
    let roomHandler: RoomHandler; 
    let mockRoomShape: any;
    let mockKonvaGroup: any;
    let roomEntity: RoomEntity;

    beforeEach(() => {
      roomHandler = RoomHandler.getInstance();
      
      roomEntity = new RoomEntity();
      roomEntity.identifier = 'room_resize_test';
      //roomEntity.setPolygon([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]);
      roomEntity.transform = new (require('three').Matrix4)();
      
      mockRoomShape = {
        points: jest.fn().mockReturnValue([0, 0, 10, 0, 10, 10, 0, 10]), 
        id: jest.fn().mockReturnValue('room_resize_test_room_shape'),
        name: jest.fn().mockReturnValue('room_resize_test_room_shape'),
        destroy: jest.fn(),
      };

      // --- THE FIX IS HERE ---
      mockKonvaGroup = {
        id: jest.fn().mockReturnValue('room_resize_test'),
        name: jest.fn().mockReturnValue('room_resize_test_room_group'),
        findOne: jest.fn().mockReturnValue(mockRoomShape),
        getChildren: jest.fn().mockReturnValue([]),
        
        // CRITICAL: Add the 'children' property so 'this.group.children.length' works
        children: [], 
        
        destroyChildren: jest.fn(),
        add: jest.fn(),
        
        scaleX: jest.fn().mockReturnValue(1),
        scaleY: jest.fn().mockReturnValue(1),
        rotation: jest.fn().mockReturnValue(0),
        position: jest.fn().mockReturnValue({ x: 0, y: 0 }),
        
        off: jest.fn(),
        on: jest.fn(),
        draggable: jest.fn(),
        getLayer: jest.fn().mockReturnValue({ batchDraw: jest.fn() }),
        
        _initialRotation: 0
      };

      roomEntity.group = mockKonvaGroup;
      jest.spyOn(roomEntity, 'render');
    });

    it('should bake SCALE (2x) into polygon and reset group scale to 1', () => {
      // --- ARRANGE ---
      // Simulate User Action: User stretched width by 2x
      // We update the mock to return '2' when the handler asks "what is the current scale?"
      mockKonvaGroup.scaleX.mockReturnValue(2); 
      mockKonvaGroup.scaleY.mockReturnValue(1);

      const mockEvent = { target: mockKonvaGroup, cancelBubble: false };

      // --- ACT ---
      (roomHandler as any).handleRoomResizeEnd(mockEvent, roomEntity);

      // --- ASSERT ---
      
      // 1. Verify Data Update (Baking)
      // Original width: 10. Scale: 2. New width should be 20.
      const newPolygon = roomEntity.polygon;
      const width = Math.abs(newPolygon[1].x - newPolygon[0].x);
      
      console.log('Original Width: 10, ScaleX: 2, New Width:', width);
      expect(width).toBeCloseTo(20); 

      // 2. Verify Visual Reset
      // The handler must call scaleX(1) to reset the visual group
      expect(mockKonvaGroup.scaleX).toHaveBeenCalledWith(1);
      expect(mockKonvaGroup.scaleY).toHaveBeenCalledWith(1);
      
      // 3. Verify Re-render
      expect(roomEntity.render).toHaveBeenCalled();
    });

    it('should update TRANSFORM matrix when ROTATED and reset group rotation', () => {
      // --- ARRANGE ---
      // Simulate User Action: Rotated by 90 degrees
      mockKonvaGroup.rotation.mockReturnValue(90);
      mockKonvaGroup._initialRotation = 0;

      const mockEvent = { target: mockKonvaGroup, cancelBubble: false };

      // --- ACT ---
      (roomHandler as any).handleRoomResizeEnd(mockEvent, roomEntity);

      // --- ASSERT ---
      
      // 1. Verify Entity Transform
      const MathUtils = require('../Utils/MathUtils').MathUtils;
      const transformData = MathUtils.extractTransformData(roomEntity.transform);
      
      console.log('User Rotation: 90, Entity Transform Rotation:', transformData.rotation);
      expect(transformData.rotation).toBeCloseTo(90);

      // 2. Verify Visual Reset
      // Handler must call rotation(0)
      expect(mockKonvaGroup.rotation).toHaveBeenCalledWith(0);
    });

    it('should handle complex transformation (Scale + Rotate + Move)', () => {
      // --- ARRANGE ---
      // Scale 2x, Rotate 45deg, Move to (100, 100)
      mockKonvaGroup.scaleX.mockReturnValue(2);
      mockKonvaGroup.rotation.mockReturnValue(45);
      mockKonvaGroup.position.mockReturnValue({ x: 100, y: 100 });
      mockKonvaGroup._initialRotation = 0;

      const mockEvent = { target: mockKonvaGroup, cancelBubble: false };

      // --- ACT ---
      (roomHandler as any).handleRoomResizeEnd(mockEvent, roomEntity);

      // --- ASSERT ---
      const MathUtils = require('../Utils/MathUtils').MathUtils;
      
      // 1. Check Polygon Size (Scale baked)
      const p0 = roomEntity.polygon[0];
      const p1 = roomEntity.polygon[1];
      const dist = Math.sqrt(Math.pow(p1.x - p0.x, 2) + Math.pow(p1.y - p0.y, 2));
      expect(dist).toBeCloseTo(20); // 10 * 2 = 20

      // 2. Check Transform (Rotation baked)
      const transformData = MathUtils.extractTransformData(roomEntity.transform);
      expect(transformData.rotation).toBeCloseTo(45);
      
      // 3. Check Position (Center moved)
      expect(transformData.posX).not.toBe(0);
      expect(transformData.posZ).not.toBe(0);

      // 4. Verify Reset calls
      expect(mockKonvaGroup.position).toHaveBeenCalledWith({ x: 0, y: 0 });
      expect(mockKonvaGroup.rotation).toHaveBeenCalledWith(0);
      expect(mockKonvaGroup.scaleX).toHaveBeenCalledWith(1);
    });
  });