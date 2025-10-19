// src/modules/FloorPlan/models/FloorPlan.ts
import { Room } from './Room'
import * as THREE from 'three'
import { RoomRenderer } from '../../presentation/renderers/RoomRenderer'
import { ArchitecturalElement } from './ArchitecturalElement'
import { RawRoomData } from '../../../types'
import { JsonData, FlattenedData, Delta } from '@/types/Data'
import { Wall } from './RoomElements'
import { MathUtils } from '../../utils/MathUtils'

export class FloorPlan {
  rooms: Room[]
  version: string | null

  constructor() {
    this.rooms = []
    this.version = null
  }

  static fromJson(jsonData: JsonData): FloorPlan {
    const plan = new FloorPlan()
    plan.version = jsonData.version
    const floor = jsonData.rooms? jsonData.rooms[0].floors[0] : null;
    const rotation = MathUtils.getRotationFromMatrix(floor.transform)
    plan.rooms = jsonData.rooms ? jsonData.rooms.map(roomData => {

      return new Room(roomData,rotation)
    }) : []
    return plan
  }

  getRoomById(roomId: string): Room | undefined {
    return this.rooms.find(r => r.id === roomId)
  }

  mergeRooms(roomAId: string, roomBId: string, newRoomName: string = "Merged Room"): Room | null {
    const roomA = this.getRoomById(roomAId)
    const roomB = this.getRoomById(roomBId)

    if (!roomA || !roomB || roomA.status === 'cancelled' || roomB.status === 'cancelled') {
      console.error("Cannot merge: One or both rooms not found or already cancelled.")
      return null
    }

    roomA.status = 'cancelled'
    roomB.status = 'cancelled'

    const combinedElementsData: RawRoomData = {
      walls: [...roomA.walls, ...roomB.walls].map(e => ({ ...e, transform: e.transform.toArray() })),
      doors: [...roomA.doors, ...roomB.doors].map(e => ({ ...e, transform: e.transform.toArray() })),
      windows: [...roomA.windows, ...roomB.windows].map(e => ({ ...e, transform: e.transform.toArray() })),
      openings: [...roomA.openings, ...roomB.openings].map(e => ({ ...e, transform: e.transform.toArray() })),
      objects: [...roomA.furniture, ...roomB.furniture].map(e => ({ ...e, transform: e.transform.toArray() })),
      floors: [
        {
          polygonCorners: [
            ...roomA.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0]),
            ...roomB.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0])
          ]
        }
      ],
      sections: [{ label: newRoomName }], // Set the new room name
      story: roomA.story // Assume same story
    }

    const newRoom = new Room(combinedElementsData, roomA.rotation)
    newRoom.status = 'active' // The merged room is active
    this.rooms.push(newRoom)

    console.log(`Merged room "${roomA.name}" and "${roomB.name}" into "${newRoom.name}" (ID: ${newRoom.id})`)
    console.log(`Old rooms "${roomA.name}" (ID: ${roomA.id}) and "${roomB.name}" (ID: ${roomB.id}) marked as cancelled.`)

    return newRoom
  }

  moveRoom(roomId: string, delta: Delta): void {
    const room = this.getRoomById(roomId)
    if (!room) {
      console.error(`Room with ID ${roomId} not found.`)
      return
    }

    const deltaVector = new THREE.Vector3(delta.x, delta.y, delta.z || 0)
    room.move(deltaVector)
    console.log(`Room "${room.name}" (ID: ${roomId}) moved by (${delta.x}, ${delta.y})`)
  }

  public deleteRoom(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex(r => r.id === roomId);
    if (roomIndex > -1) {
      this.rooms.splice(roomIndex, 1);
      // Here you might need to add logic to update walls or other connected elements
      console.log(`Room ${roomId} deleted from FloorPlan model.`);
      return true;
    }
    console.warn(`Room ${roomId} not found for deletion.`);
    return false;
  }
  public removeWall(roomId: string, wallId: string): boolean {
    const room = this.getRoomById(roomId);
    if (!room) {
      console.warn(`Room ${roomId} not found for wall removal.`);
      return false;
    }

    const wall = room.walls.find(w => w.id === wallId);
    if (!wall) {
      console.warn(`Wall ${wallId} not found in room ${roomId}.`);
      return false;
    }

    // Instead of removing the wall, mark it as deleted/invisible
    wall.isVisible = false;
    wall.isDeleted = true;

    // Keep the polygon points intact - DON'T modify displayPolygon
    console.log(`Wall ${wallId} marked as deleted in room ${roomId}. Polygon points preserved.`);

    return true;
  }
  getFlattenedActiveElementsForViewer(): FlattenedData {
    const flattenedData: FlattenedData = {
      walls: [],
      doors: [],
      windows: [],
      openings: [],
      objects: [], // FloorPlanViewer uses 'objects' for furniture
      rooms: []    // To pass room polygons to the new RoomRenderer
    }

    this.rooms.forEach(room => {
      if (room.status === 'active' || room.status === 'cancelled') { // Include cancelled for drawing them red
        room.walls.forEach((w: ArchitecturalElement) => flattenedData.walls.push({ ...w, transform: w.transform.toArray(), id: w.id }))
        room.doors.forEach((d: ArchitecturalElement) => flattenedData.doors.push({ ...d, transform: d.transform.toArray(), id: d.id }))
        room.windows.forEach((w: ArchitecturalElement) => flattenedData.windows.push({ ...w, transform: w.transform.toArray(), id: w.id }))
        room.openings.forEach((o: ArchitecturalElement) => flattenedData.openings.push({ ...o, transform: o.transform.toArray(), id: o.id }))
        room.furniture.forEach((f: ArchitecturalElement) => flattenedData.objects.push({ ...f, transform: f.transform.toArray(), id: f.id }))

        // Add room itself for drawing its polygon and label
        flattenedData.rooms.push({
          id: room.id,
          name: room.name,
          status: room.status,
          polygon: room.displayPolygon.map((p: THREE.Vector2) => ({ x: p.x, y: p.y })), // Convert Vector2 to {x,y} for Konva
          center: room.getCenter(),
          transform: room.floors[0]?.transform.toArray() || new THREE.Matrix4().toArray(),
          walls: room.walls
        })
      }
    })

    return flattenedData
  }
  public bringtofont(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex(r => r.id === roomId);
    if (roomIndex === -1) {
      console.warn(`Room ${roomId} not found for bringing to front.`);
      return false;
    }

    // Nếu room đã ở cuối danh sách (trên cùng) thì không cần làm gì
    if (roomIndex === this.rooms.length - 1) {
      console.log(`Room "${this.rooms[roomIndex].name}" is already at the front.`);
      return true;
    }

    // Hoán đổi vị trí với room ngay phía trên (index + 1)
    const roomAbove = this.rooms[roomIndex + 1];
    [this.rooms[roomIndex], this.rooms[roomIndex + 1]] = [this.rooms[roomIndex + 1], this.rooms[roomIndex]];

    console.log(`Room "${this.rooms[roomIndex + 1].name}" brought to front (swapped with "${roomAbove.name}")`);
    console.log('New room order:', this.rooms.map((r, idx) => `${idx}: ${r.name}`));

    return true;
  }

  public sendtoback(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex(r => r.id === roomId);
    if (roomIndex === -1) {
      console.warn(`Room ${roomId} not found for sending to back.`);
      return false;
    }

    // Nếu room đã ở đầu danh sách (dưới cùng) thì không cần làm gì
    if (roomIndex === 0) {
      console.log(`Room "${this.rooms[roomIndex].name}" is already at the back.`);
      return true;
    }

    // Hoán đổi vị trí với room ngay phía dưới (index - 1)
    const roomBelow = this.rooms[roomIndex - 1];
    [this.rooms[roomIndex], this.rooms[roomIndex - 1]] = [this.rooms[roomIndex - 1], this.rooms[roomIndex]];

    console.log(`Room "${this.rooms[roomIndex - 1].name}" sent to back (swapped with "${roomBelow.name}")`);
    console.log('New room order:', this.rooms.map((r, idx) => `${idx}: ${r.name}`));

    return true;
  }
  public duplicateRoom(roomId: string, offset?: Delta): Room | null {
    console.log('DEBUG: duplicateRoom called with roomId =', roomId);
    console.log('DEBUG: Available rooms =', this.rooms.map(r => ({ id: r.id, name: r.name })));

    const room = this.getRoomById(roomId);
    if (!room) {
      console.warn(`Room ${roomId} not found for duplication.`);
      return null;
    }

    // Tạo offset mặc định nếu không được cung cấp - offset nhỏ để gần nhau
    const defaultOffset = new THREE.Vector3(1, 1, 0);
    const offsetVector = offset ? new THREE.Vector3(offset.x, offset.y, offset.z || 0) : defaultOffset;

    console.log('DEBUG: Offset vector =', { x: offsetVector.x, y: offsetVector.y, z: offsetVector.z });

    // Tạo tên mới với "_copy"
    const newRoomName = `${room.name}_copy`;

    const duplicatedRoom = room.duplicate(offsetVector, newRoomName);
    this.rooms.push(duplicatedRoom);

    console.log('=== OBJECT MỚI ĐÃ ĐƯỢC TẠO ===');
    console.log(`Successfully duplicated room "${room.name}" (ID: ${roomId}) to "${duplicatedRoom.name}" (ID: ${duplicatedRoom.id})`);

    // Hiển thị thông tin chi tiết như khi click room
    const newCenter = duplicatedRoom.getCenter();
    const newPolygon = duplicatedRoom.displayPolygon.map(p => ({ x: p.x, y: p.y }));
    const newArea = this._calculateArea(newPolygon);
    const newBounds = this._getRoomBounds(newPolygon);

    // So sánh với phòng gốc
    const originalCenter = room.getCenter();
    const originalPolygon = room.displayPolygon.map(p => ({ x: p.x, y: p.y }));
    const originalArea = this._calculateArea(originalPolygon);
    const originalBounds = this._getRoomBounds(originalPolygon);

    console.log('=== SO SÁNH VỚI PHÒNG GỐC ===');
    console.log('Original room:', {
      id: room.id,
      name: room.name,
      center: originalCenter,
      area: originalArea,
      bounds: originalBounds
    });
    console.log('Distance moved:', {
      x: Number((newCenter.x - originalCenter.x).toFixed(2)),
      y: Number((newCenter.y - originalCenter.y).toFixed(2))
    });
    console.log('Area difference:', Number((newArea - originalArea).toFixed(2)));

    return duplicatedRoom;
  }

  /**
   * Update room transform after drag operation
   * @param roomId - ID of the room to update
   * @param newTransform - New transform matrix (16-element array)
   */
  public updateRoomTransform(roomId: string, newTransform: number[]): boolean {
    const room = this.getRoomById(roomId);
    if (!room || !room.floors[0]) {
      console.warn(`Room ${roomId} or its floor not found for transform update.`);
      return false;
    }

    // Update the floor's transform matrix
    room.floors[0].transform.fromArray(newTransform);
    return true;
  }

  /**
   * Update room polygon and transform after resize operation
   * @param roomId - ID of the room to update
   * @param newPolygon - New polygon points
   * @param newCenter - New center point
   * @param newTransform - New transform matrix
   */
  public updateRoomGeometry(roomId: string, newPolygon: { x: number, y: number }[], newCenter: { x: number, y: number }, newTransform: number[]): boolean {
    const room = this.getRoomById(roomId);
    if (!room || !room.floors[0]) {
      console.warn(`Room ${roomId} or its floor not found for geometry update.`);
      return false;
    }

    // Update the floor's polygon corners
    // Convert from 2D {x, y} to 3D [x, y, z] format
    room.floors[0].polygonCorners = newPolygon.map(p => [p.x, 0, p.y]); // Y is up in 3D, so use 0

    // Update the floor's transform matrix
    room.floors[0].transform.fromArray(newTransform);

    console.log(`Updated geometry for room "${room.name}" (ID: ${roomId})`);
    return true;
  }

  // Helper method để tính diện tích polygon
  private _calculateArea(polygon: { x: number, y: number }[]): number {
    if (polygon.length < 3) return 0;

    let area = 0;
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      area += polygon[i].x * polygon[j].y;
      area -= polygon[j].x * polygon[i].y;
    }
    return Math.abs(area) / 2;
  }

  // Helper method để tính bounding box
  private _getRoomBounds(polygon: { x: number, y: number }[]): { minX: number, minY: number, maxX: number, maxY: number, width: number, height: number } {
    if (polygon.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    const xs = polygon.map(p => p.x);
    const ys = polygon.map(p => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);

    return {
      minX: Number(minX.toFixed(2)),
      minY: Number(minY.toFixed(2)),
      maxX: Number(maxX.toFixed(2)),
      maxY: Number(maxY.toFixed(2)),
      width: Number((maxX - minX).toFixed(2)),
      height: Number((maxY - minY).toFixed(2))
    };
  }



  // // Sắp xếp các điểm polygon thành 4 array theo hướng
  // public sortPolygonPoints(roomId: string): { topPoints: any[], bottomPoints: any[], leftPoints: any[], rightPoints: any[] } | null {
  //   const room = this.getRoomById(roomId);
  //   if (!room || !room.displayPolygon || !room.displayPolygon.length) {
  //     console.warn(`Room ${roomId} not found or no polygon data.`);
  //     return null;
  //   }

  //   const points = room.displayPolygon;
  //   const topPoints: any[] = [];
  //   const bottomPoints: any[] = [];
  //   const leftPoints: any[] = [];
  //   const rightPoints: any[] = [];

  //   // Tìm min/max để xác định ranh giới
  //   let minX = points[0].x, maxX = points[0].x;
  //   let minY = points[0].y, maxY = points[0].y;

  //   points.forEach(point => {
  //     minX = Math.min(minX, point.x);
  //     maxX = Math.max(maxX, point.x);
  //     minY = Math.min(minY, point.y);
  //     maxY = Math.max(maxY, point.y);
  //   });

  //   console.log(`Boundaries - minX: ${minX}, maxX: ${maxX}, minY: ${minY}, maxY: ${maxY}`);

  //   // Thêm tolerance cho việc so sánh
  //   const tolerance = 0.1;

  //   // Phân loại điểm theo vị trí - lấy tất cả điểm NHƯNG BỎ các điểm min/max (với tolerance)
  //   points.forEach(point => {
  //     // Top points: Lấy tất cả các điểm NHƯNG BỎ các điểm có y gần minY (với tolerance)
  //     if (Math.abs(point.y - minY) > tolerance) {
  //       topPoints.push(point);
  //     }
  //     // Bottom points: Lấy tất cả các điểm NHƯNG BỎ các điểm có y gần maxY (với tolerance)
  //     if (Math.abs(point.y - maxY) > tolerance) {
  //       bottomPoints.push(point);
  //     }
  //     // Left points: Lấy tất cả các điểm NHƯNG BỎ các điểm có x gần minX (với tolerance)
  //     if (Math.abs(point.x - minX) > tolerance) {
  //       leftPoints.push(point);
  //     }
  //     // Right points: Lấy tất cả các điểm NHƯNG BỎ các điểm có x gần maxX (với tolerance)
  //     if (Math.abs(point.x - maxX) > tolerance) {
  //       rightPoints.push(point);
  //     }
  //   });

  //   console.log(`=== SẮP XẾP ĐIỂM POLYGON ROOM ${roomId} ===`);
  //   console.log(`Top Points (bỏ y=${minY}, ${topPoints.length} điểm):`, topPoints);
  //   console.log(`Bottom Points (bỏ y=${maxY}, ${bottomPoints.length} điểm):`, bottomPoints);
  //   console.log(`Left Points (bỏ x=${minX}, ${leftPoints.length} điểm):`, leftPoints);
  //   console.log(`Right Points (bỏ x=${maxX}, ${rightPoints.length} điểm):`, rightPoints);
  //   console.log(`==========================================`);

  //   return { topPoints, bottomPoints, leftPoints, rightPoints };
  // }
  // //snap value
  // public print_polygon(roomId: string): void {
  //   const room = this.getRoomById(roomId);
  //   if (!room) {
  //     console.warn(`Room ${roomId} not found for printing polygon.`);
  //     return;
  //   }
  //   this.sortPolygonPoints(roomId);
  //   console.log(`Polygon of room ${roomId}:`, room.displayPolygon);
  // }
}

// Re-export Room for external use
export { Room } from './Room'
