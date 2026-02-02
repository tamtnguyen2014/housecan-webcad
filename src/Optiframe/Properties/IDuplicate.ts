/**
 * Service xử lý duplicate (nhân đôi) phòng trong hệ thống CAD
 */

import { RoomEntity, WallEntity } from '../Entity';
import { RoomItem, Category } from '../../Services';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { EntityCollection } from '../Entity/EntityCollection';
import Konva from 'konva';
import * as THREE from 'three';

export interface IDuplicate {
  duplicateJsonRoom(
    roomId: string,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    eventBus: EventBus,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): {
    oldRoom: RoomEntity;
    newRoom: RoomEntity;
    outputItem: {
      case: 'case1';
      oldRoom: NewFormatItem;
      newRoom: NewFormatItem;
      relationship: {
        type: 'duplicated';
        parentId: string;
        childId: string;
      };
    };
  } | null;

  duplicateRoom(
    roomId: string,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): RoomEntity | null;

  duplicateRoomEntity(
    roomEntity: RoomEntity,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): RoomEntity | null;
}

export class RoomDuplicateService implements IDuplicate {
  /**
   * Create duplicated room entity without adding to collection or rendering
   */
  public createDuplicateRoomEntity(
    roomEntity: RoomEntity
  ): RoomEntity | null {
    try {
      const duplicatedRoomEntity = new RoomEntity();

      // Tạo RoomItem từ attributes gốc
      const roomItem: RoomItem = {
        id: roomEntity.attributes?.id || roomEntity.id,
        key: roomEntity.attributes?.key || roomEntity.attributes?.key || '',
        category: Category.ROOM,
        name_en: roomEntity.attributes?.name_en || roomEntity.name,
        name_ja: roomEntity.attributes?.name_ja || roomEntity.name,
        background_color:
          roomEntity.attributes?.background_color || roomEntity.backgroundColor || '#E8E8E8',
        wall_color: roomEntity.attributes?.wall_color || roomEntity.wallColor || '#B4B4B4',
        file_url: roomEntity.attributes?.file_url || roomEntity.imagePath || '',
      };

      duplicatedRoomEntity.setEntityByItem(roomItem);

      // Deep copy attributes từ phòng gốc
      if (roomEntity.attributes) {
        duplicatedRoomEntity.attributes = JSON.parse(JSON.stringify(roomEntity.attributes));
        duplicatedRoomEntity.attributes.identifier = duplicatedRoomEntity.identifier;
        duplicatedRoomEntity.attributes.id = duplicatedRoomEntity.id;
        if (!duplicatedRoomEntity.attributes.key) {
          duplicatedRoomEntity.attributes.key = roomItem.key;
        }
        if (!duplicatedRoomEntity.attributes.name_en) {
          duplicatedRoomEntity.attributes.name_en = roomItem.name_en;
        }
        if (!duplicatedRoomEntity.attributes.name_ja) {
          duplicatedRoomEntity.attributes.name_ja = roomItem.name_ja;
        }
        if (!duplicatedRoomEntity.attributes.wall_color) {
          duplicatedRoomEntity.attributes.wall_color = roomItem.wall_color;
        }
        if (!duplicatedRoomEntity.attributes.file_url) {
          duplicatedRoomEntity.attributes.file_url = roomItem.file_url;
        }
      } else {
        duplicatedRoomEntity.attributes = {
          identifier: duplicatedRoomEntity.identifier,
          id: duplicatedRoomEntity.id,
          key: roomItem.key,
          name_en: roomItem.name_en,
          name_ja: roomItem.name_ja,
          wall_color: roomItem.wall_color,
          file_url: roomItem.file_url,
        };
      }

      // Copy polygon, transform, center (giữ nguyên tất cả điểm polygon)
      duplicatedRoomEntity.polygon = roomEntity.polygon.map(point => ({ ...point }));
      duplicatedRoomEntity.transform = new THREE.Matrix4().copy(roomEntity.transform);
      duplicatedRoomEntity.center = { ...roomEntity.center };

      // Lưu quan hệ với phòng gốc
      if (!duplicatedRoomEntity.attributes) {
        duplicatedRoomEntity.attributes = {};
      }
      duplicatedRoomEntity.attributes.sourceRoomId = roomEntity.identifier;
      duplicatedRoomEntity.attributes.duplicatedFromId = roomEntity.identifier;
      duplicatedRoomEntity.attributes.originalRoomIdentifier = roomEntity.identifier;

      // Copy các properties khác
      duplicatedRoomEntity.areaSquareMeters = roomEntity.areaSquareMeters;
      duplicatedRoomEntity.status = roomEntity.status;
      duplicatedRoomEntity.story = roomEntity.story;
      duplicatedRoomEntity.scale = roomEntity.scale;
      duplicatedRoomEntity.rotation = roomEntity.rotation;
      duplicatedRoomEntity.wallColor = roomEntity.attributes?.wall_color || roomEntity.wallColor || '#B4B4B4';
      duplicatedRoomEntity.imagePath = roomEntity.attributes?.file_url || roomEntity.imagePath || '';

      if (duplicatedRoomEntity.attributes) {
        if (!duplicatedRoomEntity.attributes.wall_color) {
          duplicatedRoomEntity.attributes.wall_color = duplicatedRoomEntity.wallColor;
        }
        duplicatedRoomEntity.attributes.file_url = duplicatedRoomEntity.imagePath;
      }

      // Copy walls từ phòng gốc để giữ nguyên hình dạng polygon (bao gồm phần indent/hở)
      const originalWalls = roomEntity.entities.getTypes<WallEntity>(WallEntity) || [];
      if (originalWalls.length > 0) {
        originalWalls.forEach((originalWall) => {
          if (originalWall.parentIdentifier === roomEntity.identifier) {
            const duplicatedWall = new WallEntity();
            duplicatedWall.wallType = originalWall.wallType;
            duplicatedWall.startPoint = { ...originalWall.startPoint };
            duplicatedWall.endPoint = { ...originalWall.endPoint };
            duplicatedWall.center = { ...originalWall.center };
            duplicatedWall.length = originalWall.length;
            duplicatedWall.thickness = originalWall.thickness;
            duplicatedWall.color = originalWall.color;
            duplicatedWall.scale = originalWall.scale;
            duplicatedWall.transform = new THREE.Matrix4().copy(originalWall.transform);
            duplicatedWall.rotation = originalWall.rotation;
            duplicatedWall.nodeRadius = originalWall.nodeRadius;
            duplicatedWall.height = originalWall.height;
            duplicatedWall.parentIdentifier = duplicatedRoomEntity.identifier;
            duplicatedWall.parent = duplicatedRoomEntity;
            duplicatedRoomEntity.entities.add(duplicatedWall);
          }
        });
      } else {
        duplicatedRoomEntity.addExternalWalls();
      }

      return duplicatedRoomEntity;
    } catch (error) {
      console.error('[RoomDuplicateService] Error creating duplicating room entity:', error);
      return null;
    }
  }

