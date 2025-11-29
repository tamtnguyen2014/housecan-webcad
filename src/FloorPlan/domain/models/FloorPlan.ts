// src/modules/FloorPlan/models/FloorPlan.ts
import { Room } from './Room';
import * as THREE from 'three';
import { RoomRenderer } from '../../presentation/renderers/RoomRenderer';
import {
  ArchitecturalElement,
  StairElement,
  ElementData,
} from './ArchitecturalElement';
import { RawRoomData } from '../../types';
import {
  JsonData,
  FlattenedData,
  Delta,
  NewFormatItem,
  MetaData,
} from '../../types/Data';
import { Wall } from './RoomElements';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { Category } from '../../../Services/DataTypes/Category';
import { RoomItem } from '../../../Services';
// Add by Long
import { ShapeData } from '../../types/ShapeData';
// End add
// Flow mới: Entities collection
import { EntityCollection } from '../../../Optiframe/Entity/EntityCollection';
import { IEntity } from '../../../Optiframe/Interfaces/IEntity';
import { RoomEntity } from '../../../Optiframe/Entity/RoomEntity';
import { WallEntity } from '../../../Optiframe/Entity/WallEntity';
import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';

export class FloorPlan {
  rooms: Room[]; // Flow cũ (giữ để backward compatibility)
  // Flow mới: Collection chung cho TẤT CẢ entities
  entities: EntityCollection<IEntity>;
  openings: ArchitecturalElement[]; // Standalone openings (doors, windows)
  stairs: StairElement[]; // Stairs
  bims: any[]; // BIM (dầm)
  pillars: any[]; // Pillars (cột)
  walls: any[]; // Standalone walls
  // Add by Long
  shapes: ShapeData[]; // Shapes (rectangles, circles, etc.)
  // End add
  version: string | null;
  eventBus: EventBus;
  constructor() {
    this.rooms = [];
    this.entities = new EntityCollection<IEntity>(); // Initialize entities collection
    this.openings = [];
    this.stairs = [];
    this.bims = [];
    this.pillars = [];
    this.walls = [];
    // Add by Long
    this.shapes = [];
    // End add
    this.version = null;
    this.eventBus = EventBus.getInstance();
  }

  static fromJson(jsonData: JsonData | NewFormatItem[]): FloorPlan {
    const plan = new FloorPlan();

    // Handle new array format
    if (Array.isArray(jsonData)) {
      console.log('[FROM JSON] Processing new array format data');
      return FloorPlan.fromNewFormat(jsonData);
    }

    // Handle old format (legacy support)
    plan.version = jsonData.version || null;
    console.log('[FROM JSON] jsonData:', jsonData.rooms);

    // ===== DEBUG: Log JSON data cho walls =====
    // if (jsonData.rooms && jsonData.rooms.length > 0) {
    //   jsonData.rooms.forEach((roomData, roomIdx) => {
    //     if (roomData.walls && roomData.walls.length > 0) {
    //       console.log(
    //         `[FROM JSON] Room ${roomIdx} (${roomData.name || 'unknown'}) có ${roomData.walls.length} walls từ JSON:`
    //       );
    //       roomData.walls.forEach((wall: any, wallIdx: number) => {
    //         const transformArray = Array.isArray(wall.transform)
    //           ? wall.transform
    //           : wall.transform?.toArray
    //             ? wall.transform.toArray()
    //             : [];
    //         if (transformArray.length >= 16) {
    //           console.log(
    //             `[FROM JSON] Wall ${wallIdx} (${wall.identifier || 'unknown'}):`,
    //             {
    //               wallId: wall.identifier || 'unknown',
    //               centerX: transformArray[12],
    //               centerZ: transformArray[14],
    //               transformArray: transformArray,
    //             }
    //           );
    //         }
    //       });
    //     }
    //   });
    // }
    const floor =
      jsonData.rooms && jsonData.rooms[0].floors && jsonData.rooms[0].floors[0]
        ? jsonData.rooms[0].floors[0]
        : null;
    const rotation =
      floor && floor.transform
        ? MathUtils.getRotationFromMatrix(floor.transform)
        : 0;
    // const transformMatrix = floor.transform;
    plan.rooms = jsonData.rooms
      ? jsonData.rooms.map((roomData, idx) => {
          // Tính rotation từ transform của floor của chính room này
          // const floor =
          //   roomData.floors && roomData.floors[0] ? roomData.floors[0] : null;
          // const rotation =
          //   floor && floor.transform
          //     ? MathUtils.getRotationFromMatrix(floor.transform)
          //     : 0;
          // console.log(
          //   `[FROM JSON] Room ${idx} rotation:`,
          //   rotation,
          //   'from floor:',
          //   floor,
          //   'room transform in fromJson: ',
          //   roomData.floors[0].transform
          // );
          // roomData.floors[0].transform = MathUtils.rotateMatrix(roomData.floors[0].transform, rotation);
          // roomData.floors[0].transform = transformMatrix
          return new Room(roomData, rotation);
        })
      : [];
    return plan;
  }

  static fromNewFormat(items: NewFormatItem[]): FloorPlan {
    const plan = new FloorPlan();
    // console.log(
    //   '[FROM JSON] Processing new format data:',
    //   items.length,
    //   'items'
    // );

    // Group items by type and room
    const roomItems: { [roomId: string]: NewFormatItem[] } = {};
    const standaloneItems: NewFormatItem[] = [];

    items.forEach((item) => {
      if (item.annotation && item.annotation.item_type === 'room') {
        // This is a room item - it may have associated elements
        const roomId = item.id.toString();
        if (!roomItems[roomId]) {
          roomItems[roomId] = [];
        }
        roomItems[roomId].push(item);
      } else if (item.project_room_id) {
        // This item belongs to a room
        const roomId = item.project_room_id.toString();
        if (!roomItems[roomId]) {
          roomItems[roomId] = [];
        }
        roomItems[roomId].push(item);
      } else {
        // Standalone item
        standaloneItems.push(item);
      }
    });

    // Process rooms
    plan.rooms = Object.entries(roomItems)
      .map(([roomId, roomItemsList]) => {
        const roomItem = roomItemsList.find(
          (item) => item.annotation?.item_type === 'room'
        );
        if (!roomItem) {
          console.warn(`No room item found for room ${roomId}`);
          return null;
        }

        // Convert new format to old RawRoomData format
        const rawRoomData = FloorPlan.convertNewFormatToRoomData(
          roomItem,
          roomItemsList
        );

        // Calculate rotation from floor transform if available
        const floor =
          rawRoomData.floors && rawRoomData.floors[0]
            ? rawRoomData.floors[0]
            : null;
        const rotation =
          floor && floor.transform
            ? MathUtils.getRotationFromMatrix(floor.transform)
            : 0;

        return new Room(rawRoomData, rotation);
      })
      .filter((room) => room !== null) as Room[];

    // Process standalone elements
    plan.openings = standaloneItems
      .filter(
        (item) =>
          item.annotation?.item_type === 'opening' ||
          item.annotation?.item_type === 'door' ||
          item.annotation?.item_type === 'window'
      )
      .map(
        (item) => new ArchitecturalElement(FloorPlan.convertToElementData(item))
      );

    plan.stairs = standaloneItems
      .filter((item) => item.annotation?.item_type === 'stair')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    plan.walls = standaloneItems
      .filter((item) => item.annotation?.item_type === 'wall')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    plan.bims = standaloneItems
      .filter((item) => item.annotation?.item_type === 'bim')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    plan.pillars = standaloneItems
      .filter((item) => item.annotation?.item_type === 'pillar')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    return plan;
  }

  private static convertNewFormatToRoomData(
    roomItem: NewFormatItem,
    allItems: NewFormatItem[]
  ): RawRoomData {
    const annotation = roomItem.annotation;

    // Extract walls, doors, windows, etc. from the room's associated items
    const walls = allItems
      .filter((item) => item.annotation?.item_type === 'wall')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    const doors = allItems
      .filter((item) => item.annotation?.item_type === 'door')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    const windows = allItems
      .filter((item) => item.annotation?.item_type === 'window')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    const openings = allItems
      .filter((item) => item.annotation?.item_type === 'opening')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    const objects = allItems
      .filter(
        (item) =>
          item.annotation?.item_type === 'object' ||
          item.annotation?.item_type === 'furniture'
      )
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    const floors = allItems
      .filter((item) => item.annotation?.item_type === 'floor')
      .map((item) => FloorPlan.convertAnnotationToOldFormat(item));

    // Get room name from sections if available
    const sections = (annotation.sections as any[]) || [];
    const roomName = sections[0]?.label || `Room ${roomItem.id}`;

    // Get key, menuId, background_color, and wall_color from annotation if available
    // These should be saved when creating the room
    const roomKey = (annotation.key as string) || undefined;
    const menuId = (annotation.menuId as string) || undefined; // Get menuId from annotation (ID from room_menu.json)
    const backgroundColor =
      (annotation.background_color as string) || undefined;
    const wallColor = (annotation.wall_color as string) || undefined;

    return {
      id: roomItem.id.toString(),
      name: roomName,
      key: roomKey, // Get key from annotation
      menuId: menuId, // Get menuId from annotation (ID from room_menu.json, e.g., '10017')
      background_color: backgroundColor, // Get background_color from annotation
      wall_color: wallColor, // Get wall_color from annotation
      status: 'active',
      story: annotation.story?.toString() || '0',
      walls,
      doors,
      windows,
      openings,
      objects,
      floors,
      sections: sections.length > 0 ? sections : [{ label: roomName }],
      meta: FloorPlan.extractMetaData(roomItem),
      spec_master_id: roomItem.spec_master_id,
    };
  }

  private static convertAnnotationToOldFormat(item: NewFormatItem): any {
    const annotation = item.annotation;
    return {
      ...annotation,
      identifier: annotation.identifier || item.id.toString(),
      meta: FloorPlan.extractMetaData(item),
      spec_master_id: item.spec_master_id,
    };
  }

  private static extractMetaData(item: NewFormatItem): MetaData {
    return {
      id: item.id,
      created_at: item.created_at,
      updated_at: item.updated_at,
      created_by: item.created_by,
      updated_by: item.updated_by,
      deleted_at: item.deleted_at,
      client_id: item.client_id,
      project_room_id: item.project_room_id,
      project_drawing2ds_id: item.project_drawing2ds_id,
      type: item.type,
      category_spec_master_id: item.category_spec_master_id,
      element_master_id: item.element_master_id,
      specs_id: item.specs_id,
      room_specs_id: item.room_specs_id,
      object_type: item.object_type,
      project: item.project,
      location: item.location,
    };
  }

  private static convertToElementData(item: NewFormatItem): ElementData {
    const annotation = item.annotation;
    return {
      id: Category[annotation.item_type as keyof typeof Category],
      identifier: (annotation.identifier as string) || item.id.toString(),
      category: (annotation.category as Record<string, unknown>) || {
        [annotation.item_type]: {},
      },
      story: (annotation.story as string) || '0',
      parentIdentifier: (annotation.parentIdentifier as string) || undefined,
      transform: (annotation.transform as number[]) || [
        1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
      ],
      dimensions: (annotation.dimensions as number[]) || [0, 0, 0],
    };
  }

