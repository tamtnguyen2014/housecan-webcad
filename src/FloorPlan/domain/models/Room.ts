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

  constructor(data: RawRoomData, rotation: number) {
    this.id = uuidv4(); // Generate unique UUID for this room instance
    // Save identifier from RawRoomData if available (used by RoomRenderer for context menu)
    this.identifier = (data as any).identifier || data.id || undefined;
    // Check if data.name exists first, then fallback to sections
    this.name = data.name || data.sections?.[0]?.label || 'Unnamed Room';
    this.key = data.key; // Save room key for color mapping
    this.menuId = data.menuId; // Save menu ID from room_menu.json (e.g., '10017')
    this.background_color = data.background_color; // Save background color from menu JSON
    this.wall_color = data.wall_color; // Save wall color from menu JSON
    this.story = data.story || '';
    this.status = 'active';
    this.rotation = rotation;
    this.walls = data.walls
      ? data.walls.map((w: any) => {
          // ===== DEBUG: Log transform từ JSON trước khi rotate =====
          const transformBeforeRotate = Array.isArray(w.transform)
            ? w.transform
            : w.transform?.toArray
              ? w.transform.toArray()
              : [];
          // if (transformBeforeRotate.length >= 16) {
          //   console.log('[Room] Transform từ JSON (trước rotate):', {
          //     wallId: w.identifier || 'unknown',
          //     roomName: this.name,
          //     centerX: transformBeforeRotate[12],
          //     centerZ: transformBeforeRotate[14],
          //     transformArray: transformBeforeRotate,
          //   });
          // }

          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          // Khi duplicate, rotation = 0 vì transform đã có rotation rồi
          if (rotation !== 0) {
            w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          }

          // ===== DEBUG: Log transform sau khi rotate =====
          // if (Array.isArray(w.transform) && w.transform.length >= 16) {
          //   console.log('[Room] Transform sau rotate:', {
          //     wallId: w.identifier || 'unknown',
          //     roomName: this.name,
          //     centerX: w.transform[12],
          //     centerZ: w.transform[14],
          //     transformArray: w.transform,
          //   });
          // }

          //console.log('rotation data: ', rotation);
          // console.log('transform walls after: ', w.transform);
          // =====  Set parentIdentifier để Wall biết nó thuộc phòng nào =====
          // Sử dụng room identifier từ data nếu có, hoặc dùng this.id sau khi được tạo
          if (!w.parentIdentifier) {
            // Nếu wall data không có parentIdentifier, sẽ được set sau khi room được tạo
            // Tạm thời giữ nguyên, sẽ được cập nhật trong getFlattenedActiveElementsForViewer
          }
          const wall = new Wall(w);
          // console.log('wall after construct: ', wall);
          // console.log('rotation data: ', rotation);

          // ===== DEBUG: Log transform sau khi tạo Wall =====
          // if (wall.transform) {
          //   const transformArray = wall.transform.toArray();
          //   console.log('[Room] Transform sau khi tạo Wall:', {
          //     wallId: wall.id,
          //     roomName: this.name,
          //     centerX: transformArray[12],
          //     centerZ: transformArray[14],
          //     transformType: wall.transform.constructor.name,
          //     transformArray: transformArray,
          //   });
          // }

          return wall;
        })
      : [];

    // ===== Sau khi tạo room ID, cập nhật parentIdentifier cho tất cả walls =====
    // Đảm bảo tất cả walls biết chúng thuộc phòng nào
    this.walls.forEach((wall) => {
      if (!wall.parentIdentifier) {
        wall.parentIdentifier = this.id;
      }
    });
    this.doors = data.doors
      ? data.doors.map((d: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          if (rotation !== 0) {
            d.transform = MathUtils.rotateMatrix(d.transform, rotation);
          }
          return new Door(d);
        })
      : [];
    this.windows = data.windows
      ? data.windows.map((w: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          if (rotation !== 0) {
            w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          }
          return new Window(w);
        })
      : [];
    this.openings = data.openings
      ? data.openings.map((o: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          if (rotation !== 0) {
            o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          }
          return new Opening(o);
        })
      : [];
    this.furniture = data.objects
      ? data.objects.map((o: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          if (rotation !== 0) {
            o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          }
          return new Furniture(o);
        })
      : [];
    this.floors = data.floors
      ? data.floors.map((f: any) => {
          // Updated: 2025-11-21 - Chỉ apply rotation nếu rotation != 0
          // Khi duplicate, rotation = 0 vì transform đã có rotation rồi
          if (rotation !== 0) {
            f.transform = MathUtils.rotateMatrix(f.transform, rotation);
          }
          return new Floor(f);
        })
      : [];
    this.displayPolygon =
      this.floors.length > 0 ? this.floors[0].get2DPolygon() : [];
    this.areaSquareMeters = 0;

    // If walls from JSON don't match polygon edges, create walls from polygon instead
    // if (
    //   this.displayPolygon.length > 0 &&
    //   this.walls.length !== this.displayPolygon.length
    // ) {
    //   this.walls = Room.createWallsFromPolygon(this.displayPolygon, rotation);
    // }
  }

  /**
   * Create walls from polygon points
   */
  static createWallsFromPolygon(
    polygon: THREE.Vector2[],
    rotation: number = 0
  ): Wall[] {
    const walls: Wall[] = [];

    for (let i = 0; i < polygon.length; i++) {
      const start = polygon[i];
      const end = polygon[(i + 1) % polygon.length];

      // Calculate wall center
      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;

      // Calculate wall length
      const length = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2);

      // Calculate rotation angle
      const angle = -Math.atan2(end.y - start.y, end.x - start.x);

      // ===== DEBUG: Log trước khi tạo transform =====
      console.log('[Room.createWallsFromPolygon] Trước khi tạo transform:', {
        wallIndex: i,
        start: { x: start.x, y: start.y },
        end: { x: end.x, y: end.y },
        centerX,
        centerY,
        length,
        angle: (angle * 180) / Math.PI,
        roomRotation: rotation,
      });

      // Create wall transform
      // NOTE: makeRotationY() tạo rotation matrix và thay thế toàn bộ matrix,
      // nên phải gọi makeRotationY() TRƯỚC setPosition()
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY(angle);
      wallTransform.setPosition(centerX, 0, -centerY);

      const wallTransformArray = new Array(16);
      wallTransform.toArray(wallTransformArray);

      // ===== DEBUG: Log transform trước khi rotate =====
      console.log('[Room.createWallsFromPolygon] Transform trước rotate:', {
        wallIndex: i,
        centerX: wallTransformArray[12],
        centerZ: wallTransformArray[14],
        transformArray: wallTransformArray,
      });

      // Apply room rotation to wall transform
      const rotatedTransform = MathUtils.rotateMatrix(
        wallTransformArray,
        rotation
      );

      // ===== DEBUG: Log transform sau khi rotate =====
      console.log('[Room.createWallsFromPolygon] Transform sau rotate:', {
        wallIndex: i,
        centerX: rotatedTransform[12],
        centerZ: rotatedTransform[14],
        transformArray: rotatedTransform,
      });

      const wall = new Wall({
        id: '7',
        identifier: `wall_${Date.now()}_${i}`,
        category: { wall: {} },
        story: 'default',
        parentIdentifier: undefined,
        transform: rotatedTransform,
        dimensions: [length, 3000, 200], // [length, height, thickness] as array
        isVisible: true,
        isDeleted: false,
      });

      // ===== DEBUG: Log transform sau khi tạo Wall =====
      if (wall.transform) {
        const transformArrayAfterWall = wall.transform.toArray();
        console.log(
          '[Room.createWallsFromPolygon] Transform sau khi tạo Wall:',
          {
            wallIndex: i,
            wallId: wall.id,
            centerX: transformArrayAfterWall[12],
            centerZ: transformArrayAfterWall[14],
            transformType: wall.transform.constructor.name,
            transformArray: transformArrayAfterWall,
          }
        );
      }

      walls.push(wall);
    }

    return walls;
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

  /**
   * Cập nhật displayPolygon từ polygonCorners hiện tại
   * Được gọi sau khi phòng được resize hoặc modify
   * displayPolygon phải là local coordinates (từ polygonCorners), không phải world coordinates
   * Khi render, displayPolygon sẽ được transform bởi room.transform trong RoomRenderer._applyTransform
   */
  updateDisplayPolygon(): void {
    if (this.floors.length > 0) {
      // get2DPolygon() trả về local coordinates từ polygonCorners
      // Đây là local coordinates, sẽ được transform bởi room.transform khi render
      const polygonCorners = this.floors[0].polygonCorners || [];
      this.displayPolygon = this.floors[0].get2DPolygon();

      // Debug log để kiểm tra
      if (this.displayPolygon.length > 0) {
        // console.log(
        //   `[Room.updateDisplayPolygon] Updated displayPolygon for room "${this.name}":`,
        //   {
        //     polygonPoints: this.displayPolygon.length,
        //     polygonCornersCount: polygonCorners.length,
        //     firstPolygonCorner: polygonCorners[0]
        //       ? [polygonCorners[0][0], polygonCorners[0][1]]
        //       : null,
        //     firstDisplayPolygonPoint: {
        //       x: this.displayPolygon[0].x,
        //       y: this.displayPolygon[0].y,
        //     },
        //     floorTransform: this.floors[0]?.transform?.toArray()
        //       ? {
        //           x: this.floors[0].transform.toArray()[12],
        //           z: this.floors[0].transform.toArray()[14],
        //         }
        //       : null,
        //   }
        // );
      } else {
        console.warn(
          `[Room.updateDisplayPolygon] Room "${this.name}" has empty displayPolygon!`,
          {
            polygonCornersCount: polygonCorners.length,
            hasFloor: this.floors.length > 0,
          }
        );
      }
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

    // Log debug info
    console.log('DEBUG: Using polygon for duplicate:', {
      displayPolygonLength: this.displayPolygon.length,
      floorPolygonLength: this.floors[0]?.get2DPolygon()?.length || 0,
    });

    // Updated: 2025-11-21 - Tạo phòng mới từ dữ liệu đã duplicate
    // LƯU Ý: Truyền rotation = 0 vì transform trong duplicatedData đã có rotation từ phòng gốc
    // Nếu truyền this.rotation, constructor sẽ apply rotation thêm một lần nữa, làm sai transform
    const duplicatedRoom = new Room(duplicatedData, 0);
    // Sau đó set lại rotation để giữ thông tin rotation (nhưng không apply lại vì transform đã có rotation)
    duplicatedRoom.rotation = this.rotation;

    // Đảm bảo displayPolygon được cập nhật sau khi tạo room mới
    // displayPolygon sẽ được tính từ floor.get2DPolygon() (local coordinates)
    duplicatedRoom.updateDisplayPolygon();

    // Log để debug
    console.log('[Room.duplicate] After creating duplicated room:', {
      originalRoomName: this.name,
      duplicatedRoomName: duplicatedRoom.name,
      originalMenuId: this.menuId, // Log menuId from original room
      duplicatedMenuId: duplicatedRoom.menuId, // Log menuId from duplicated room
      originalKey: this.key, // Log key from original room
      duplicatedKey: duplicatedRoom.key, // Log key from duplicated room
      originalBackgroundColor: this.background_color, // Log background_color from original room
      duplicatedBackgroundColor: duplicatedRoom.background_color, // Log background_color from duplicated room
      originalWallColor: this.wall_color, // Log wall_color from original room
      duplicatedWallColor: duplicatedRoom.wall_color, // Log wall_color from duplicated room
      originalPolygonCorners: this.floors[0]?.polygonCorners?.length || 0,
      duplicatedPolygonCorners:
        duplicatedRoom.floors[0]?.polygonCorners?.length || 0,
      originalDisplayPolygon: this.displayPolygon.length,
      duplicatedDisplayPolygon: duplicatedRoom.displayPolygon.length,
      originalTransform: this.floors[0]?.transform?.toArray()
        ? {
            x: this.floors[0].transform.toArray()[12],
            z: this.floors[0].transform.toArray()[14],
          }
        : null,
      duplicatedTransform: duplicatedRoom.floors[0]?.transform?.toArray()
        ? {
            x: duplicatedRoom.floors[0].transform.toArray()[12],
            z: duplicatedRoom.floors[0].transform.toArray()[14],
          }
        : null,
    });

    // console.log(
    //   `Duplicated room "${this.name}" (ID: ${this.id}) to "${duplicatedRoom.name}" (ID: ${duplicatedRoom.id})`
    // );
    // console.log('Original displayPolygon points:', this.displayPolygon.length);
    // console.log(
    //   'Duplicated displayPolygon points:',
    //   duplicatedRoom.displayPolygon.length
    // );
    // console.log(
    //   'Original polygon corners:',
    //   this.floors[0]?.polygonCorners?.length
    // );
    // console.log(
    //   'Duplicated polygon corners:',
    //   duplicatedRoom.floors[0]?.polygonCorners?.length
    // );
    // console.log(
    //   'Original floor transform[12]:',
    //   this.floors[0]?.transform?.toArray()[12]
    // );
    // console.log(
    //   'Duplicated floor transform[12]:',
    //   duplicatedRoom.floors[0]?.transform?.toArray()[12]
    // );
    // console.log(
    //   'Original floor transform[14]:',
    //   this.floors[0]?.transform?.toArray()[14]
    // );
    // console.log(
    //   'Duplicated floor transform[14]:',
    //   duplicatedRoom.floors[0]?.transform?.toArray()[14]
    // );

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