  /**
   * Duplicate RoomEntity từ phòng gốc
   * Copy đầy đủ attributes, polygon, walls để giữ nguyên hình dạng (bao gồm phần indent/hở)
   */
  public duplicateRoomEntity(
    roomEntity: RoomEntity,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): RoomEntity | null {
    const duplicatedRoomEntity = this.createDuplicateRoomEntity(roomEntity);

    if (!duplicatedRoomEntity) return null;

    entities.add(duplicatedRoomEntity);

    // Render phòng duplicate
    renderCallback(duplicatedRoomEntity);

    if (duplicatedRoomEntity.group) {
      duplicatedRoomEntity.render(scale, true);
      setupEventHandlers(duplicatedRoomEntity.group, duplicatedRoomEntity);
      konvaLayer?.batchDraw();
    } else {
      console.warn('[RoomDuplicateService] Duplicated room group is null after render');
    }

    if (floorPlan) {
      floorPlan.entities.add(duplicatedRoomEntity);
    }

    return duplicatedRoomEntity;
  }

  public createDuplicateJsonRoom(
    room: RoomEntity
  ): RoomEntity | null {
    if (!room.isScanData) {
      console.warn('[RoomDuplicateService] Cannot duplicate: room is not JSON room (isScanData=false)', room.identifier);
      return null;
    }

    const duplicatedRoom = this.createDuplicateRoomEntity(room);
    if (!duplicatedRoom) {
      return null;
    }

    duplicatedRoom.isScanData = false;

    if (!duplicatedRoom.attributes) {
      duplicatedRoom.attributes = {};
    }
    duplicatedRoom.attributes.parentRoomId = room.identifier;
    duplicatedRoom.attributes.isDuplicatedFrom = room.identifier;
    duplicatedRoom.attributes.sourceRoomId = room.identifier;
    duplicatedRoom.attributes.duplicatedFromId = room.identifier;
    duplicatedRoom.attributes.originalRoomIdentifier = room.identifier;
    duplicatedRoom.attributes.duplicateCase = 'case1';

    // Update calculated data
    duplicatedRoom.updateCalculatedData();

    if (duplicatedRoom.attributes?.background_color) {
      duplicatedRoom.backgroundColor = duplicatedRoom.attributes.background_color;
    } else if (room.backgroundColor) {
      duplicatedRoom.backgroundColor = room.backgroundColor;
      if (duplicatedRoom.attributes) {
        duplicatedRoom.attributes.background_color = room.backgroundColor;
      }
    }

    return duplicatedRoom;
  }