  getRoomById(roomId: string): Room | undefined {
    // Tìm bằng id hoặc identifier
    return this.rooms.find(
      (r) =>
        r.id === roomId ||
        r.identifier === roomId ||
        (r as any).identifier === roomId ||
        (r as any).id === roomId
    );
  }

  /**
   * Find the active room that contains the given world position (stage coordinates)
   * @param pointX - X coordinate in stage/world space
   * @param pointY - Y coordinate in stage/world space
   * @returns Room instance containing the point or null if outside any room
   */
  findRoomContainingPoint(pointX: number, pointY: number): Room | null {
    for (const room of this.rooms) {
      if (room.status !== 'active' || !room.floors[0]) continue;

      const roomPolygon = room.displayPolygon;
      const roomTransform = room.floors[0].transform.toArray();
      const transformData = MathUtils.extractTransformData(roomTransform);
      // console.log('[FIND ROOM] checking room:', {
      //   roomId: room.id,
      //   roomName: room.name,
      //   point: { x: pointX, y: pointY },
      //   transformData,
      // });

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

      if (
        MathUtils.isPointInPolygonPoints(pointX, pointY, transformedPolygon)
      ) {
        return room;
      }
    }

    return null;
  }

  mergeRooms(
    roomAId: string,
    roomBId: string,
    newRoomName: string = 'Merged Room'
  ): Room | null {
    const roomA = this.getRoomById(roomAId);
    const roomB = this.getRoomById(roomBId);

    if (
      !roomA ||
      !roomB ||
      roomA.status === 'cancelled' ||
      roomB.status === 'cancelled'
    ) {
      console.error(
        'Cannot merge: One or both rooms not found or already cancelled.'
      );
      return null;
    }

    roomA.status = 'cancelled';
    roomB.status = 'cancelled';

    const combinedElementsData: RawRoomData = {
      walls: [...roomA.walls, ...roomB.walls].map((e) => ({
        ...e,
        transform: e.transform.toArray(),
      })),
      doors: [...roomA.doors, ...roomB.doors].map((e) => ({
        ...e,
        transform: e.transform.toArray(),
      })),
      windows: [...roomA.windows, ...roomB.windows].map((e) => ({
        ...e,
        transform: e.transform.toArray(),
      })),
      openings: [...roomA.openings, ...roomB.openings].map((e) => ({
        ...e,
        transform: e.transform.toArray(),
      })),
      objects: [...roomA.furniture, ...roomB.furniture].map((e) => ({
        ...e,
        transform: e.transform.toArray(),
      })),
      floors: [
        {
          polygonCorners: [
            ...roomA.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0]),
            ...roomB.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0]),
          ],
        },
      ],
      sections: [{ label: newRoomName }], // Set the new room name
      story: roomA.story, // Assume same story
    };

    const newRoom = new Room(combinedElementsData, roomA.rotation);
    newRoom.status = 'active'; // The merged room is active
    this.rooms.push(newRoom);

    console.log(
      `Merged room "${roomA.name}" and "${roomB.name}" into "${newRoom.name}" (ID: ${newRoom.id})`
    );
    console.log(
      `Old rooms "${roomA.name}" (ID: ${roomA.id}) and "${roomB.name}" (ID: ${roomB.id}) marked as cancelled.`
    );

    return newRoom;
  }
  rotateRoom(
    roomId: string,
    rotation: {
      angle: number;
      center?: { x: number; y: number; z?: number };
      axis?: 'x' | 'y' | 'z';
    }
  ): void {
    const room = this.getRoomById(roomId);
    if (!room) {
      console.error(`Room with ID ${roomId} not found.`);
      return;
    }

    const angle = rotation.angle;
    const center = rotation.center
      ? new THREE.Vector3(
          rotation.center.x,
          rotation.center.y,
          rotation.center.z || 0
        )
      : undefined;
    const axis = rotation.axis || 'z';

    room.rotate(angle, center, axis);
    console.log(
      `Room "${room.name}" (ID: ${roomId}) rotated by ${((angle * 180) / Math.PI).toFixed(2)}° around ${axis}-axis`
    );
  }

  moveRoom(roomId: string, delta: Delta): void {
    const room = this.getRoomById(roomId);
    if (!room) {
      console.error(`Room with ID ${roomId} not found.`);
      return;
    }

    const deltaVector = new THREE.Vector3(delta.x, delta.y, delta.z || 0);
    room.move(deltaVector);
    console.log(
      `Room "${room.name}" (ID: ${roomId}) moved by (${delta.x}, ${delta.y})`
    );
  }

  public deleteRoom(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex((r) => r.id === roomId);
    if (roomIndex > -1) {
      const deletedRoom = this.rooms[roomIndex];
      this.rooms.splice(roomIndex, 1);

      // Emit event for UI to react
      this.eventBus.emit('room-deleted', {
        roomId,
        roomName: deletedRoom.name,
        roomsRemaining: this.rooms.length,
        timestamp: Date.now(),
      });

      console.log(`Room ${roomId} deleted from FloorPlan model.`);
      return true;
    }
    console.warn(`Room ${roomId} not found for deletion.`);
    return false;
  }
  public deleteOpening(openingId: string): boolean {
    // First, check standalone openings
    const openingIndex = this.openings.findIndex(
      (r) => r.id === openingId || (r as any).identifier === openingId
    );
    if (openingIndex > -1) {
      this.openings.splice(openingIndex, 1);
      console.log(
        `Standalone opening ${openingId} deleted from FloorPlan model.`
      );
      return true;
    }

    // If not found in standalone openings, search in rooms
    for (const room of this.rooms) {
      // Check in room doors
      const doorIndex = room.doors.findIndex(
        (d) => d.id === openingId || (d as any).identifier === openingId
      );
      if (doorIndex > -1) {
        room.doors.splice(doorIndex, 1);
        console.log(
          `Opening ${openingId} (door) deleted from room "${room.name}" (ID: ${room.id}).`
        );
        return true;
      }

      // Check in room windows
      const windowIndex = room.windows.findIndex(
        (w) => w.id === openingId || (w as any).identifier === openingId
      );
      if (windowIndex > -1) {
        room.windows.splice(windowIndex, 1);
        console.log(
          `Opening ${openingId} (window) deleted from room "${room.name}" (ID: ${room.id}).`
        );
        return true;
      }

      // Check in room openings
      const openingInRoomIndex = room.openings.findIndex(
        (o) => o.id === openingId || (o as any).identifier === openingId
      );
      if (openingInRoomIndex > -1) {
        room.openings.splice(openingInRoomIndex, 1);
        console.log(
          `Opening ${openingId} deleted from room "${room.name}" (ID: ${room.id}).`
        );
        return true;
      }
    }

    console.warn(
      `Opening ${openingId} not found for deletion (searched in standalone openings and all rooms).`
    );
    return false;
  }
  public removeWall(roomId: string, wallId: string): boolean {
    const room = this.getRoomById(roomId);
    if (!room) {
      console.warn(`Room ${roomId} not found for wall removal.`);
      return false;
    }

    const wall = room.walls.find((w) => w.id === wallId);
    if (!wall) {
      console.warn(`Wall ${wallId} not found in room ${roomId}.`);
      return false;
    }

    // Instead of removing the wall, mark it as deleted/invisible
    wall.isVisible = false;
    wall.isDeleted = true;

    // Keep the polygon points intact - DON'T modify displayPolygon
    console.log(
      `Wall ${wallId} marked as deleted in room ${roomId}. Polygon points preserved.`
    );

    return true;
  }

  public addWall(roomId: string, wallId: string): boolean {
    const room = this.getRoomById(roomId);
    if (!room) {
      console.warn(`Room ${roomId} not found for wall addition.`);
      return false;
    }

    const wall = room.walls.find((w) => w.id === wallId);
    if (!wall) {
      console.warn(`Wall ${wallId} not found in room ${roomId}.`);
      return false;
    }

    // Check if the wall was previously deleted
    if (!wall.isDeleted) {
      console.warn(
        `Wall ${wallId} in room ${roomId} is not deleted. Cannot add it back.`
      );
      return false;
    }

    // Restore the wall by marking it as visible and not deleted
    wall.isVisible = true;
    wall.isDeleted = false;

    console.log(`Wall ${wallId} restored in room ${roomId}.`);

    return true;
  }

  /**
   * Add a standalone opening (door, window) to the floor plan
   */
  addOpening(opening: ArchitecturalElement | any): void {
    // Ensure the opening is converted to ArchitecturalElement if it's raw data
    if (opening instanceof ArchitecturalElement) {
      // Already an ArchitecturalElement, just add it
      this.openings.push(opening);
    } else {
      // Raw data - convert to ArchitecturalElement first
      // Prepare the data in ElementData format
      const elementData = {
        identifier: opening.identifier,
        id: opening.id,
        category:
          typeof opening.category === 'string'
            ? { [opening.category]: {} }
            : opening.category || { opening: {} }, // Default to { opening: {} } if category is missing
        story: opening.story || '0',
        parentIdentifier: opening.parentIdentifier || null,
        transform: Array.isArray(opening.transform)
          ? opening.transform
          : (opening.transform?.toArray?.() ??
            new THREE.Matrix4().identity().toArray()),
        dimensions: opening.dimensions || [
          opening.width || 0,
          opening.thickness || 0,
          opening.height || 0,
        ],
        x: opening.x,
        y: opening.y,
        imagePath: opening.imagePath,
      };

      // Create an ArchitecturalElement (which will convert transform to THREE.Matrix4)
      const architecturalElement = new ArchitecturalElement(elementData);

      // Preserve x, y properties if they exist (for user-drawn doors)
      if (opening.x !== undefined) {
        (architecturalElement as any).x = opening.x;
      }
      if (opening.y !== undefined) {
        (architecturalElement as any).y = opening.y;
      }

      // Copy any additional properties
      if (opening.doorType) {
        (architecturalElement as any).doorType = opening.doorType;
      }
      if (opening.name) {
        (architecturalElement as any).name = opening.name;
      }
      // Thêm trường rotate để lưu góc quay ban đầu, mặc định = 0
      (architecturalElement as any).rotate = opening.rotate ?? 0;
      if (opening._rawDimensions) {
        (architecturalElement as any)._rawDimensions = opening._rawDimensions;
      }
      if (opening.imagePath) {
        (architecturalElement as any).imagePath = opening.imagePath;
      }

      this.openings.push(architecturalElement);

      console.log(
        '[FLOORPLAN] Converted raw opening to ArchitecturalElement:',
        {
          id: architecturalElement.id,
          hasX: opening.x !== undefined,
          hasY: opening.y !== undefined,
          transformType: architecturalElement.transform.constructor.name,
        }
      );
    }
  }

  /**
   * Add a stair to the floor plan
   */
  addStair(stair: any): void {
    // Comment by Long
    // this.stairs.push(stair);
    // End comment by Long
    // Add 09/11/2025
    if (stair instanceof StairElement) {
      this.stairs.push(stair);
      return;
    }

    const elementData: ElementData = {
      identifier: stair.identifier,
      id: stair.id,
      name: stair.name || stair.identifier || 'stair',
      category:
        typeof stair.category === 'string'
          ? { [stair.category]: {} }
          : stair.category || { stair: {} },
      story: stair.story || '0',
      parentIdentifier: stair.parentIdentifier || null,
      transform: Array.isArray(stair.transform)
        ? stair.transform
        : (stair.transform?.toArray?.() ??
          new THREE.Matrix4().identity().toArray()),
      dimensions: stair.dimensions || [
        stair.width || 0,
        stair.depth || stair.height || 0,
        stair.height || 0,
      ],
      x: stair.x,
      y: stair.y,
      imagePath: stair.imagePath,
      stairType: stair.stairType || stair.key,
    };
    const stairElement = new StairElement(elementData);
    // giữ lại các thuộc tính bổ sung (width/height, transform, rotate,…)
    Object.assign(stairElement, {
      width: stair.width,
      height: stair.height,
      depth: stair.depth,
      transform: stairElement.transform ?? elementData.transform,
      roomId: stair.roomId ?? null,
      rotate: stair.rotate ?? 0, // Góc quay ban đầu, mặc định = 0
    });
    this.stairs.push(stairElement);
    // End Add 09/11/2025
  }

  /**
   * Delete a stair by its identifier
   */
  public deleteStair(stairId: string): boolean {
    const stairIndex = this.stairs.findIndex(
      (s: any) => s.identifier === stairId || s.id === stairId
    );

    if (stairIndex > -1) {
      const deletedStair = this.stairs[stairIndex];
      this.stairs.splice(stairIndex, 1);
      console.log(`Stair ${stairId} deleted from FloorPlan model.`);

      // Emit event
      this.eventBus.emit('stair-deleted', {
        stairId,
        stairName: deletedStair.name,
      });

      return true;
    }

    console.warn(`Stair ${stairId} not found in FloorPlan.`);
    return false;
  }

  /**
   * Add a BIM to the floor plan
   */
  addBim(bim: any): void {
    this.bims.push(bim);
  }

  /**
   * Add a pillar to the floor plan
   */
  /**
   * Add a pillar to the floor plan
   */
  addPillar(pillar: any): void {
    // If already an ArchitecturalElement, just add it
    if (pillar instanceof ArchitecturalElement) {
      this.pillars.push(pillar);
      return;
    }

    // Raw data - convert to ArchitecturalElement first
    const elementData: ElementData = {
      identifier: pillar.identifier,
      id: pillar.id,
      name: pillar.name || pillar.identifier || 'pillar',
      category:
        typeof pillar.category === 'string'
          ? { [pillar.category]: {} }
          : pillar.category || { structure: {} },
      story: pillar.story || '0',
      parentIdentifier: pillar.parentIdentifier || null,
      transform: Array.isArray(pillar.transform)
        ? pillar.transform
        : (pillar.transform?.toArray?.() ??
          new THREE.Matrix4().identity().toArray()),
      dimensions: pillar.dimensions || [
        pillar.width || pillar.size || 100,
        pillar.height || 3000,
        pillar.width || pillar.size || 100,
      ],
      x: pillar.x,
      y: pillar.y,
      imagePath: pillar.imagePath,
    };
    const pillarElement = new ArchitecturalElement(elementData);
    // Preserve additional properties (width/height/size, transform, rotate, etc.)
    Object.assign(pillarElement, {
      width: pillar.width || pillar.size || 100,
      height: pillar.height || pillar.size || 100,
      size: pillar.size || pillar.width || pillar.height || 100,
      transform: pillarElement.transform ?? elementData.transform,
      imagePath: pillar.imagePath,
      rotate: pillar.rotate ?? 0, // Góc quay ban đầu, mặc định = 0
    });
    this.pillars.push(pillarElement);
  }

  /**
   * Add a standalone wall to the floor plan
   */
  addStandaloneWall(wall: any): void {
    // If already an ArchitecturalElement, just add it
    if (wall instanceof ArchitecturalElement) {
      this.walls.push(wall);
      return;
    }

    // Raw data - convert to ArchitecturalElement first
    const elementData: ElementData = {
      identifier: wall.identifier,
      id: wall.id,
      name: wall.name || wall.identifier || 'wall',
      category:
        typeof wall.category === 'string'
          ? { [wall.category]: {} }
          : wall.category || { structure: {} },
      story: wall.story || '0',
      parentIdentifier: wall.parentIdentifier || null,
      transform: Array.isArray(wall.transform)
        ? wall.transform
        : (wall.transform?.toArray?.() ??
          new THREE.Matrix4().identity().toArray()),
      dimensions: wall.dimensions || [
        wall.width || 0,
        wall.thickness || 10,
        wall.height || 3000,
      ],
      x: wall.x,
      y: wall.y,
      imagePath: wall.imagePath,
    };
    const wallElement = new ArchitecturalElement(elementData);
    // Preserve additional properties (width/height, transform, rotate, etc.)
    Object.assign(wallElement, {
      width: wall.width,
      height: wall.height,
      thickness: wall.thickness || 10,
      transform: wallElement.transform ?? elementData.transform,
      imagePath: wall.imagePath,
      rotate: wall.rotate ?? 0, // Góc quay ban đầu, mặc định = 0
    });
    this.walls.push(wallElement);
  }

  /**
   * Remove a standalone opening from the floor plan
   */
  getFlattenedActiveElementsForViewer(): FlattenedData {
    const flattenedData: FlattenedData = {
      walls: [],
      doors: [],
      windows: [],
      openings: [],
      objects: [], // Furniture from rooms
      furniture: [], // Furniture from floor plan (stairs, etc.)
      rooms: [], // To pass room polygons to the new RoomRenderer
    };
    console.log('[FLOORPLAN] Flattened data:', flattenedData);
    this.rooms.forEach((room) => {
      if (room.status === 'active' || room.status === 'cancelled') {
        // Include cancelled for drawing them red

        // Thêm roomId, roomName, parentIdentifier vào mỗi wall để:
        // 1. WallRenderer có thể nhóm walls theo phòng
        // 2. In ra console theo từng phòng với format: "room [tên phòng] centerWall: ..."
        // console.log(`FloorPlan: Room "${room.name}" (${room.id}) có ${room.walls.length} walls`);
        room.walls.forEach((w: ArchitecturalElement) => {
          // ===== DEBUG: Log transform trước khi flatten =====
          const transformArrayBeforeFlatten = w.transform.toArray();
          // console.log('[FloorPlan] Transform trước khi flatten:', {
          //   wallId: w.id,
          //   roomName: room.name,
          //   centerX: transformArrayBeforeFlatten[12],
          //   centerZ: transformArrayBeforeFlatten[14],
          //   transformType: w.transform.constructor.name,
          //   transformArray: transformArrayBeforeFlatten,
          // });

          const transformArray = w.transform.toArray();

          // ===== DEBUG: Log transform sau khi flatten =====
          // console.log('[FloorPlan] Transform sau khi flatten:', {
          //   wallId: w.id,
          //   roomName: room.name,
          //   centerX: transformArray[12],
          //   centerZ: transformArray[14],
          //   transformArrayLength: transformArray.length,
          //   transformArray: transformArray,
          // });

          const wallData = {
            ...w,
            transform: transformArray,
            id: w.id,
            roomId: room.id, // ID phòng để nhóm walls
            roomName: room.name, // Tên phòng để hiển thị trong console log
            parentIdentifier: room.id, // Identifier của phòng cha
          };
          flattenedData.walls.push(wallData);
          // console.log(`FloorPlan: Đã thêm wall ${w.id} từ room "${room.name}" vào flattenedData.walls`);
        });
        room.doors.forEach((d: ArchitecturalElement) => {
          const doorData: any = {
            ...d,
            transform: d.transform.toArray(),
            id: d.id,
          };

          if ((d as any).imagePath) {
            doorData.imagePath = (d as any).imagePath;
          }
          if ((d as any).doorType) {
            doorData.doorType = (d as any).doorType;
          }

          // Preserve x, y properties if they exist (from dragging)
          if ((d as any).x !== undefined) {
            doorData.x = (d as any).x;
          }
          if ((d as any).y !== undefined) {
            doorData.y = (d as any).y;
          }

          flattenedData.doors.push(doorData);
        });
        room.windows.forEach((w: ArchitecturalElement) =>
          flattenedData.windows.push({
            ...w,
            transform: w.transform.toArray(),
            id: w.id,
          })
        );
        room.openings.forEach((o: ArchitecturalElement) => {
          // Chỉ thêm opening nếu parentIdentifier trỏ đến room hiện tại hoặc không có parentIdentifier
          const openingParentId = (o as any).parentIdentifier;
          if (openingParentId && openingParentId !== room.id) {
            // Opening này thuộc về room khác, bỏ qua
            return;
          }

          const transformData = MathUtils.extractTransformData(
            o.transform.elements || o.transform
          );
          const dimensions =
            (o as any).dimensions || (o as any)._rawDimensions
              ? [
                  (o as any)._rawDimensions.d1,
                  (o as any)._rawDimensions.d2,
                  (o as any)._rawDimensions.d3,
                ]
              : [0, 0, 0];
          const finalWidth = Math.max((dimensions[0] * 100) / 100, 10);
          // const finalDepth = Math.max(ViewerConfig.WALL.THICKNESS / 100, 2)
          flattenedData.furniture.push({
            ...o,
            type: 'door',
            transform: o.transform?.toArray() || new THREE.Matrix4().toArray(),
            id: o.id || (o as any).identifier,
            x: (o as any).x || transformData.posX - finalWidth / 2,
            y: (o as any).y || transformData.posZ,
            width: dimensions[0],
            height: dimensions[2] * 10,
            name: (o as any).name || '洋-片開戸',
            doorType: (o as any).doorType || 'door_western_single_hinged',
            roomId: room.id || null,
            imagePath: (o as any).imagePath,
          });
        });
        room.furniture.forEach((f: ArchitecturalElement) =>
          flattenedData.objects.push({
            ...f,
            transform: f.transform.toArray(),
            id: f.id,
          })
        );

        // Đảm bảo displayPolygon được cập nhật trước khi lấy dữ liệu
        // displayPolygon phải là local coordinates (từ polygonCorners)
        if (room.floors.length > 0) {
          room.updateDisplayPolygon();
        }

        // Add room itself for drawing its polygon and label
        flattenedData.rooms.push({
          identifier: room.identifier || room.id, // Use original identifier if available, otherwise use UUID
          name: room.name,
          key: room.key, // Include room key for color mapping
          id: room.menuId, // ID from menu JSON (e.g., '10017' from room_menu.json)
          background_color: room.background_color, // Include background color from menu JSON
          wall_color: room.wall_color, // Include wall color from menu JSON
          status: room.status,
          polygon: room.displayPolygon.map((p: THREE.Vector2) => ({
            x: p.x,
            y: p.y,
          })), // Convert Vector2 to {x,y} for Konva - đây là local coordinates
          center: room.getCenter(),
          transform:
            room.floors[0]?.transform.toArray() ||
            new THREE.Matrix4().toArray(),
          walls: room.walls,
          areaSquareMeters: room.getAreaSquareMeters(),
        });

        // Debug log để kiểm tra
        if (room.name && room.name.includes('_copy')) {
          console.log(
            `[FloorPlan.getFlattenedActiveElementsForViewer] Duplicated room "${room.name}":`,
            {
              polygonPoints: room.displayPolygon.length,
              firstPolygonPoint: room.displayPolygon[0]
                ? { x: room.displayPolygon[0].x, y: room.displayPolygon[0].y }
                : null,
              polygonCornersCount: room.floors[0]?.polygonCorners?.length || 0,
              transform: room.floors[0]?.transform?.toArray()
                ? {
                    x: room.floors[0].transform.toArray()[12],
                    z: room.floors[0].transform.toArray()[14],
                  }
                : null,
            }
          );
        }
      }
    });

    // Add furniture (stairs, bims, pillars) to flattened data
    this.stairs.forEach((stair) => {
      console.log('[FLOORPLAN] Flattening stair:', stair);
      // Kiểm tra xem stair.width và stair.height đang ở đơn vị nào
      // - Nếu giá trị < 10: có thể là meters → convert sang pixels (nhân với 100)
      // - Nếu giá trị >= 100: có thể đã là pixels → giữ nguyên
      // - Nếu giá trị từ 10-100: cần kiểm tra context (thường là pixels nếu từ renderer)
      const widthValue = (stair as any).width;
      const heightValue = (stair as any).height;
      
      // Nếu giá trị < 10, coi như meters và convert sang pixels
      // Nếu giá trị >= 100, coi như đã là pixels và giữ nguyên
      // Nếu giá trị từ 10-100, kiểm tra: nếu có dấu thập phân thì là meters, không thì là pixels
      const widthInPixels = widthValue !== undefined && widthValue !== null
        ? (widthValue < 10 ? widthValue * 100 : widthValue)
        : undefined;
      const heightInPixels = heightValue !== undefined && heightValue !== null
        ? (heightValue < 10 ? heightValue * 100 : heightValue)
        : undefined;
      
      console.log('[FLOORPLAN] Stair width/height conversion:', {
        identifier: stair.identifier,
        originalWidth: widthValue,
        originalHeight: heightValue,
        convertedWidth: widthInPixels,
        convertedHeight: heightInPixels,
      });
      
      // Lấy rotate từ transform matrix (source of truth) hoặc từ rotateAngle/rotate property
      let rotateValue = 0;
      
      // Ưu tiên tính từ transform matrix vì nó luôn sync với rotation thực tế
      if (stair.transform && stair.transform.elements) {
        const e8 = stair.transform.elements[8];
        const e10 = stair.transform.elements[10];
        const rotationRad = Math.atan2(e8, e10);
        rotateValue = (rotationRad * 180) / Math.PI;
        
        // Normalize góc về range -180 đến 180
        rotateValue = ((rotateValue % 360) + 540) % 360 - 180;
        
        console.log(`[FLOORPLAN] Flattening stair ${stair.identifier}: calculated from transform = ${rotateValue}°`, {
          e8: e8.toFixed(4),
          e10: e10.toFixed(4),
          rotationRad: rotationRad.toFixed(4),
          rotateValue: rotateValue.toFixed(2),
          transformElements: {
            e0: stair.transform.elements[0].toFixed(4),
            e1: stair.transform.elements[1].toFixed(4),
            e2: stair.transform.elements[2].toFixed(4),
            e4: stair.transform.elements[4].toFixed(4),
            e5: stair.transform.elements[5].toFixed(4),
            e6: stair.transform.elements[6].toFixed(4),
            e8: e8.toFixed(4),
            e9: stair.transform.elements[9].toFixed(4),
            e10: e10.toFixed(4),
            e12: stair.transform.elements[12].toFixed(4),
            e13: stair.transform.elements[13].toFixed(4),
            e14: stair.transform.elements[14].toFixed(4),
          },
        });
        
        // Đồng bộ rotateAngle và rotate property với transform matrix
        (stair as any).rotateAngle = rotateValue;
        if (typeof (stair as any).rotate !== 'function') {
          (stair as any).rotate = rotateValue;
        }
      } else if ((stair as any).rotateAngle !== undefined && (stair as any).rotateAngle !== null) {
        rotateValue = (stair as any).rotateAngle;
        console.log(`[FLOORPLAN] Flattening stair ${stair.identifier}: using rotateAngle = ${rotateValue}°`);
      } else if ((stair as any).rotate !== undefined && typeof (stair as any).rotate !== 'function') {
        rotateValue = (stair as any).rotate;
        console.log(`[FLOORPLAN] Flattening stair ${stair.identifier}: using rotate property = ${rotateValue}°`);
      } else {
        console.log(`[FLOORPLAN] Flattening stair ${stair.identifier}: no rotate info, using default 0°`);
      }
      
      flattenedData.furniture.push({
        ...stair,
        type: 'stair',
        rotate: rotateValue, // Đảm bảo rotate được lấy đúng
        transform: stair.transform || new THREE.Matrix4().toArray(),
        id: stair.id,
        identifier: stair.identifier,
        x: (stair as any).x,
        y: (stair as any).y,
        width: widthInPixels, // Đảm bảo luôn ở pixels cho renderer
        height: heightInPixels, // Đảm bảo luôn ở pixels cho renderer
        imagePath: (stair as any).imagePath,
      });
    });

    this.bims.forEach((bim) => {
      // Lấy rotate từ rotateAngle hoặc tính từ transform
      let rotateValue = 0;
      if ((bim as any).rotateAngle !== undefined) {
        rotateValue = (bim as any).rotateAngle;
      } else if ((bim as any).rotate !== undefined && typeof (bim as any).rotate !== 'function') {
        rotateValue = (bim as any).rotate;
      } else if (bim.transform) {
        const rotationRad = Math.atan2(bim.transform.elements[8], bim.transform.elements[10]);
        rotateValue = (rotationRad * 180) / Math.PI;
      }
      
      flattenedData.furniture.push({
        ...bim,
        type: 'bim',
        rotate: rotateValue, // Đảm bảo rotate được lấy đúng
        transform: bim.transform || new THREE.Matrix4().toArray(),
        id: bim.id,
        identifier: bim.identifier,
        x: (bim as any).x,
        y: (bim as any).y,
        width: (bim as any).width,
        height: (bim as any).height,
        imagePath: (bim as any).imagePath,
      });
    });

    this.pillars.forEach((pillar) => {
      // Lấy rotate từ rotateAngle hoặc tính từ transform
      let rotateValue = 0;
      if ((pillar as any).rotateAngle !== undefined) {
        rotateValue = (pillar as any).rotateAngle;
      } else if ((pillar as any).rotate !== undefined && typeof (pillar as any).rotate !== 'function') {
        rotateValue = (pillar as any).rotate;
      } else if (pillar.transform) {
        const rotationRad = Math.atan2(pillar.transform.elements[8], pillar.transform.elements[10]);
        rotateValue = (rotationRad * 180) / Math.PI;
      }
      
      flattenedData.furniture.push({
        ...pillar,
        type: 'pillar',
        rotate: rotateValue, // Đảm bảo rotate được lấy đúng
        transform: pillar.transform || new THREE.Matrix4().toArray(),
        id: pillar.id,
        identifier: pillar.identifier,
        x: (pillar as any).x,
        y: (pillar as any).y,
        width: (pillar as any).width,
        height: (pillar as any).height,
        imagePath: (pillar as any).imagePath,
      });
    });

    this.walls.forEach((wall) => {
      console.log('[FLOORPLAN] Flattening wall:', wall);
      const transform = wall.transform || new THREE.Matrix4();
      const transformArray = Array.isArray(transform)
        ? transform
        : transform.toArray();

      // Lấy rotate từ rotateAngle hoặc tính từ transform
      let rotateValue = 0;
      if ((wall as any).rotateAngle !== undefined) {
        rotateValue = (wall as any).rotateAngle;
      } else if ((wall as any).rotate !== undefined && typeof (wall as any).rotate !== 'function') {
        rotateValue = (wall as any).rotate;
      } else if (transform && !Array.isArray(transform)) {
        const rotationRad = Math.atan2(transform.elements[8], transform.elements[10]);
        rotateValue = (rotationRad * 180) / Math.PI;
      }

      flattenedData.furniture.push({
        ...wall,
        type: 'wall',
        category: (wall as any).category || Category.STRUCTURE,
        rotate: rotateValue, // Đảm bảo rotate được lấy đúng
        transform: transformArray,
        id: (wall as any).id,
        identifier: (wall as any).identifier?.toString(),
        x: (wall as any).x,
        y: (wall as any).y,
        width: (wall as any).width,
        height: (wall as any).height,
        imagePath: (wall as any).imagePath,
      });
    });

    // Add standalone doors (openings) to furniture list for rendering
    // Only add openings that are NOT already in any room (standalone openings)
    // Create a Set of all opening IDs that are already in rooms to avoid duplicates
    const openingsInRooms = new Set<string>();
    this.rooms.forEach((room) => {
      room.openings.forEach((roomOpening) => {
        if (roomOpening.id) {
          openingsInRooms.add(String(roomOpening.id));
        }
        if ((roomOpening as any).identifier) {
          openingsInRooms.add(String((roomOpening as any).identifier));
        }
      });
    });

    console.log(
      '[FLOORPLAN] Standalone openings count:',
      this.openings.length
    );
    console.log(
      '[FLOORPLAN] Openings in rooms (Set):',
      Array.from(openingsInRooms)
    );

    // Filter out openings that belong to non-existent rooms
    this.openings = this.openings.filter((opening: ArchitecturalElement) => {
      if ((opening as any).parentIdentifier) {
        const parentRoomId = (opening as any).parentIdentifier;
        const parentRoom = this.rooms.find((r) => r.id === parentRoomId);
        if (!parentRoom) {
          // Room doesn't exist, remove this orphaned opening
          console.warn(
            `[FLOORPLAN] Removing orphaned opening ${opening.id || (opening as any).identifier} - parent room ${parentRoomId} not found`
          );
          return false; // Remove from array
        }
      }
      return true; // Keep in array
    });

    this.openings.forEach((opening: ArchitecturalElement) => {
      const openingId = String(opening.id || (opening as any).identifier || '');

      // Skip if opening belongs to a room
      // Check 1: parentIdentifier
      if ((opening as any).parentIdentifier) {
        console.log(
          `[FLOORPLAN] Skipping opening ${openingId} - has parentIdentifier:`,
          (opening as any).parentIdentifier
        );
        return;
      }

      // Check 2: opening might be in room.openings even without parentIdentifier set
      // So check if this opening exists in any room's openings array using Set for O(1) lookup
      if (openingId && openingsInRooms.has(openingId)) {
        console.log(
          `[FLOORPLAN] Skipping opening ${openingId} - already in room.openings`
        );
        return;
      }

      console.log(
        `[FLOORPLAN] Adding standalone opening ${openingId} to furniture`
      );

      // Only add standalone openings (doors) to furniture list
      // Try to get dimensions from opening data, fallback to _rawDimensions or defaults
      // Ưu tiên lấy width/height từ widthPixels/heightPixels (pixels) nếu có
      // Nếu không có, mới lấy từ _rawDimensions hoặc dimensions
      const widthPixels = (opening as any).widthPixels;
      const heightPixels = (opening as any).heightPixels;
      
      const dimensions =
        (opening as any).dimensions || (opening as any)._rawDimensions
          ? [
              widthPixels !== undefined ? widthPixels : ((opening as any)._rawDimensions?.d1 || (opening as any).dimensions?.[0] || 0),
              (opening as any)._rawDimensions?.d2 || (opening as any).dimensions?.[1] || 0,
              heightPixels !== undefined ? heightPixels : ((opening as any)._rawDimensions?.d3 || (opening as any).dimensions?.[2] || 0),
            ]
          : [
              widthPixels !== undefined ? widthPixels : 0,
              0,
              heightPixels !== undefined ? heightPixels : 0,
            ];

      const doorData = {
        ...opening,
        type: 'door',
        transform:
          opening.transform?.toArray() || new THREE.Matrix4().toArray(),
        id: opening.id.toString(),
        identifier: (opening as any).identifier.toString(),
        x: (opening as any).x,
        y: (opening as any).y,
        width: dimensions[0], // Pixels - sẽ được sử dụng trong drawFurnitureItem
        height: dimensions[2], // Pixels - sẽ được sử dụng trong drawFurnitureItem
        imagePath: (opening as any).imagePath,
      };

      console.log('[FLOORPLAN] Adding standalone door to furniture list:', {
        id: doorData.id,
        x: doorData.x,
        y: doorData.y,
        width: doorData.width,
        transform: doorData.transform.slice(12, 15),
        hasXY: doorData.x !== undefined && doorData.y !== undefined,
        isJSONDoor: !doorData.x && !doorData.y,
      });

      flattenedData.furniture.push(doorData);
    });
    return flattenedData;
  }
  public bringtofont(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex((r) => r.id === roomId);
    if (roomIndex === -1) {
      console.warn(`Room ${roomId} not found for bringing to front.`);
      return false;
    }

    // Nếu room đã ở cuối danh sách (trên cùng) thì không cần làm gì
    if (roomIndex === this.rooms.length - 1) {
      console.log(
        `Room "${this.rooms[roomIndex].name}" is already at the front.`
      );
      return true;
    }

    const room = this.rooms[roomIndex];
    // Di chuyển room đến cuối mảng (lên trên cùng trong z-order)
    // Remove room từ vị trí hiện tại
    this.rooms.splice(roomIndex, 1);
    // Thêm room vào cuối mảng
    this.rooms.push(room);

    console.log(
      `Room "${room.name}" brought to front (moved from index ${roomIndex} to ${this.rooms.length - 1})`
    );
    console.log(
      'New room order:',
      this.rooms.map((r, idx) => `${idx}: ${r.name}`)
    );

    // Emit event for UI to react
    this.eventBus.emit('room-order-changed', {
      roomId,
      roomName: room.name,
      action: 'bring-to-front',
      newIndex: this.rooms.length - 1,
      timestamp: Date.now(),
    });

    return true;
  }

  public sendtoback(roomId: string): boolean {
    const roomIndex = this.rooms.findIndex((r) => r.id === roomId);
    if (roomIndex === -1) {
      console.warn(`Room ${roomId} not found for sending to back.`);
      return false;
    }

    // Nếu room đã ở đầu danh sách (dưới cùng) thì không cần làm gì
    if (roomIndex === 0) {
      console.log(
        `Room "${this.rooms[roomIndex].name}" is already at the back.`
      );
      return true;
    }

    const room = this.rooms[roomIndex];
    // Di chuyển room đến đầu mảng (xuống dưới cùng trong z-order)
    // Remove room từ vị trí hiện tại
    this.rooms.splice(roomIndex, 1);
    // Thêm room vào đầu mảng
    this.rooms.unshift(room);

    console.log(
      `Room "${room.name}" sent to back (moved from index ${roomIndex} to 0)`
    );
    console.log(
      'New room order:',
      this.rooms.map((r, idx) => `${idx}: ${r.name}`)
    );

    // Emit event for UI to react
    this.eventBus.emit('room-order-changed', {
      roomId,
      roomName: room.name,
      action: 'send-to-back',
      newIndex: 0,
      timestamp: Date.now(),
    });

    return true;
  }
  // Updated: 2025-11-21 - Removed currentPolygon parameter to prevent incorrect world coordinates from affecting original room
  // Updated: 2025-01-XX - Support both Room (flow cũ) and RoomEntity (flow mới)
  public duplicateRoom(roomId: string, offset?: Delta): Room | null {
    console.log('DEBUG: duplicateRoom called with roomId =', roomId);
    console.log(
      'DEBUG: Available rooms =',
      this.rooms.map((r) => ({ id: r.id, identifier: r.identifier, name: r.name }))
    );
    console.log(
      'DEBUG: Available roomEntities =',
      this.getRoomEntities().map((r) => ({ identifier: r.identifier, id: r.id, name: r.name }))
    );

    // Tìm trong Room (flow cũ) trước
    let room = this.getRoomById(roomId);
    
    // Nếu không tìm thấy trong Room, tìm trong RoomEntity (flow mới)
    let roomEntity: RoomEntity | undefined = undefined;
    if (!room) {
      const roomEntities = this.getRoomEntities();
      roomEntity = roomEntities.find((re) => re.identifier === roomId);
      
      if (roomEntity) {
        console.log('DEBUG: Found RoomEntity for duplication:', {
          identifier: roomEntity.identifier,
          id: roomEntity.id,
          name: roomEntity.name,
        });
        
        // Duplicate RoomEntity
        return this.duplicateRoomEntity(roomEntity, offset);
      }
    }

    if (!room) {
      console.warn(`Room ${roomId} not found for duplication.`);
      console.warn('DEBUG: Searched in rooms:', this.rooms.map((r) => ({ 
        id: r.id, 
        identifier: r.identifier,
        name: r.name 
      })));
      console.warn('DEBUG: Searched in roomEntities:', this.getRoomEntities().map((r) => ({ 
        identifier: r.identifier,
        id: r.id,
        name: r.name 
      })));
      return null;
    }

    // Kiểm tra room có floors không
    if (!room.floors || room.floors.length === 0) {
      console.error(`Room ${roomId} has no floors. Cannot duplicate.`);
      return null;
    }

    // ========== LOG TRẠNG THÁI PHÒNG GỐC TRƯỚC KHI DUPLICATE ==========
    console.log(
      '========== TRẠNG THÁI PHÒNG GỐC TRƯỚC KHI DUPLICATE =========='
    );
    const originalFloorTransform = room.floors[0]?.transform?.toArray() || [];
    console.log('PHONG GOC:', {
      id: room.id,
      name: room.name,
      displayPolygonPoints: room.displayPolygon.length,
      displayPolygon: room.displayPolygon.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
      })),
      floorTransform: {
        full: originalFloorTransform,
        x: originalFloorTransform[12],
        y: originalFloorTransform[13],
        z: originalFloorTransform[14],
      },
      floorPolygonCorners:
        room.floors[0]?.polygonCorners?.map((p, i) => ({
          index: i,
          x: p[0],
          y: p[1],
          z: p[2],
        })) || [],
      wallsCount: room.walls.length,
      walls: room.walls.map((w, i) => ({
        index: i,
        id: w.identifier,
        transform: w.transform?.toArray() || [],
        centerPoint: w.centerPoint
          ? { x: w.centerPoint.x, y: w.centerPoint.y }
          : null,
        startPoint: w.startPoint
          ? { x: w.startPoint.x, y: w.startPoint.y }
          : null,
        endPoint: w.endPoint ? { x: w.endPoint.x, y: w.endPoint.y } : null,
      })),
    });
    console.log(
      '=============================================================='
    );

    // Updated: 2025-11-21 - Tạo offset mặc định nếu không được cung cấp - offset 1 meter (100 pixels)
    // LƯU Ý: KHÔNG sử dụng getDefaultOffset() (20 pixel) cho room duplicate
    // Room duplicate sử dụng offset tính bằng meter: 1 meter = 100 pixels
    const defaultOffset = new THREE.Vector3(1, 1, 0); // 1 meter = 100 pixels
    const offsetVector = offset
      ? new THREE.Vector3(offset.x, offset.y, offset.z || 0)
      : defaultOffset;

    console.log('DEBUG: Offset vector =', {
      x: offsetVector.x,
      y: offsetVector.y,
      z: offsetVector.z,
    });

    // Updated: 2025-11-21 - Giữ nguyên tên gốc, không thêm "_copy"
    // Phân biệt các phòng bằng ID (mỗi phòng có ID duy nhất)
    const newRoomName = room.name;

    const duplicatedRoom = room.duplicate(offsetVector, newRoomName);
    this.rooms.push(duplicatedRoom);

    // ========== LOG TRẠNG THÁI SAU KHI DUPLICATE ==========
    console.log('========== TRẠNG THÁI SAU KHI DUPLICATE ==========');
    const duplicatedFloorTransform =
      duplicatedRoom.floors[0]?.transform?.toArray() || [];
    console.log('PHONG GOC (SAU DUPLICATE):', {
      id: room.id,
      name: room.name,
      displayPolygonPoints: room.displayPolygon.length,
      displayPolygon: room.displayPolygon.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
      })),
      floorTransform: {
        full: originalFloorTransform,
        x: originalFloorTransform[12],
        y: originalFloorTransform[13],
        z: originalFloorTransform[14],
      },
    });
    console.log('PHONG DUPLICATE:', {
      id: duplicatedRoom.id,
      name: duplicatedRoom.name,
      displayPolygonPoints: duplicatedRoom.displayPolygon.length,
      displayPolygon: duplicatedRoom.displayPolygon.map((p, i) => ({
        index: i,
        x: p.x,
        y: p.y,
      })),
      floorTransform: {
        full: duplicatedFloorTransform,
        x: duplicatedFloorTransform[12],
        y: duplicatedFloorTransform[13],
        z: duplicatedFloorTransform[14],
      },
      floorPolygonCorners:
        duplicatedRoom.floors[0]?.polygonCorners?.map((p, i) => ({
          index: i,
          x: p[0],
          y: p[1],
          z: p[2],
        })) || [],
      wallsCount: duplicatedRoom.walls.length,
      walls: duplicatedRoom.walls.map((w, i) => ({
        index: i,
        id: w.identifier,
        transform: w.transform?.toArray() || [],
        centerPoint: w.centerPoint
          ? { x: w.centerPoint.x, y: w.centerPoint.y }
          : null,
        startPoint: w.startPoint
          ? { x: w.startPoint.x, y: w.startPoint.y }
          : null,
        endPoint: w.endPoint ? { x: w.endPoint.x, y: w.endPoint.y } : null,
      })),
    });

    // So sánh transform để phát hiện offset
    const transformDiff = {
      x: duplicatedFloorTransform[12] - originalFloorTransform[12],
      y: duplicatedFloorTransform[13] - originalFloorTransform[13],
      z: duplicatedFloorTransform[14] - originalFloorTransform[14],
    };
    // console.log('SO SANH TRANSFORM:', {
    //   offsetVector: { x: offsetVector.x, y: offsetVector.y, z: offsetVector.z },
    //   transformDifference: transformDiff,
    //   expectedOffset: {
    //     x: offsetVector.x,
    //     y: offsetVector.y,
    //     z: offsetVector.z,
    //   },
    //   actualOffset: transformDiff,
    //   offsetMatch: Math.abs(transformDiff.x - offsetVector.x) < 0.01 &&
    //                Math.abs(transformDiff.z - offsetVector.y) < 0.01,
    // });
    // Emit event for UI to react
    this.eventBus.emit('room-duplicated', {
      originalRoomId: roomId,
      originalRoomName: room.name,
      newRoomId: duplicatedRoom.id,
      newRoomName: duplicatedRoom.name,
      offset: { x: offsetVector.x, y: offsetVector.y, z: offsetVector.z },
      timestamp: Date.now(),
    });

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
      console.warn(
        `Room ${roomId} or its floor not found for transform update.`
      );
      return false;
    }

    // Update the floor's transform matrix
    room.floors[0].transform.fromArray(newTransform);
    console.log(`Updated transform for room "${room.name}" (ID: ${roomId})`);
    return true;
  }

  /**
   * Update room polygon and transform after resize operation
   * @param roomId - ID of the room to update
   * @param newPolygon - New polygon points
   * @param newCenter - New center point
   * @param newTransform - New transform matrix
   */
  public updateRoomGeometry(
    roomId: string,
    newPolygon: { x: number; y: number }[],
    newCenter: { x: number; y: number },
    newTransform: number[]
  ): boolean {
    // Kiểm tra xem room có phải là RoomEntity (flow mới) không
    // Nếu là RoomEntity, cập nhật trực tiếp trong entities collection
    const roomEntities = this.getRoomEntities();
    const roomEntity = roomEntities.find((re) => re.identifier === roomId);
      if (roomEntity) {
        console.log(`[FLOORPLAN] Updating RoomEntity geometry for room "${roomEntity.name}" (ID: ${roomId})`);
        
        // Kiểm tra các trường từ setEntityByItem trước khi resize
        const beforeResize = {
          id: roomEntity.id,
          category: roomEntity.category,
          name: roomEntity.name,
          backgroundColor: roomEntity.backgroundColor,
          wallColor: roomEntity.wallColor,
          imagePath: roomEntity.imagePath,
          attributes: { ...roomEntity.attributes },
        };
        
        // preserveTransform = true để giữ nguyên transform và referenceOriginTransform khi resize
        // RoomEntity đã được cập nhật trong RoomHandler.handleRoomResizeEnd,
        // nhưng cần đảm bảo rằng RoomEntity trong FloorPlan.entities được sync đúng
        // Vì RoomEntity trong FloorPlan.entities là reference đến cùng object,
        // nên khi cập nhật trong RoomHandler, nó đã được cập nhật rồi
        // Chỉ cần đảm bảo rằng polygon và walls được cập nhật đúng cách
        
        // Kiểm tra xem RoomEntity đã được cập nhật chưa (từ RoomHandler)
        const polygonChanged = roomEntity.polygon.length !== newPolygon.length || 
          roomEntity.polygon.some((p, i) => !newPolygon[i] || p.x !== newPolygon[i].x || p.y !== newPolygon[i].y);
        
        if (polygonChanged) {
          console.log(`[FLOORPLAN] RoomEntity polygon changed, updating...`);
          // preserveTransform = true để giữ nguyên transform và referenceOriginTransform
          roomEntity.setPolygon(newPolygon, true);
        } else {
          console.log(`[FLOORPLAN] RoomEntity polygon already updated in RoomHandler`);
        }
        
        // Kiểm tra các trường sau khi resize để đảm bảo chúng không bị mất
        const afterResize = {
          id: roomEntity.id,
          category: roomEntity.category,
          name: roomEntity.name,
          backgroundColor: roomEntity.backgroundColor,
          wallColor: roomEntity.wallColor,
          imagePath: roomEntity.imagePath,
          attributes: { ...roomEntity.attributes },
        };
        
        // So sánh trước và sau để đảm bảo các trường không bị mất
        const fieldsPreserved = 
          beforeResize.id === afterResize.id &&
          beforeResize.category === afterResize.category &&
          beforeResize.name === afterResize.name &&
          beforeResize.backgroundColor === afterResize.backgroundColor &&
          beforeResize.wallColor === afterResize.wallColor &&
          beforeResize.imagePath === afterResize.imagePath &&
          JSON.stringify(beforeResize.attributes) === JSON.stringify(afterResize.attributes);
        
        if (!fieldsPreserved) {
          console.warn(`[FLOORPLAN] ⚠️ Some fields were lost during resize!`, {
            before: beforeResize,
            after: afterResize,
          });
        } else {
          console.log(`[FLOORPLAN] ✅ All fields preserved during resize`);
        }
      
      // Cập nhật transform nếu có và khác với transform hiện tại
      if (newTransform && newTransform.length === 16) {
        const currentTransform = roomEntity.transform.toArray();
        const transformChanged = currentTransform.some((val, i) => val !== newTransform[i]);
        if (transformChanged) {
          console.log(`[FLOORPLAN] RoomEntity transform changed, updating...`);
          roomEntity.transform.fromArray(newTransform);
        }
      }
      
      // Walls đã được cập nhật trong setPolygon (addExternalWalls)
      console.log(`[FLOORPLAN] RoomEntity geometry updated successfully`, {
        polygonLength: roomEntity.polygon.length,
        center: roomEntity.center,
        wallsCount: roomEntity.entities.getTypes<WallEntity>(WallEntity)?.length || 0,
      });
      return true;
    }
    
    // Nếu không phải RoomEntity, cập nhật Room (flow cũ)
    const room = this.getRoomById(roomId);
    if (!room) {
      console.warn(`Room ${roomId} not found for geometry update.`);
      return false;
    }

    // Đảm bảo room có floor - nếu không có thì tạo mới
    if (!room.floors || room.floors.length === 0) {
      console.warn(
        `Room ${roomId} has no floors. Cannot update geometry without floor.`
      );
      // Không tạo floor mới ở đây vì cần thông tin đầy đủ từ Room constructor
      // Thay vào đó, chỉ log warning và return false
      return false;
    }

    // Update the floor's polygon corners
    // Convert from 2D {x, y} to 3D [x, y, z] format
    room.floors[0].polygonCorners = newPolygon.map((p) => [p.x, p.y, 0]);
    // Update the floor's transform matrix
    room.floors[0].transform.fromArray(newTransform);

    // Cập nhật displayPolygon để đồng bộ với polygonCorners mới
    room.updateDisplayPolygon();

    // Cập nhật walls trong FloorPlan model từ polygon mới
    // Đảm bảo số lượng walls khớp với số cạnh của polygon
    const expectedWallCount = newPolygon.length;
    const currentWallCount = room.walls.length;

    if (currentWallCount !== expectedWallCount || expectedWallCount >= 3) {
      // Tạo lại walls từ polygon mới
      const newWalls: Wall[] = [];
      const transformMatrix = new THREE.Matrix4().fromArray(newTransform);

      for (let i = 0; i < newPolygon.length; i++) {
        const start = newPolygon[i];
        const end = newPolygon[(i + 1) % newPolygon.length];

        // Tính toán wall properties
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const length = Math.sqrt(dx * dx + dy * dy);
        const centerX = (start.x + end.x) / 2;
        const centerY = (start.y + end.y) / 2;

        // Tạo wall mới dựa trên wall cũ (giữ nguyên các properties khác)
        const oldWall = room.walls[i % currentWallCount];
        const wallTransform = new THREE.Matrix4();
        wallTransform.setPosition(centerX, 0, centerY); // X, Y (Z trong 3D = Y trong 2D)

        const newWallData: any = {
          ...oldWall,
          startPoint: { x: start.x, y: start.y },
          endPoint: { x: end.x, y: end.y },
          length: length,
          centerPoint: { x: centerX, y: centerY },
          transform: wallTransform,
        };

        const newWall = new Wall(newWallData);
        newWalls.push(newWall);
      }

      // Cập nhật walls trong room
      room.walls = newWalls;
      console.log(`Updated ${newWalls.length} walls for room "${room.name}" (ID: ${roomId})`);
    } else {
      // Số lượng khớp, cập nhật từng wall
      room.walls.forEach((wall, index) => {
        const start = newPolygon[index];
        const end = newPolygon[(index + 1) % newPolygon.length];

        if (wall.startPoint) {
          wall.startPoint.x = start.x;
          wall.startPoint.y = start.y;
        }

        if (wall.endPoint) {
          wall.endPoint.x = end.x;
          wall.endPoint.y = end.y;
        }

        // Recalculate Length
        if (wall.startPoint && wall.endPoint) {
          const dx = wall.endPoint.x - wall.startPoint.x;
          const dy = wall.endPoint.y - wall.startPoint.y;
          wall.length = Math.sqrt(dx * dx + dy * dy);
        }

        // Update Wall Transform
        const centerX = (start.x + end.x) / 2;
        const centerY = (start.y + end.y) / 2;
        if (wall.transform) {
          wall.transform.setPosition(centerX, 0, centerY);
        }

        if (wall.centerPoint) {
          wall.centerPoint.x = centerX;
          wall.centerPoint.y = centerY;
        }
      });
    }

    console.log(`Updated geometry for room "${room.name}" (ID: ${roomId})`);
    return true;
  }

  // Helper method để tính diện tích polygon
  private _calculateArea(polygon: { x: number; y: number }[]): number {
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
  private _getRoomBounds(polygon: { x: number; y: number }[]): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  } {
    if (polygon.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    const xs = polygon.map((p) => p.x);
    const ys = polygon.map((p) => p.y);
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
      height: Number((maxY - minY).toFixed(2)),
    };
  }
  // Add 09/11/2025
  public updateOpeningRotation(
    roomId: string | null,
    openingId: string,
    rotation: number
  ): boolean {
    // If roomId is provided, search in room's openings
    if (roomId) {
      const room = this.getRoomById(roomId);
      if (!room) {
        console.warn(`Room ${roomId} not found for opening rotation update.`);
        return false;
      }

      // Search in room's openings
      const opening = room.openings.find((o) => o.id === openingId);
      if (opening) {
        opening.rotate(rotation);
        console.log(
          `Opening ${openingId} rotated to ${rotation}° in room "${room.name}"`
        );
        return true;
      }
    }
    // If not found in room or roomId is null, search in standalone openings
    const standaloneOpening = this.openings.find((o) => o.id === openingId);
    if (standaloneOpening) {
      standaloneOpening.rotate(rotation);
      console.log(`Standalone opening ${openingId} rotated to ${rotation}°`);
      return true;
    }

    console.warn(`Opening ${openingId} not found for rotation update.`);
    return false;
    // End
  }

  /**
   * Helper function để xử lý rotation cho ArchitecturalElement (stair, equipment, ventilation_equipment)
   */
  private rotateArchitecturalElement(
    element: ArchitecturalElement,
    furnitureId: string,
    furnitureType: string,
    rotation: number
  ): boolean {
    // Lấy rotation hiện tại trước khi rotate
    const beforeRotationRad = Math.atan2(element.transform.elements[8], element.transform.elements[10]);
    const beforeRotationDeg = (beforeRotationRad * 180) / Math.PI;
    
    // Log thông tin trước khi rotate
    console.log(`[${furnitureType.toUpperCase()} ROTATE BEFORE] ${furnitureType} ${furnitureId}:`, {
      rotateBy: `${rotation}°`,
      beforeRotation: `${beforeRotationDeg.toFixed(2)}°`,
      beforeTransform: {
        e0: element.transform.elements[0].toFixed(4),
        e1: element.transform.elements[1].toFixed(4),
        e2: element.transform.elements[2].toFixed(4),
        e4: element.transform.elements[4].toFixed(4),
        e5: element.transform.elements[5].toFixed(4),
        e6: element.transform.elements[6].toFixed(4),
        e8: element.transform.elements[8].toFixed(4),
        e9: element.transform.elements[9].toFixed(4),
        e10: element.transform.elements[10].toFixed(4),
        e12: element.transform.elements[12].toFixed(4),
        e13: element.transform.elements[13].toFixed(4),
        e14: element.transform.elements[14].toFixed(4),
      },
      position: {
        x: element.transform.elements[12].toFixed(2),
        y: element.transform.elements[13].toFixed(2),
        z: element.transform.elements[14].toFixed(2),
      },
    });
    
    // Gọi method rotate() để cập nhật transform matrix
    const savedRotateProperty = (element as any).rotate;
    const elementAsAny = element as any;
    
    console.log(`[${furnitureType.toUpperCase()} ROTATE] Checking rotate method:`, {
      hasRotateMethod: typeof element.rotate === 'function',
      rotateType: typeof element.rotate,
      rotateProperty: savedRotateProperty,
      isArchitecturalElement: elementAsAny instanceof ArchitecturalElement,
      elementClass: element.constructor.name,
    });
    
    // Luôn gọi method rotate() từ ArchitecturalElement
    if (typeof element.rotate === 'function') {
      console.log(`[${furnitureType.toUpperCase()} ROTATE] Calling element.rotate(${rotation}°)`);
      element.rotate(rotation);
    } else if (elementAsAny instanceof ArchitecturalElement) {
      console.log(`[${furnitureType.toUpperCase()} ROTATE] Calling ArchitecturalElement.rotate(${rotation}°) via prototype`);
      ArchitecturalElement.prototype.rotate.call(element, rotation);
    } else {
      console.error(`[${furnitureType.toUpperCase()} ROTATE] ERROR: Cannot call rotate()!`, {
        rotateValue: savedRotateProperty,
        rotateType: typeof savedRotateProperty,
        isArchitecturalElement: elementAsAny instanceof ArchitecturalElement,
      });
      return false;
    }
    
    console.log(`[${furnitureType.toUpperCase()} ROTATE] After calling rotate(), transform:`, {
      e8: element.transform.elements[8].toFixed(4),
      e10: element.transform.elements[10].toFixed(4),
    });
    
    // Tính rotation mới từ transform matrix (sau khi đã rotate)
    const afterRotationRad = Math.atan2(element.transform.elements[8], element.transform.elements[10]);
    const afterRotationDeg = (afterRotationRad * 180) / Math.PI;
    
    // Normalize góc về range -180 đến 180
    const normalizedRotation = ((afterRotationDeg % 360) + 540) % 360 - 180;
    
    // Cập nhật rotateAngle và rotate property để lưu góc quay mới
    (element as any).rotateAngle = normalizedRotation;
    if (typeof (element as any).rotate !== 'function') {
      (element as any).rotate = normalizedRotation;
    }
    
    // Log thông tin sau khi rotate
    console.log(`[${furnitureType.toUpperCase()} ROTATE AFTER] ${furnitureType} ${furnitureId}:`, {
      rotateBy: `${rotation}°`,
      beforeRotation: `${beforeRotationDeg.toFixed(2)}°`,
      afterRotation: `${afterRotationDeg.toFixed(2)}°`,
      normalizedRotation: `${normalizedRotation.toFixed(2)}°`,
      afterTransform: {
        e0: element.transform.elements[0].toFixed(4),
        e1: element.transform.elements[1].toFixed(4),
        e2: element.transform.elements[2].toFixed(4),
        e4: element.transform.elements[4].toFixed(4),
        e5: element.transform.elements[5].toFixed(4),
        e6: element.transform.elements[6].toFixed(4),
        e8: element.transform.elements[8].toFixed(4),
        e9: element.transform.elements[9].toFixed(4),
        e10: element.transform.elements[10].toFixed(4),
        e12: element.transform.elements[12].toFixed(4),
        e13: element.transform.elements[13].toFixed(4),
        e14: element.transform.elements[14].toFixed(4),
      },
      position: {
        x: element.transform.elements[12].toFixed(2),
        y: element.transform.elements[13].toFixed(2),
        z: element.transform.elements[14].toFixed(2),
      },
    });
    
    return true;
  }

  public updateFurnitureRotation(
    roomId: string | null,
    furnitureId: string,
    furnitureType: string,
    rotation: number
  ): boolean {
    // If roomId is provided, search in room's openings
    if (furnitureType === 'door') {
      console.log('[UPDATE FURNITURE ROTATION] furnitureType:', furnitureType);
      // Tìm trong standalone openings trước
      let opening = this.openings.find(
        (o) => o.id === furnitureId || (o as any).identifier === furnitureId
      );

      // Nếu không tìm thấy và có roomId, tìm trong room openings
      if (!opening && roomId) {
        const room = this.getRoomById(roomId);
        if (room) {
          opening =
            room.doors.find(
              (d) =>
                d.id === furnitureId || (d as any).identifier === furnitureId
            ) ||
            room.windows.find(
              (w) =>
                w.id === furnitureId || (w as any).identifier === furnitureId
            ) ||
            room.openings.find(
              (o) =>
                o.id === furnitureId || (o as any).identifier === furnitureId
            );
        }
      }

      // Nếu vẫn không tìm thấy, tìm trong tất cả rooms
      if (!opening) {
        for (const room of this.rooms) {
          opening =
            room.doors.find(
              (d) =>
                d.id === furnitureId || (d as any).identifier === furnitureId
            ) ||
            room.windows.find(
              (w) =>
                w.id === furnitureId || (w as any).identifier === furnitureId
            ) ||
            room.openings.find(
              (o) =>
                o.id === furnitureId || (o as any).identifier === furnitureId
            );
          if (opening) break;
        }
      }

      if (opening) {
        opening.rotate(rotation);
        console.log(`Opening ${furnitureId} rotated to ${rotation}°`);
        return true;
      }
    } else if (furnitureType === 'stair') {
      const stair = this.stairs.find(
        (s) => s.id === furnitureId || s.identifier === furnitureId
      );
      if (stair) {
        return this.rotateArchitecturalElement(stair, furnitureId, furnitureType, rotation);
      }
    } else if (furnitureType === 'bim') {
      const bim = this.bims.find(
        (b) => b.id === furnitureId || b.identifier === furnitureId
      );
      if (bim) {
        // Gọi method rotate() để cập nhật transform
        if (typeof bim.rotate === 'function') {
          bim.rotate(rotation);
        }
        // Cập nhật rotateAngle field để lưu góc quay mới
        const currentRotateAngle = (bim as any).rotateAngle || (bim as any).rotate || 0;
        (bim as any).rotateAngle = currentRotateAngle + rotation;
        console.log(`Bim ${furnitureId} rotated to ${rotation}°, new rotateAngle: ${(bim as any).rotateAngle}°`);
        return true;
      }
    } else if (furnitureType === 'pillar') {
      const pillar = this.pillars.find(
        (p) => p.id === furnitureId || p.identifier === furnitureId
      );
      if (pillar) {
        // Gọi method rotate() để cập nhật transform
        if (typeof pillar.rotate === 'function') {
          pillar.rotate(rotation);
        }
        // Cập nhật rotateAngle field để lưu góc quay mới
        const currentRotateAngle = (pillar as any).rotateAngle || (pillar as any).rotate || 0;
        (pillar as any).rotateAngle = currentRotateAngle + rotation;
        console.log(`Pillar ${furnitureId} rotated to ${rotation}°, new rotateAngle: ${(pillar as any).rotateAngle}°`);
        return true;
      }
    } else if (furnitureType === 'wall') {
      const wall = this.walls.find(
        (w) => w.id === furnitureId || w.identifier === furnitureId
      );
      if (wall) {
        // Gọi method rotate() để cập nhật transform
        if (typeof wall.rotate === 'function') {
          wall.rotate(rotation);
        }
        // Cập nhật rotateAngle field để lưu góc quay mới
        const currentRotateAngle = (wall as any).rotateAngle || (wall as any).rotate || 0;
        (wall as any).rotateAngle = currentRotateAngle + rotation;
        console.log(`Wall ${furnitureId} rotated to ${rotation}°, new rotateAngle: ${(wall as any).rotateAngle}°`);
        return true;
      }
    } else if (furnitureType === 'equipment' || furnitureType === 'ventilation_equipment') {
      // Tìm trong entities collection theo category
      let equipment: any = null;
      
      // Tìm trong equipment category
      const equipmentEntities = this.entities.getByCategory(Category.EQUIPMENT) || [];
      equipment = equipmentEntities.find(
        (e: any) => e.id === furnitureId || e.identifier === furnitureId
      );
      
      // Nếu không tìm thấy, tìm trong ventilation_equipment category
      if (!equipment) {
        const ventilationEntities = this.entities.getByCategory(Category.VENTILATION_EQUIPMENT) || [];
        equipment = ventilationEntities.find(
          (e: any) => e.id === furnitureId || e.identifier === furnitureId
        );
      }
      
      // Nếu vẫn không tìm thấy, tìm trong furniture array của các rooms
      if (!equipment) {
        for (const room of this.rooms) {
          equipment = room.furniture.find(
            (f: any) => 
              (f.id === furnitureId || f.identifier === furnitureId) &&
              (f.category === 'equipment' || f.category === 'ventilation_equipment')
          );
          if (equipment) break;
        }
      }
      
      if (equipment && equipment instanceof ArchitecturalElement) {
        return this.rotateArchitecturalElement(equipment, furnitureId, furnitureType, rotation);
      }
    }
    console.warn(`Furniture ${furnitureId} not found for rotation update.`);
    return false;
    // End
  }
  // Add 09/11/2025
  /**
   * Di chuyển opening từ room cũ sang room mới hoặc standalone
   * @param openingId - ID của opening cần di chuyển
   * @param newRoomId - ID của room mới (null nếu chuyển thành standalone)
   * @param oldRoomId - ID của room cũ (null nếu từ standalone)
   * @returns true nếu di chuyển thành công
   */
  public moveOpeningBetweenRooms(
    openingId: string,
    newRoomId: string | null,
    oldRoomId: string | null
  ): boolean {
    let opening: any = null;

    // Tìm và xóa opening khỏi vị trí cũ
    if (oldRoomId) {
      // Tìm trong room cũ
      const oldRoom = this.getRoomById(oldRoomId);
      if (oldRoom) {
        const index = oldRoom.furniture.findIndex((o) => o.id === openingId);
        if (index !== -1) {
          opening = oldRoom.furniture[index];
          oldRoom.furniture.splice(index, 1);
          console.log(`Opening ${openingId} removed from room ${oldRoomId}`);
        }
      }
    } else {
      // Tìm trong standalone openings
      const index = this.openings.findIndex((o) => o.id === openingId);
      if (index !== -1) {
        opening = this.openings[index];
        this.openings.splice(index, 1);
        console.log(`Opening ${openingId} removed from standalone openings`);
      }
    }

    if (!opening) {
      console.warn(`Opening ${openingId} not found`);
      return false;
    }

    // Thêm opening vào vị trí mới
    if (newRoomId) {
      // Thêm vào room mới
      const newRoom = this.getRoomById(newRoomId);
      if (newRoom) {
        newRoom.furniture.push(opening);
        console.log(`Opening ${openingId} added to room ${newRoomId}`);
        return true;
      } else {
        console.warn(`Room ${newRoomId} not found`);
        // Rollback: thêm lại vào vị trí cũ
        if (oldRoomId) {
          const oldRoom = this.getRoomById(oldRoomId);
          if (oldRoom) oldRoom.furniture.push(opening);
        } else {
          this.openings.push(opening);
        }
        return false;
      }
    } else {
      // Thêm vào standalone openings
      this.openings.push(opening);
      console.log(`Opening ${openingId} moved to standalone openings`);
      return true;
    }
  }
  // End of Add 09/11/2025

  // ========== ENTITIES COLLECTION HELPER METHODS ==========

  /**
   * Get all room entities from entities collection
   */
  getRoomEntities(): RoomEntity[] {
    return (this.entities.getByCategory(Category.ROOM) as RoomEntity[]) || [];
  }

  /**
   * Get all wall entities from entities collection
   */
  getWallEntities(): WallEntity[] {
    const structureEntities =
      this.entities.getByCategory(Category.STRUCTURE) || [];
    return structureEntities.filter(
      (e): e is WallEntity => e instanceof WallEntity
    );
  }

  /**
   * Get all entities by category
   */
  getEntitiesByCategory(category: Category): IEntity[] {
    return this.entities.getByCategory(category) || [];
  }

  /**
   * Add entity to collection
   */
  addEntity(entity: IEntity): void {
    this.entities.add(entity);
  }

  /**
   * Remove entity from collection
   */
  removeEntity(entity: IEntity): void {
    this.entities.remove(entity);
  }

  /**
   * Get entity by identifier
   */
  getEntityByIdentifier(identifier: string): IEntity | undefined {
    return this.entities.getByIdentifier(identifier);
  }

  /**
   * Clear all entities
   */
  clearEntities(): void {
    this.entities.clear();
  }

  // ========== ROOM CREATION FROM PAYLOAD ==========

  /**
   * Add room from payload (xử lý cả flow mới và flow cũ)
   * @param roomEntity - RoomEntity từ flow mới (optional, ưu tiên)
   * @param rawRoomData - RawRoomData từ flow cũ (optional, fallback)
   * @returns Object chứa roomEntity và room đã được add
   */
  addRoomFromPayload(
    roomEntity?: RoomEntity,
    rawRoomData?: RawRoomData
  ): { roomEntity?: RoomEntity; room?: Room } {
    const result: { roomEntity?: RoomEntity; room?: Room } = {};

    // ƯU TIÊN: Flow mới với RoomEntity
    if (roomEntity) {
      console.log('[FLOORPLAN] Adding RoomEntity to entities:', {
        identifier: roomEntity.identifier,
        id: roomEntity.id,
        category: roomEntity.category,
        name: roomEntity.name,
        backgroundColor: roomEntity.backgroundColor,
        wallColor: roomEntity.wallColor,
        imagePath: roomEntity.imagePath,
        hasAttributes: !!roomEntity.attributes,
        attributesKeys: Object.keys(roomEntity.attributes || {}),
        attributes: { ...roomEntity.attributes }, // Log toàn bộ attributes
      });
      
      this.entities.add(roomEntity);
      result.roomEntity = roomEntity;
      
      // Kiểm tra RoomEntity sau khi add vào entities
      const addedRoomEntity = this.entities.getByIdentifier(roomEntity.identifier) as RoomEntity;
      if (addedRoomEntity) {
        console.log('[FLOORPLAN] ✅ RoomEntity added successfully:', {
          identifier: addedRoomEntity.identifier,
          id: addedRoomEntity.id,
          category: addedRoomEntity.category,
          name: addedRoomEntity.name,
          backgroundColor: addedRoomEntity.backgroundColor,
          wallColor: addedRoomEntity.wallColor,
          imagePath: addedRoomEntity.imagePath,
          hasAttributes: !!addedRoomEntity.attributes,
          attributesKeys: Object.keys(addedRoomEntity.attributes || {}),
          attributes: { ...addedRoomEntity.attributes }, // Log toàn bộ attributes để kiểm tra
        });
        
        // So sánh format trước và sau khi add để đảm bảo không mất dữ liệu
        const beforeAdd = {
          id: roomEntity.id,
          identifier: roomEntity.identifier,
          category: roomEntity.category,
          name: roomEntity.name,
          backgroundColor: roomEntity.backgroundColor,
          wallColor: roomEntity.wallColor,
          imagePath: roomEntity.imagePath,
          attributes: { ...roomEntity.attributes },
        };
        
        const afterAdd = {
          id: addedRoomEntity.id,
          identifier: addedRoomEntity.identifier,
          category: addedRoomEntity.category,
          name: addedRoomEntity.name,
          backgroundColor: addedRoomEntity.backgroundColor,
          wallColor: addedRoomEntity.wallColor,
          imagePath: addedRoomEntity.imagePath,
          attributes: { ...addedRoomEntity.attributes },
        };
        
        const formatPreserved = JSON.stringify(beforeAdd) === JSON.stringify(afterAdd);
        if (!formatPreserved) {
          console.warn('[FLOORPLAN] ⚠️ Format changed after adding to entities!', {
            before: beforeAdd,
            after: afterAdd,
          });
        } else {
          console.log('[FLOORPLAN] ✅ Format preserved after adding to entities');
        }
      } else {
        console.warn('[FLOORPLAN] ⚠️ RoomEntity not found in entities after adding!');
      }

      // VẪN TẠO Room (flow cũ) để backward compatibility nếu có rawRoomData
      if (rawRoomData) {
        const newRoom = new Room(rawRoomData, 0);
        this.rooms.push(newRoom);
        result.room = newRoom;
      }
    }
    // FALLBACK: Flow cũ với rawRoomData
    else if (rawRoomData) {
      const newRoom = new Room(rawRoomData, 0);
      this.rooms.push(newRoom);
      result.room = newRoom;
    }

    return result;
  }

  /**
   * Duplicate RoomEntity (flow mới)
   * @param roomEntity - RoomEntity cần duplicate
   * @param offset - Offset để di chuyển room duplicate
   * @returns RoomEntity mới đã được duplicate (trả về null để tương thích với duplicateRoom)
   */
  private duplicateRoomEntity(roomEntity: RoomEntity, offset?: Delta): Room | null {
    console.log('[FLOORPLAN] Duplicating RoomEntity:', {
      identifier: roomEntity.identifier,
      id: roomEntity.id,
      name: roomEntity.name,
      attributes: roomEntity.attributes,
    });

    // Tạo offset mặc định nếu không được cung cấp - offset 0.5 meter (50 cm)
    const defaultOffset = { x: 0.5, y: 0.5, z: 0 };
    const offsetValue = offset || defaultOffset;

    // Tạo polygon mới với offset
    const offsetPolygon = roomEntity.polygon.map((p) => ({
      x: p.x + offsetValue.x,
      y: p.y + offsetValue.y,
    }));

    // Tạo RoomEntity mới
    const duplicatedRoomEntity = new RoomEntity();
    
    // Tạo RoomItem từ attributes gốc để setEntityByItem
    const roomItem: RoomItem = {
      id: roomEntity.attributes?.id || roomEntity.id,
      key: roomEntity.attributes?.key || '',
      category: Category.ROOM,
      name_en: roomEntity.attributes?.name_en || roomEntity.name,
      name_ja: roomEntity.attributes?.name_ja || roomEntity.name,
      background_color: roomEntity.attributes?.background_color || roomEntity.backgroundColor,
      wall_color: roomEntity.attributes?.wall_color || roomEntity.wallColor,
      file_url: roomEntity.attributes?.file_url || roomEntity.imagePath,
    };
    
    console.log('[FLOORPLAN] RoomItem for duplicate:', roomItem);
    
    // Set entity by item - điều này sẽ tạo identifier mới và lưu tất cả attributes
    duplicatedRoomEntity.setEntityByItem(roomItem);
    
    // Sau khi setEntityByItem, cập nhật lại attributes.identifier với identifier mới
    if (duplicatedRoomEntity.attributes) {
      duplicatedRoomEntity.attributes.identifier = duplicatedRoomEntity.identifier;
    }
    
    // Set polygon với offset (preserveTransform = false để tạo transform mới)
    duplicatedRoomEntity.setPolygon(offsetPolygon, false);
    
    // Update transform để offset
    const currentTransform = roomEntity.transform;
    const offsetTransform = new THREE.Matrix4().copy(currentTransform);
    offsetTransform.setPosition(
      currentTransform.elements[12] + offsetValue.x,
      currentTransform.elements[13],
      currentTransform.elements[14] + offsetValue.y
    );
    duplicatedRoomEntity.transform = offsetTransform;
    
    // Thêm vào FloorPlan entities
    this.entities.add(duplicatedRoomEntity);
    
    // Thêm vào RoomHandler và render
    const roomHandler = RoomHandler.getInstance();
    roomHandler.addEntity(duplicatedRoomEntity);
    roomHandler.render(duplicatedRoomEntity);
    
    console.log('[FLOORPLAN] ✅ RoomEntity duplicated successfully:', {
      originalIdentifier: roomEntity.identifier,
      duplicatedIdentifier: duplicatedRoomEntity.identifier,
      name: duplicatedRoomEntity.name,
      attributes: duplicatedRoomEntity.attributes,
    });
    
    // Trả về null vì method này trả về Room | null, nhưng RoomEntity không phải Room
    // Trong trường hợp này, việc duplicate đã hoàn thành, chỉ cần return null
    return null;
  }
}

// Re-export Room for external use
export { Room } from './Room';
