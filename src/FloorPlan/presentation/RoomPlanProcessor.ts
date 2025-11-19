// src/FloorPlan/presentation/RoomPlanProcessor.ts
import { RawRoomData } from '../types';
import { MathUtils } from '../utils/MathUtils';
import * as THREE from 'three';

/**
 * RoomPlanProcessor - Xử lý dữ liệu room từ JSON
 * Cung cấp các hàm để đọc và xử lý thông tin từ room data
 */
export class RoomPlanProcessor {
  /**
   * Lấy rotation của room từ floor.transform
   * @param roomData - Dữ liệu room từ JSON
   * @returns Rotation angle (degrees) của room
   */
  static getRoomRotation(roomData: RawRoomData): number {
    // Lấy floor đầu tiên của room
    const floor =
      roomData.floors && roomData.floors[0] ? roomData.floors[0] : null;

    if (!floor || !floor.transform) {
      console.warn('[RoomPlanProcessor] No floor or transform found for room');
      return 0;
    }

    // Chuyển transform sang array nếu cần
    let transformArray: number[];
    if (floor.transform instanceof THREE.Matrix4) {
      transformArray = floor.transform.toArray();
    } else if (Array.isArray(floor.transform)) {
      transformArray = floor.transform;
    } else if (floor.transform instanceof Float32Array) {
      transformArray = Array.from(floor.transform);
    } else {
      console.warn('[RoomPlanProcessor] Invalid transform type');
      return 0;
    }

    // Tính rotation từ transform matrix sử dụng extractTransformData
    // Để nhất quán với cách tính trong codebase
    const transformData = MathUtils.extractTransformData(transformArray);
    const rotation = transformData.rotation;

    console.log('[RoomPlanProcessor] Room rotation:', rotation, 'degrees');
    return rotation;
  }

  /**
   * Tính điểm start và end của wall từ wall.transform và dimensions
   * Sử dụng rotation của room thay vì rotation từ wall.transform
   * @param wallData - Dữ liệu wall từ JSON (có transform và dimensions)
   * @param roomRotation - Rotation của room (degrees) từ floor.transform
   * @returns Object chứa điểm start và end của wall
   */
  static getWallStartEnd(
    wallData: {
      transform: number[] | Float32Array | THREE.Matrix4;
      dimensions?: number[];
    },
    roomRotation: number
  ): {
    start: { x: number; y: number };
    end: { x: number; y: number };
    center: { x: number; y: number };
    rotation: number;
    length: number;
  } {
    // Chuyển transform sang array nếu cần
    let transformArray: number[];
    if (wallData.transform instanceof THREE.Matrix4) {
      transformArray = wallData.transform.toArray();
    } else if (wallData.transform instanceof Float32Array) {
      transformArray = Array.from(wallData.transform);
    } else {
      transformArray = wallData.transform;
    }

    // Lấy dimensions (d1 = length, d2 = thickness, d3 = height)
    const dimensions = wallData.dimensions || [0, 0, 0];
    const length = dimensions[0]; // Chiều dài wall
    const thickness = dimensions[1] || 200; // Độ dày wall (default 200)

    // Extract position từ transform matrix
    // Lưu ý: Position từ wall.transform có thể là:
    // - Local position (nếu dữ liệu từ JSON chưa được rotate)
    // - World position (nếu dữ liệu đã được rotate trong Room constructor)
    // Trong cả hai trường hợp, chúng ta sử dụng rotation của room để tính start/end
    const elements = transformArray;

    // Lấy center position từ transform matrix
    // elements[12] = position X
    // elements[14] = position Z (trong 3D), map sang Y trong 2D và đảo dấu
    const centerX = elements[12];
    const centerY = -elements[14]; // Đảo dấu vì hệ tọa độ 2D

    // Sử dụng rotation của room (từ floor.transform) thay vì rotation từ wall.transform
    // Điều này đảm bảo tất cả walls trong room có cùng rotation với room
    // Chuyển rotation từ degrees sang radians
    const rotationRad = (roomRotation * Math.PI) / 180;

    // Tính điểm start và end của wall
    // Wall nằm ngang (theo trục X local), center là trung điểm
    const halfLength = length / 2;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    // Tính vector direction (theo hướng wall)
    const dirX = cos;
    const dirY = sin;

    // Tính điểm start và end
    const startX = centerX - dirX * halfLength;
    const startY = centerY - dirY * halfLength;
    const endX = centerX + dirX * halfLength;
    const endY = centerY + dirY * halfLength;

    return {
      start: { x: startX, y: startY },
      end: { x: endX, y: endY },
      center: { x: centerX, y: centerY },
      rotation: roomRotation, // Sử dụng rotation của room
      length,
    };
  }

