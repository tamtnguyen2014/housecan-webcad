// src/modules/FloorPlan/models/Room.ts
import { Wall, Door, Window, Opening, Furniture, Floor } from './RoomElements';
import { ArchitecturalElement } from './ArchitecturalElement';
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { RawRoomData, RoomStatus } from '../../types';
import { MathUtils } from '../../utils/MathUtils';
import { duplicateRoomData } from '../../presentation/helpers/Duplicate_Front_Back';

export class Room {
  id: string; // UUID identifier for the room instance
  identifier?: string; // Original identifier from RawRoomData (used by RoomRenderer)
  name: string;
  key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
  menuId?: string; // ID from menu JSON (e.g., '10017' from room_menu.json) - different from id (UUID)
  story: string;
  status: RoomStatus;
  walls: Wall[];
  doors: Door[];
  windows: Window[];
  openings: Opening[];
  furniture: Furniture[];
  floors: Floor[];
  displayPolygon: THREE.Vector2[];
  rotation: number;
  areaSquareMeters: number;
  background_color?: string; // Background color from menu JSON
  wall_color?: string; // Wall color from menu JSON

  // Add missing properties to satisfy FloorPlanData/RoomData interface
  meta?: any;
  spec_master_id?: any;

  constructor(data: RawRoomData, rotation: number) {
    this.id = uuidv4(); // Generate unique UUID for this room instance
    // Save identifier from RawRoomData if available (used by RoomRenderer for context menu)
    // Chỉ dùng identifier nếu nó là UUID (có dấu gạch ngang), không dùng số như "40"
    const dataIdentifier = (data as any).identifier;
    const dataId = data.id;
    // Ưu tiên identifier nếu nó là UUID, nếu không thì kiểm tra data.id
    if (
      dataIdentifier &&
      typeof dataIdentifier === 'string' &&
      dataIdentifier.includes('-')
    ) {
      this.identifier = dataIdentifier; // UUID từ annotation.identifier
    } else if (dataId && typeof dataId === 'string' && dataId.includes('-')) {
      this.identifier = dataId; // UUID từ data.id
    } else {
      // Nếu không có UUID, dùng id mới được tạo (UUID)
      this.identifier = this.id;
    }
    // Check if data.name exists first, then fallback to sections
    this.name = data.name || data.sections?.[0]?.label || 'Unnamed Room';
    this.key = data.key; // Save room key for color mapping
    this.menuId = data.menuId; // Save menu ID from room_menu.json (e.g., '10017')
    this.background_color = data.background_color; // Save background color from menu JSON
    this.wall_color = data.wall_color; // Save wall color from menu JSON
    this.story = data.story || '';
    this.status = 'active';
    this.rotation = rotation;

    // Assign meta and spec_master_id from data
    this.meta = data.meta;
    this.spec_master_id = data.spec_master_id;

    this.walls = data.walls
      ? data.walls.map((w: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          if (rotation !== 0) {
            w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          }

          // =====  Set parentIdentifier để Wall biết nó thuộc phòng nào =====
          if (!w.parentIdentifier) {
            // Nếu wall data không có parentIdentifier, sẽ được set sau khi room được tạo
          }
          const wall = new Wall(w);
          return wall;
        })
      : [];

    // ===== Sau khi tạo room ID, cập nhật parentIdentifier cho tất cả walls =====
    this.walls.forEach((wall) => {
      if (!wall.parentIdentifier) {
        wall.parentIdentifier = this.id;
      }
    });
    this.doors = data.doors
      ? data.doors.map((d: any) => {
          if (rotation !== 0) {
            d.transform = MathUtils.rotateMatrix(d.transform, rotation);
          }
          return new Door(d);
        })
      : [];
    this.windows = data.windows
      ? data.windows.map((w: any) => {
          if (rotation !== 0) {
            w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          }
          return new Window(w);
        })
      : [];
    this.openings = data.openings
      ? data.openings.map((o: any) => {
          if (rotation !== 0) {
            o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          }
          return new Opening(o);
        })
      : [];
    this.furniture = data.objects
      ? data.objects.map((o: any) => {
          if (rotation !== 0) {
            o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          }
          return new Furniture(o);
        })
      : [];
    this.floors = data.floors
      ? data.floors.map((f: any) => {
          if (rotation !== 0) {
            f.transform = MathUtils.rotateMatrix(f.transform, rotation);
          }
          return new Floor(f);
        })
      : [];
    this.displayPolygon =
      this.floors.length > 0 ? this.floors[0].get2DPolygon() : [];
    this.areaSquareMeters = 0;
  }