  /**
   * Case1: Duplicate JSON room (isScanData=true) và tạo output item
   */
  public duplicateJsonRoom(
    roomId: string,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    eventBus: EventBus,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): {
    oldRoom: RoomEntity;
    newRoom: RoomEntity;
    outputItem: {
      case: 'case1';
      oldRoom: NewFormatItem;
      newRoom: NewFormatItem;
      relationship: {
        type: 'duplicated';
        parentId: string;
        childId: string;
      };
    };
  } | null {
    const room = entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomDuplicateService] Cannot duplicate: room not found', roomId);
      return null;
    }

    const duplicatedRoom = this.createDuplicateJsonRoom(room);
    if (!duplicatedRoom) {
      return null;
    }

    // Add to system
    entities.add(duplicatedRoom);
    if (floorPlan) {
      floorPlan.entities.add(duplicatedRoom);
    }

    // Render logic
    duplicatedRoom.render(scale, true);
    renderCallback(duplicatedRoom);

    if (duplicatedRoom.group) {
      duplicatedRoom.group.destroyChildren();
      // Background color was already set in createDuplicateJsonRoom
      duplicatedRoom.render(scale, true);
      setupEventHandlers(duplicatedRoom.group, duplicatedRoom);
      konvaLayer?.batchDraw();
    }

    // Tạo output item
    const oldRoomItem = convertEntityToJson(room);
    const newRoomItem = convertEntityToJson(duplicatedRoom);

    if (!oldRoomItem || !newRoomItem) {
      console.warn('[RoomDuplicateService] Cannot convert rooms to output format');
      return null;
    }

    const outputItem = {
      case: 'case1' as const,
      oldRoom: oldRoomItem,
      newRoom: newRoomItem,
      relationship: {
        type: 'duplicated' as const,
        parentId: room.identifier,
        childId: duplicatedRoom.identifier,
      },
    };

    eventBus?.emit('room-duplicated-output', {
      case: 'case1',
      oldRoomId: room.identifier,
      newRoomId: duplicatedRoom.identifier,
      outputItem,
      timestamp: Date.now(),
    });

    // Emit event với format nhất quán cho merge cases (gộp tất cả cases vào 1 event)
    if (oldRoomItem && newRoomItem) {
      eventBus?.emit('room-merged', {
        case: 'case1', // Duplicate JSON room
        roomData: newRoomItem, // Phòng mới được tạo từ duplicate
        oldRoomData: [oldRoomItem], // Array chứa 1 phòng cũ
      });
    }

    console.log('[RoomDuplicateService] Case1 - Duplicated JSON room:', {
      oldRoom: {
        roomId: room.identifier,
        roomName: room.name,
        center: room.center,
        backgroundColor: room.backgroundColor,
        displayPolygonPoints: room.polygon?.length || 0,
        floors: room.story ? parseInt(room.story) : 1,
        isScanData: room.isScanData,
      },
      newRoom: {
        roomId: duplicatedRoom.identifier,
        roomName: duplicatedRoom.name,
        center: duplicatedRoom.center,
        backgroundColor: duplicatedRoom.backgroundColor,
        displayPolygonPoints: duplicatedRoom.polygon?.length || 0,
        floors: duplicatedRoom.story ? parseInt(duplicatedRoom.story) : 1,
        isScanData: duplicatedRoom.isScanData,
      },
      outputItem,
    });

    return {
      oldRoom: room,
      newRoom: duplicatedRoom,
      outputItem,
    };
  }

  public createDuplicateRoom(
    room: RoomEntity
  ): RoomEntity | null {
    const duplicatedRoom = this.createDuplicateRoomEntity(room);
    if (!duplicatedRoom) {
      return null;
    }

    duplicatedRoom.isScanData = room.isScanData;

    if (!duplicatedRoom.attributes) {
      duplicatedRoom.attributes = {};
    }
    duplicatedRoom.attributes.parentRoomId = room.identifier;
    duplicatedRoom.attributes.isDuplicatedFrom = room.identifier;
    duplicatedRoom.attributes.sourceRoomId = room.identifier;
    duplicatedRoom.attributes.duplicatedFromId = room.identifier;
    duplicatedRoom.attributes.originalRoomIdentifier = room.identifier;

    // Giữ nguyên màu từ phòng gốc
    if (duplicatedRoom.attributes.background_color) {
      duplicatedRoom.backgroundColor = duplicatedRoom.attributes.background_color;
    } else if (room.backgroundColor) {
      duplicatedRoom.backgroundColor = room.backgroundColor;
      duplicatedRoom.attributes.background_color = room.backgroundColor;
    } else if (room.attributes?.background_color) {
      duplicatedRoom.backgroundColor = room.attributes.background_color;
      duplicatedRoom.attributes.background_color = room.attributes.background_color;
    }

    // Cập nhật các dữ liệu tính toán sau khi duplicate
    duplicatedRoom.updateCalculatedData();

    return duplicatedRoom;
  }

  /**
   * Duplicate bất kỳ phòng nào (JSON và non-JSON)
   */
  public duplicateRoom(
    roomId: string,
    entities: EntityCollection<RoomEntity>,
    scale: number,
    renderCallback: (room: RoomEntity) => void,
    setupEventHandlers: (group: Konva.Group, room: RoomEntity) => void,
    konvaLayer: Konva.Layer | null,
    floorPlan?: any
  ): RoomEntity | null {
    const room = entities.getByIdentifier(roomId) as RoomEntity;
    if (!room) {
      console.warn('[RoomDuplicateService] Cannot duplicate: room not found', roomId);
      return null;
    }

    const duplicatedRoom = this.createDuplicateRoom(room);
    if (!duplicatedRoom) {
      return null;
    }

    entities.add(duplicatedRoom);
    // if floorPlan is passed, add to it
    if (floorPlan) {
      floorPlan.entities.add(duplicatedRoom);
    }

    duplicatedRoom.render(scale, true);
    renderCallback(duplicatedRoom);

    if (duplicatedRoom.group) {
      duplicatedRoom.group.destroyChildren();
      duplicatedRoom.render(scale, true);
      setupEventHandlers(duplicatedRoom.group, duplicatedRoom);
      konvaLayer?.batchDraw();
    }

    return duplicatedRoom;
  }
}

export const roomDuplicateService = new RoomDuplicateService();
