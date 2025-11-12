import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { FurnitureData } from './FurnitureRenderer';
import { FloorPlan } from '../../domain/models/FloorPlan';
import { EventBus } from '../../core/EventBus';

export class DoorRenderer {
  static handleDragStart(e: Konva.KonvaEventObject<DragEvent>): void {
    const doorGroup = e.target as Konva.Group;
    doorGroup.setAttr('startPos', { x: doorGroup.x(), y: doorGroup.y() });
  }

  static handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData[],
    floorPlan: FloorPlan,
    snapThreshold: number
  ): void {
    // Add 09/11/2025
    const doorGroup = e.target as Konva.Group;
    const doorId = doorGroup.id();
    const door = furnitureData.find((d: FurnitureData) => d.id === doorId);
    if (!door) return;

    const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;
    if (!rect) {
      console.error(`Opening rect not found for door ${door.id}`);
      return;
    }

    const rectLocalCenter = {
      x: rect.width() / 2,
      y: rect.height() / 2,
    };
    // Set offset mới
    doorGroup.offsetX(rectLocalCenter.x);
    doorGroup.offsetY(rectLocalCenter.y);

    // Lấy vị trí hiện tại
    const currentX = doorGroup.x();
    const currentY = doorGroup.y();

    // Nếu opening có roomId, tìm wall gần nhất để snap
    // if (door.roomId) {
    const snapPoint = DoorRenderer.findNearestWallSnapPoint(
      currentX,
      currentY,
      door.roomId,
      floorPlan,
      snapThreshold
    );

    if (snapPoint) {
      // Snap đến wall gần nhất
      doorGroup.position({ x: snapPoint.x, y: snapPoint.y });
      doorGroup.rotation(snapPoint.rotation);
      doorGroup.getLayer()?.batchDraw();
    }
    // }
  }

  static findNearestWallSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null,
    floorPlan: FloorPlan,
    snapThreshold: number
  ): { x: number; y: number; rotation: number } | null {
    if (!floorPlan) return null;

    let minDistance = snapThreshold;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    // Duyệt qua tất cả các rooms
    for (const room of floorPlan.rooms) {
      if (room.status !== 'active' || !room.floors[0]) continue;

      // Lấy polygon của phòng và transform
      const roomPolygon = room.displayPolygon;
      const roomTransform = room.floors[0].transform.toArray();
      const transformData = MathUtils.extractTransformData(roomTransform);

      // Áp dụng transform để chuyển polygon sang world coordinates
      const transformedPolygon = roomPolygon.map((p: THREE.Vector2) => {
        const radians = (transformData.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        const rotatedX = p.x * cos - p.y * sin;
        const rotatedY = p.x * sin + p.y * cos;

        return {
          x: rotatedX + transformData.posX,
          y: rotatedY + transformData.posZ,
        };
      });

      // Tìm wall gần nhất trong room này
      for (let i = 0; i < transformedPolygon.length; i++) {
        const startPoint = transformedPolygon[i];
        const endPoint =
          transformedPolygon[(i + 1) % transformedPolygon.length];

        // Kiểm tra wall có tồn tại và visible không
        const wall = room.walls[i];
        if (!wall || wall.isDeleted || !wall.isVisible) continue;

        // Tính khoảng cách từ point đến wall line
        const result = MathUtils.pointToLineSegmentDistance(
          pointX,
          pointY,
          startPoint.x,
          startPoint.y,
          endPoint.x,
          endPoint.y
        );

        if (result.distance < minDistance) {
          minDistance = result.distance;
          // Tính góc của wall (từ startPoint đến endPoint)
          const dx = endPoint.x - startPoint.x;
          const dy = endPoint.y - startPoint.y;
          // Tính góc theo độ (0° = hướng phải, tăng ngược chiều kim đồng hồ)
          // Cần chuyển từ Math.atan2 (radians) sang degrees
          const wallAngle = Math.atan2(dy, dx) * (180 / Math.PI);
          snapPoint = {
            x: result.point.x,
            y: result.point.y,
            rotation: wallAngle,
          };
        }
      }
    }

    return snapPoint;
  }

  /**
   * Tìm room chứa điểm (opening) hoặc null nếu không nằm trong room nào
   * @param pointX - Tọa độ x của opening
   * @param pointY - Tọa độ y của opening
   * @returns ID của room chứa opening hoặc null
   */
  static findRoomContainingPoint(
    pointX: number,
    pointY: number,
    floorPlan: FloorPlan
  ): string | null {
    if (!floorPlan) return null;

    // Duyệt qua tất cả các rooms (ưu tiên active rooms)
    for (const room of floorPlan.rooms) {
      if (room.status !== 'active' || !room.floors[0]) continue;

      const roomPolygon = room.displayPolygon;
      const roomTransform = room.floors[0].transform.toArray();
      const transformData = MathUtils.extractTransformData(roomTransform);

      // Áp dụng transform để chuyển polygon sang world coordinates
      const transformedPolygon = roomPolygon.map((p: THREE.Vector2) => {
        const radians = (transformData.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        const rotatedX = p.x * cos - p.y * sin;
        const rotatedY = p.x * sin + p.y * cos;

        return {
          x: rotatedX + transformData.posX,
          y: rotatedY + transformData.posZ,
        };
      });

      // Kiểm tra điểm có nằm trong polygon không
      if (
        MathUtils.isPointInPolygonPoints(pointX, pointY, transformedPolygon)
      ) {
        return room.id;
      }
    }

    return null;
  }

  static handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData[],
    floorPlan: FloorPlan,
    snapThreshold: number,
    eventBus: EventBus
  ): void {
    // Có thể thêm logic khi kết thúc drag
    const doorGroup = e.target as Konva.Group;
    const doorId = doorGroup.id();
    const door = furnitureData.find((d: FurnitureData) => d.id === doorId);
    if (!door) return;

    // Lấy vị trí mới sau khi drag
    let newX = doorGroup.x();
    let newY = doorGroup.y();
    let newRotation = doorGroup.rotation(); // Lấy rotation hiện tại từ Konva

    console.log('🚪 Door dragged to new position:', { x: newX, y: newY });
    // Tìm door trong data
    // Nếu opening có roomId, kiểm tra và snap về wall gần nhất
    if (door.roomId) {
      const snapPoint = DoorRenderer.findNearestWallSnapPoint(
        newX,
        newY,
        door.roomId,
        floorPlan,
        snapThreshold
      );

      if (snapPoint) {
        // Cập nhật vị trí với snap point
        newX = snapPoint.x;
        newY = snapPoint.y;
        newRotation = snapPoint.rotation;
        doorGroup.position({ x: newX, y: newY });
        doorGroup.rotation(newRotation);
      }
    }
    const newPosition = {
      x: doorGroup.x() * 100,
      y: -doorGroup.y() * 100,
    };
    // Tìm room chứa opening (sau khi snap)
    const containingRoomId = DoorRenderer.findRoomContainingPoint(
      newX,
      newY,
      floorPlan
    );
    console.log('Containing room ID:', containingRoomId);
    const oldRoomId = door.roomId || null;

    // Cập nhật position dựa trên source
    if (door.x !== undefined && door.y !== undefined) {
      // Door từ user drawing - cập nhật x, y (stage coordinates)
      door.x = newX * 100;
      door.y = -newY * 100;
      if (door.rotation !== undefined) {
        door.rotation = newRotation;
      }
    } else {
      // Door từ JSON - cập nhật transform
      if (door.transform) {
        door.transform[12] = newX;
        door.transform[14] = -newY;
      }
    }

    // if (containingRoomId !== oldRoomId && floorPlan) {
    //   const success = floorPlan.moveOpeningBetweenRooms(
    //     doorId,
    //     containingRoomId,
    //     oldRoomId
    //   )

    //   if (success) {
    //     // Cập nhật roomId trong door data
    //     door.roomId = containingRoomId
    //     console.log(`🚪 Opening ${doorId} moved from room ${oldRoomId || 'standalone'} to ${containingRoomId || 'standalone'}`)
    //   }
    // }

    // Emit event để notify outside
    eventBus.emit('furniture-dragged', {
      id: doorId,
      x: newPosition.x,
      y: newPosition.y,
      rotation: newRotation,
      door: door,
      roomId: door.roomId || null,
      type: 'door',
    });
  }
}