  public getAreaSquareMeters(): number {
    return this.areaSquareMeters;
  }

  getAllElements(): ArchitecturalElement[] {
    return [
      ...this.walls,
      ...this.doors,
      ...this.windows,
      ...this.openings,
      ...this.furniture,
    ];
  }

  move(delta: THREE.Vector3): void {
    this.getAllElements().forEach((element) => element.move(delta));
    this.displayPolygon.forEach((p) =>
      p.add(new THREE.Vector2(delta.x, delta.y))
    );

    // Update the floor's transform matrix to reflect the move
    if (this.floors.length > 0 && this.floors[0].transform) {
      const transform = this.floors[0].transform;
      // Update translation components (indices 12 and 14 for x and z in the 4x4 matrix)
      const currentTransform = transform.toArray();
      currentTransform[12] += delta.x;
      currentTransform[14] += delta.y;
      transform.fromArray(currentTransform);
    }
  }

  getCenter(): THREE.Vector2 {
    if (this.displayPolygon.length === 0) return new THREE.Vector2(0, 0);

    let minX = Infinity,
      minY = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity;

    this.displayPolygon.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });

    return new THREE.Vector2((minX + maxX) / 2, (minY + maxY) / 2);
  }

  updateDisplayPolygon(): void {
    if (this.floors.length > 0) {
      this.displayPolygon = this.floors[0].get2DPolygon();
    } else {
      console.warn(
        `[Room.updateDisplayPolygon] Room "${this.name}" has no floors!`
      );
      this.displayPolygon = [];
    }
  }

  duplicate(
    offset: THREE.Vector3 = new THREE.Vector3(100, 100, 0),
    newName?: string
  ): Room {
    // Đảm bảo displayPolygon được cập nhật trước khi duplicate
    this.updateDisplayPolygon();

    // Tạo dữ liệu duplicate bằng helper function từ Duplicate_Front_Back.ts
    const duplicatedData: RawRoomData = duplicateRoomData(
      this,
      offset,
      newName
    );

    // Updated: 2025-11-21 - Tạo phòng mới từ dữ liệu đã duplicate
    const duplicatedRoom = new Room(duplicatedData, 0);
    // Sau đó set lại rotation để giữ thông tin rotation (nhưng không apply lại vì transform đã có rotation)
    duplicatedRoom.rotation = this.rotation;

    // Đảm bảo displayPolygon được cập nhật sau khi tạo room mới
    duplicatedRoom.updateDisplayPolygon();

    return duplicatedRoom;
  }

  rotate(
    angle: number,
    center?: THREE.Vector3,
    axis: 'x' | 'y' | 'z' = 'z'
  ): void {
    // Nếu không có center, sử dụng center của room
    const rotationCenter =
      center || new THREE.Vector3(this.getCenter().x, this.getCenter().y, 0);

    // Xoay tất cả elements
    this.getAllElements().forEach((element) => element.rotate(angle));

    // // Xoay floors
    this.floors.forEach(
      (floor) =>
        (floor.polygonCorners = this._rotatePolygonCorners(
          floor.polygonCorners,
          angle,
          rotationCenter
        ))
    );
    this.displayPolygon = this.floors[0]?.get2DPolygon() || [];
  }

  /**
   * Helper method để xoay polygon
   */
  private _rotatePolygonCorners(
    polygonCorners: [number, number, number][],
    angle: number,
    center: THREE.Vector3
  ): [number, number, number][] {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    return polygonCorners.map((point) => {
      // Dịch chuyển về gốc tọa độ
      const translatedX = point[0] - center.x;
      const translatedY = point[1] - center.y;
      const translatedZ = point[2] - center.z;

      // Xoay
      const rotatedX = translatedX * cos - translatedY * sin;
      const rotatedY = translatedX * sin + translatedY * cos;
      const rotatedZ = translatedZ;
      // Dịch chuyển trở lại
      return [rotatedX + center.x, rotatedY + center.y, rotatedZ + center.z];
    });
  }
}
