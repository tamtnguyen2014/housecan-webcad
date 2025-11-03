// src/FloorPlan/helpers/RoomDrawHelper.ts
import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import * as THREE from 'three';
/**
 * RoomDrawHelper.ts
 * Helper functions cho Room drawing
 * Sử dụng DragDrawingHelper và PointDrawingHelper classes
 */

import { DragConfig } from '../drawing/DragDrawingHelper';
import { PointConfig } from '../drawing/PointDrawingHelper';
import { Point } from '../../types';

export enum DrawMode {
  NONE = 'none',
  DRAG = 'drag', // Kéo thả - vẽ rectangle
  POINT = 'point', // Chấm điểm - vẽ polygon
}

interface RoomDrawConfig {
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  previewOpacity: number;
  pointRadius: number;
  pointColor: string;
  minPoints: number;
}

const DEFAULT_CONFIG: RoomDrawConfig = {
  fillColor: '#4ade80',
  strokeColor: '#16a34a',
  strokeWidth: 3,
  previewOpacity: 0.8,
  pointRadius: 6,
  pointColor: '#ef4444',
  minPoints: 3,
};

export interface CreatedRoomPayload {
  mode: DrawMode;
  polygon: Point[];
  rawRoomData: any;
}

/**
 * Create drag config for room drawing
 */
export function createDragRoomConfig(roomType?: any): DragConfig {
  return {
    eventName: 'room-drawn',
    createDataCallback: ({ startPos, endPos }) => {
      // Convert 2 points to polygon (rectangle)
      const polygon: Point[] = [
        { x: startPos.x, y: startPos.y },
        { x: endPos.x, y: startPos.y },
        { x: endPos.x, y: endPos.y },
        { x: startPos.x, y: endPos.y },
      ];

      console.log(
        '📦 [PREVIEW] startPos:',
        startPos,
        'endPos:',
        endPos,
        'polygon:',
        polygon
      );

      const rawRoomData = convertToRawRoomData(polygon, roomType);

      // Return data that will be wrapped by DragDrawingHelper
      return {
        mode: DrawMode.DRAG,
        polygon,
        rawRoomData,
      };
    },
  };
}

/**
 * Create point config for room drawing
 */
export function createPointRoomConfig(roomType?: any): PointConfig {
  return {
    minPoints: 3,
    eventName: 'room-drawn',
    createDataCallback: (points: Point[]) => {
      console.log('📦 [PREVIEW POINT] points:', points);
      const rawRoomData = convertToRawRoomData(points, roomType);

      // Return data that will be wrapped by PointDrawingHelper
      return {
        mode: DrawMode.POINT,
        polygon: points,
        rawRoomData,
      };
    },
  };
}

/**
 * Convert polygon to RawRoomData format
 */
function convertToRawRoomData(polygon: Point[], roomType?: any): any {
  // For new room, transform should be at origin (0, 0)
  // The polygon points will be relative to this origin

  // Create transform matrix (identity matrix with translation at origin)
  const transform = new THREE.Matrix4();
  transform.setPosition(0, 0, 0); // Origin at (0, 0, 0)

  // Convert transform to array
  const transformArray = new Array(16);
  transform.toArray(transformArray);

  // Create walls from polygon
  const walls = createWallsFromPolygon(polygon);

  return {
    identifier: `room_${Date.now()}`,
    category: { room: {} },
    story: 'default',
    parentIdentifier: null,
    transform: transformArray,
    name: roomType?.name || 'New Room',
    key: roomType?.key || undefined, // Save room key for color mapping
    floors: [
      {
        identifier: `floor_${Date.now()}`,
        category: { floor: {} },
        story: 'default',
        parentIdentifier: `room_${Date.now()}`,
        transform: transformArray,
        dimensions: [0, 0, 0], // Floor doesn't need specific dimensions
        polygonCorners: polygon.map((p) => [p.x, p.y, 0]), // Convert to 3D coordinates
      },
    ],
    walls: walls,
  };
}

/**
 * Create walls from polygon points
 */
function createWallsFromPolygon(polygon: Point[]): any[] {
  const walls = [];

  for (let i = 0; i < polygon.length; i++) {
    const start = polygon[i];
    const end = polygon[(i + 1) % polygon.length];

    // Calculate wall center
    const centerX = (start.x + end.x) / 2;
    const centerY = (start.y + end.y) / 2;

    // Calculate wall length
    const length = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2);

    // Calculate rotation angle
    const angle = Math.atan2(end.y - start.y, end.x - start.x);

    // Create wall transform
    const wallTransform = new THREE.Matrix4();
    wallTransform.setPosition(centerX, 0, centerY);
    wallTransform.makeRotationY(angle);

    const wallTransformArray = new Array(16);
    wallTransform.toArray(wallTransformArray);

    walls.push({
      identifier: `wall_${Date.now()}_${i}`,
      category: { wall: {} },
      story: 'default',
      parentIdentifier: `room_${Date.now()}`,
      transform: wallTransformArray,
      dimensions: [length, 3000, 200], // [length, height, thickness] as array
    });
  }

  return walls;
}

/**
 * Room type color mapping based on key
 * Maps room keys from SidebarLeft to background colors
 */
export const ROOM_TYPE_COLOR_MAP: Record<string, string> = {
  bedroom: '#e3f2fd', // Light Blue - 洋室
  japanese: '#e8f5e8', // Light Green - 和室
  entrance: '#e1f5fe', // Light Cyan - 玄関
  porch: '#f3e5f5', // Light Purple - ポーチ
  garage: '#efebe9', // Light Brown - ガレージ
  living: '#fff9c4', // Light Yellow - リビング
  dining: '#fff8e1', // Light Cream - ダイニング
  kitchen: '#fff3e0', // Light Orange - キッチン
  living_dining: '#d4edda', // Light Mint - リビングダイニング
  living_dining_kitchen: '#ffeaa7', // Light Gold - LDK
  bathroom: '#c8e6c9', // Light Green 2 - 浴室
  toilet: '#a5d6a7', // Medium Light Green - トイレ
  washroom: '#e0f2f1', // Light Teal - 洗面所
  corridor: '#f5f5f5', // Light Gray - 廊下
  balcony: '#bbdefb', // Medium Light Blue - バルコニー
  tokonoma: '#fff59d', // Light Amber - 床の間
  engawa: '#e1bee7', // Medium Light Purple - 縁側
  loft: '#fce4ec', // Light Pink - 吹き抜け
  storage: '#e0e0e0', // Medium Light Gray - 収納
  earth_floor: '#d7ccc8', // Medium Light Brown - 土間
};

/**
 * Get room color based on room key
 * @param roomKey - The room key (e.g., 'bedroom', 'kitchen', etc.)
 * @returns Color string or null if not found
 */
export function getRoomTypeColor(roomKey: string | undefined): string | null {
  if (!roomKey) return null;
  return ROOM_TYPE_COLOR_MAP[roomKey.toLowerCase()] || null;
}