  /**
   * Lấy tất cả walls với start và end points từ room data
   * Sử dụng rotation của room thay vì rotation từ wall.transform
   * @param roomData - Dữ liệu room từ JSON
   * @returns Array chứa thông tin của các walls với start, end points
   */
  static getRoomWalls(roomData: RawRoomData): Array<{
    wallId: string;
    start: { x: number; y: number };
    end: { x: number; y: number };
    center: { x: number; y: number };
    rotation: number;
    length: number;
    thickness: number;
    height: number;
  }> {
    if (!roomData.walls || roomData.walls.length === 0) {
      console.warn('[RoomPlanProcessor] No walls found in room data');
      return [];
    }

    // Lấy rotation của room từ floor.transform
    const roomRotation = this.getRoomRotation(roomData);

    return roomData.walls.map((wall: any, index: number) => {
      // Sử dụng rotation của room thay vì rotation từ wall.transform
      const wallInfo = this.getWallStartEnd(
        {
          transform: wall.transform,
          dimensions: wall.dimensions,
        },
        roomRotation
      );

      // Lấy thông tin thêm từ wall data
      const dimensions = wall.dimensions || [0, 0, 0];
      const thickness = dimensions[1] || 200;
      const height = dimensions[2] || 3000;

      return {
        wallId: wall.identifier || wall.id || `wall_${index}`,
        start: wallInfo.start,
        end: wallInfo.end,
        center: wallInfo.center,
        rotation: wallInfo.rotation, // Rotation của room
        length: wallInfo.length,
        thickness,
        height,
      };
    });
  }

  /**
   * Process room data từ JSON
   * Trả về thông tin đã xử lý của room
   * @param roomData - Dữ liệu room từ JSON
   * @returns Object chứa thông tin đã xử lý của room
   */
  static processRoomData(roomData: RawRoomData): {
    rotation: number;
    walls: Array<{
      wallId: string;
      start: { x: number; y: number };
      end: { x: number; y: number };
      center: { x: number; y: number };
      rotation: number;
      length: number;
      thickness: number;
      height: number;
    }>;
    floorTransform?: number[];
    roomName?: string;
    roomId?: string;
  } {
    // Lấy rotation từ floor.transform
    const rotation = this.getRoomRotation(roomData);

    // Lấy thông tin walls
    const walls = this.getRoomWalls(roomData);

    // Lấy floor transform nếu có
    const floor =
      roomData.floors && roomData.floors[0] ? roomData.floors[0] : null;
    let floorTransform: number[] | undefined;
    if (floor && floor.transform) {
      if (floor.transform instanceof THREE.Matrix4) {
        floorTransform = floor.transform.toArray();
      } else if (Array.isArray(floor.transform)) {
        floorTransform = floor.transform;
      } else if (floor.transform instanceof Float32Array) {
        floorTransform = Array.from(floor.transform);
      }
    }

    return {
      rotation,
      walls,
      floorTransform,
      roomName:
        roomData.name || roomData.sections?.[0]?.label || 'Unnamed Room',
      roomId: roomData.id,
    };
  }
}
