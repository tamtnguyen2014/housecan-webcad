// src/modules/FloorPlan/models/Room.ts
import { Wall, Door, Window, Opening, Furniture, Floor } from './RoomElements';
import { ArchitecturalElement } from './ArchitecturalElement';
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { RawRoomData, RoomStatus } from '../../types';
import { MathUtils } from '../../utils/MathUtils';
export class Room {
  id: string;
  name: string;
  key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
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

  constructor(data: RawRoomData, rotation: number) {
    this.id = uuidv4();
    // Check if data.name exists first, then fallback to sections
    this.name = data.name || data.sections?.[0]?.label || 'Unnamed Room';
    this.key = data.key; // Save room key for color mapping
    this.story = data.story || '';
    this.status = 'active';
    this.rotation = rotation;
    this.walls = data.walls
      ? data.walls.map((w: any) => {
          w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          return new Wall(w);
        })
      : [];
    this.doors = data.doors
      ? data.doors.map((d: any) => {
          d.transform = MathUtils.rotateMatrix(d.transform, rotation);
          return new Door(d);
        })
      : [];
    this.windows = data.windows
      ? data.windows.map((w: any) => {
          w.transform = MathUtils.rotateMatrix(w.transform, rotation);
          return new Window(w);
        })
      : [];
    this.openings = data.openings
      ? data.openings.map((o: any) => {
          o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          return new Opening(o);
        })
      : [];
    this.furniture = data.objects
      ? data.objects.map((o: any) => {
          o.transform = MathUtils.rotateMatrix(o.transform, rotation);
          return new Furniture(o);
        })
      : [];
    this.floors = data.floors
      ? data.floors.map((f: any) => {
          f.transform = MathUtils.rotateMatrix(f.transform, rotation);
          return new Floor(f);
        })
      : [];
    this.displayPolygon =
      this.floors.length > 0 ? this.floors[0].get2DPolygon() : [];

    // If walls from JSON don't match polygon edges, create walls from polygon instead
    if (
      this.displayPolygon.length > 0 &&
      this.walls.length !== this.displayPolygon.length
    ) {
      this.walls = Room.createWallsFromPolygon(this.displayPolygon, rotation);
    }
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
      const angle = Math.atan2(end.y - start.y, end.x - start.x);

      // Create wall transform
      const wallTransform = new THREE.Matrix4();
      wallTransform.setPosition(centerX, 0, centerY);
      wallTransform.makeRotationY(angle);

      const wallTransformArray = new Array(16);
      wallTransform.toArray(wallTransformArray);

      // Apply room rotation to wall transform
      const rotatedTransform = MathUtils.rotateMatrix(
        wallTransformArray,
        rotation
      );

      walls.push(
        new Wall({
          identifier: `wall_${Date.now()}_${i}`,
          category: { wall: {} },
          story: 'default',
          parentIdentifier: undefined,
          transform: rotatedTransform,
          dimensions: [length, 3000, 200], // [length, height, thickness] as array
          isVisible: true,
          isDeleted: false,
        })
      );
    }

    return walls;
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
   */
  updateDisplayPolygon(): void {
    if (this.floors.length > 0) {
      this.displayPolygon = this.floors[0].get2DPolygon();
    }
  }

  duplicate(
    offset: THREE.Vector3 = new THREE.Vector3(100, 100, 0),
    newName?: string
  ): Room {
    // Đảm bảo displayPolygon được cập nhật trước khi duplicate
    this.updateDisplayPolygon();

    // Tạo dữ liệu mới cho phòng được duplicate
    const duplicatedData: RawRoomData = {
      walls: this.walls.map((wall) => ({
        ...wall,
        id: uuidv4(), // Tạo ID mới cho mỗi element
        transform: wall.transform.toArray(),
      })),
      doors: this.doors.map((door) => ({
        ...door,
        id: uuidv4(),
        transform: door.transform.toArray(),
      })),
      windows: this.windows.map((window) => ({
        ...window,
        id: uuidv4(),
        transform: window.transform.toArray(),
      })),
      openings: this.openings.map((opening) => ({
        ...opening,
        id: uuidv4(),
        transform: opening.transform.toArray(),
      })),
      objects: this.furniture.map((furniture) => ({
        ...furniture,
        id: uuidv4(),
        transform: furniture.transform.toArray(),
      })),
      floors: this.floors.map((floor) => {
        // Sử dụng displayPolygon hiện tại để copy chính xác hình dạng đã được modify
        // (bao gồm cả Transformer và Corner Nodes modifications)
        const currentPolygon =
          this.displayPolygon.length > 0
            ? this.displayPolygon
            : floor.get2DPolygon();

        console.log('DEBUG: Using polygon for duplicate:', {
          displayPolygonLength: this.displayPolygon.length,
          floorPolygonLength: floor.get2DPolygon().length,
          currentPolygonLength: currentPolygon.length,
        });

        // Chuyển đổi từ Vector2[] sang polygonCorners format [x, y, z][]
        const newPolygonCorners: [number, number, number][] =
          currentPolygon.map((point) => [
            point.x + offset.x,
            point.y + offset.y,
            offset.z, // Z coordinate từ offset
          ]);

        // Update the transform matrix to include the offset
        const newTransform = floor.transform.toArray();
        newTransform[12] += offset.x; // X translation
        newTransform[14] += offset.y; // Z translation (Y in 2D space)

        return {
          ...floor,
          id: uuidv4(),
          polygonCorners: newPolygonCorners,
          transform: newTransform,
        };
      }),
      sections: [
        {
          label: newName || `${this.name}_copy`, // Sử dụng tên mới hoặc tên cũ + "_copy"
        },
      ],
      story: this.story,
    };

    // Tạo phòng mới từ dữ liệu đã duplicate
    const duplicatedRoom = new Room(duplicatedData, this.rotation);

    console.log(
      `Duplicated room "${this.name}" (ID: ${this.id}) to "${duplicatedRoom.name}" (ID: ${duplicatedRoom.id})`
    );
    console.log('Original displayPolygon points:', this.displayPolygon.length);
    console.log(
      'Duplicated displayPolygon points:',
      duplicatedRoom.displayPolygon.length
    );
    console.log(
      'Original polygon corners:',
      this.floors[0]?.polygonCorners?.length
    );
    console.log(
      'Duplicated polygon corners:',
      duplicatedRoom.floors[0]?.polygonCorners?.length
    );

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
