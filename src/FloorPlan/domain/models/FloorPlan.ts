// src/modules/FloorPlan/models/FloorPlan.ts
import { Room } from './Room';
import * as THREE from 'three';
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
import { MathUtils as OptiMathUtils } from '../../../Optiframe/Utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { Category } from '../../../Services/DataTypes/Category';
import { RoomItem, getLocalImageUrl } from '../../../Services';

// Add by Long
import { ShapeData } from '../../../Optiframe/Types/ShapeTypes';
import { WallData } from './RoomElements';
// End add
// Flow mới: Entities collection
import { EntityCollection } from '../../../Optiframe/Entity/EntityCollection';
import { IEntity } from '../../../Optiframe/Interfaces/IEntity';
import { RoomEntity } from '../../../Optiframe/Entity/RoomEntity';
import { WallEntity } from '../../../Optiframe/Entity/WallEntity';
import { BaseEntity } from '../../../Optiframe/Entity/BaseEntity';
import { type FurnitureData } from '../../types/Data';
import { RoomHandler } from '../../../Optiframe/Handler/RoomHandler';
import { FloorContainerHandler } from '../../../Optiframe/Handler/FloorContainerHandler';
import { FloorContainerEntity } from '../../../Optiframe/Entity/FloorContainerEntity';
import { convertEntityToJson } from '../../../Optiframe/Utils/TypeUtils';
import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  WindowHandler,
  VentilationEquipmentHandler,
  ElectricalHandler,
  ObjectHandler,
  StructureHandler,
} from '../../../Optiframe/Handler';
import {
  FittingEntity,
  WindowEntity,
  StairEntity,
  EquipmentEntity,
  ElectricalEntity,
  VentilationEquipmentEntity,
  ObjectEntity,
  StructureEntity,
} from '../../../Optiframe/Entity';
export class FloorPlan {
  //rooms: Room[]; // Flow cũ (giữ để backward compatibility)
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
    //this.rooms = [];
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
  static fromJson(items: NewFormatItem[]): FloorPlan {
    const plan = new FloorPlan();

    // FloorContainer sẽ được tạo riêng khi cần (không tạo mặc định)
    // Sử dụng FloorPlanViewer.createFloorContainerIfNeeded() để tạo khi cần

    const roomItems: { [roomId: string]: NewFormatItem[] } = {};
    const standaloneItems: NewFormatItem[] = [];
    const roomHandler = RoomHandler.getInstance();
    const fittingHandler = FittingHandler.getInstance();
    const stairHandler = StairHandler.getInstance();
    const equipmentHandler = EquipmentHandler.getInstance();
    const windowHandler = WindowHandler.getInstance();
    const ventilationEquipmentHandler =
      VentilationEquipmentHandler.getInstance();
    const electricalHandler = ElectricalHandler.getInstance();
    const objectHandler = ObjectHandler.getInstance();
    const structureHandler = StructureHandler.getInstance();

    items.forEach((item) => {
      if (item.annotation) {
        switch (item.annotation.item_type) {
          case Category.ROOM:
            const roomEntity = new RoomEntity();
            roomEntity.setEntityByItem(item);
            plan.entities.add(roomEntity);
            roomHandler.addEntity(roomEntity);
            // FloorContainer sẽ được tạo riêng khi cần, không add vào đây
            break;
          default:
            const roomId = item.project_room_id?.toString();
            if (roomId != undefined) {
              if (!roomItems[roomId]) {
                roomItems[roomId] = [];
              }
              roomItems[roomId].push(item);
            } else {
              standaloneItems.push(item);
            }
            break;
        }
      }
    });

    Object.entries(roomItems).forEach(([roomId, items]) => {
      const roomIdNumber = +roomId;
      const roomEntity = plan.entities.getById(roomIdNumber) as RoomEntity;
      if (roomEntity) {
        roomEntity.addItems(items);
        roomEntity.entities.forEach((entity) => {
          plan.entities.add(entity);
          // FloorContainer sẽ được tạo riêng khi cần, không add vào đây
        });
      }
    });

    // Process standalone items (items without project_room_id)
    standaloneItems.forEach((item) => {
      plan.processStandaloneItem(item, plan);
    });

    // FloorContainer sẽ được tạo riêng khi cần thông qua FloorPlanViewer.createFloorContainerIfNeeded()

    return plan;
  }

  /**
   * Process standalone item (item without project_room_id)
   * Create appropriate entity based on item_type
   * Note: FloorContainer sẽ được tạo riêng khi cần, không add vào đây
   */
  private processStandaloneItem(
    item: NewFormatItem,
    floorPlan: FloorPlan
  ): void {
    if (!item.annotation || !item.annotation.item_type) {
      console.warn(
        '[FloorPlan.processStandaloneItem] Item missing annotation or item_type:',
        item
      );
      return;
    }

    const itemType = item.annotation.item_type;
    let entity: BaseEntity | null = null;

    switch (itemType) {
      case Category.WALL:
        // Walls are typically part of rooms, standalone walls are rare
        console.warn(
          '[FloorPlan.processStandaloneItem] Standalone wall detected, skipping:',
          item.id
        );
        break;

      case Category.FITTING:
      case Category.DOOR:
      case Category.OPENING:
        entity = this.createFittingEntity(item);
        break;

      case Category.WINDOW:
        entity = this.createWindowEntity(item);
        break;

      case Category.STAIR:
        entity = this.createStairEntity(item);
        break;

      case Category.EQUIPMENT:
        entity = this.createEquipmentEntity(item);
        break;

      case Category.ELECTRICAL:
        entity = this.createElectricalEntity(item);
        break;

      case Category.VENTILATION_EQUIPMENT:
        entity = this.createVentilationEquipmentEntity(item);
        break;

      case Category.OBJECT:
        entity = this.createObjectEntity(item);
        break;

      case Category.STRUCTURE:
        entity = this.createStructureEntity(item);
        break;

      default:
        console.warn(
          `[FloorPlan.processStandaloneItem] Unknown item_type: ${itemType}`,
          item
        );
        break;
    }

    if (entity) {
      floorPlan.entities.add(entity);
      // FloorContainer chỉ chứa room entities, không add các entities khác vào đây

      // Add to appropriate handler
      const handler = this.getHandlerForCategory(itemType);
      if (handler) {
        handler.addEntity(entity);
      }
    }
  }

  /**
   * Get handler for category
   */
  private getHandlerForCategory(category: string): any {
    switch (category) {
      case Category.FITTING:
      case Category.DOOR:
      case Category.OPENING:
        return FittingHandler.getInstance();
      case Category.WINDOW:
        return WindowHandler.getInstance();
      case Category.STAIR:
        return StairHandler.getInstance();
      case Category.EQUIPMENT:
        return EquipmentHandler.getInstance();
      case Category.ELECTRICAL:
        return ElectricalHandler.getInstance();
      case Category.VENTILATION_EQUIPMENT:
        return VentilationEquipmentHandler.getInstance();
      case Category.OBJECT:
        return ObjectHandler.getInstance();
      case Category.STRUCTURE:
        return StructureHandler.getInstance();
      default:
        return null;
    }
  }

  /**
   * Create FittingEntity from NewFormatItem
   */
  private createFittingEntity(item: NewFormatItem): FittingEntity {
    const entity = new FittingEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.FITTING;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Fitting';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10043;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.FITTING) ||
      '/Icon/master_icon/fittings/10043_fitting.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create WindowEntity from NewFormatItem
   */
  private createWindowEntity(item: NewFormatItem): WindowEntity {
    const entity = new WindowEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.WINDOW;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Window';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 200;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 300;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10043;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.WINDOW) ||
      '/Icon/master_icon/windows/10043_window.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create StairEntity from NewFormatItem
   */
  private createStairEntity(item: NewFormatItem): StairEntity {
    const entity = new StairEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.STAIR;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Stair';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10025;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.STAIR) ||
      '/Icon/Stair_SVG/10025_stair.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create EquipmentEntity from NewFormatItem
   */
  private createEquipmentEntity(item: NewFormatItem): EquipmentEntity {
    const entity = new EquipmentEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.EQUIPMENT;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Equipment';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10060;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.EQUIPMENT) ||
      '/Icon/master_icon/equipment/10060_equipment.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create ElectricalEntity from NewFormatItem
   */
  private createElectricalEntity(item: NewFormatItem): ElectricalEntity {
    const entity = new ElectricalEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.ELECTRICAL;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Electrical';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10080;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.ELECTRICAL) ||
      '/Icon/master_icon/electrical/10080_electrical.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create VentilationEquipmentEntity from NewFormatItem
   */
  private createVentilationEquipmentEntity(
    item: NewFormatItem
  ): VentilationEquipmentEntity {
    const entity = new VentilationEquipmentEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.VENTILATION_EQUIPMENT;
    entity.id = item.id;
    entity.name =
      item.annotation.sections?.[0]?.label || 'Ventilation Equipment';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10070;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.VENTILATION_EQUIPMENT) ||
      '/Icon/master_icon/ventilation/10070_ventilation.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create ObjectEntity from NewFormatItem
   */
  private createObjectEntity(item: NewFormatItem): ObjectEntity {
    const entity = new ObjectEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.OBJECT;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Object';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10090;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.OBJECT) ||
      '/Icon/master_icon/objects/10090_object.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
  }

  /**
   * Create StructureEntity from NewFormatItem
   */
  private createStructureEntity(item: NewFormatItem): StructureEntity {
    const entity = new StructureEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.STRUCTURE;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Structure';
    entity.width = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[0]
      : 0;
    entity.height = item.annotation.dimensions
      ? 100 * item.annotation.dimensions[1]
      : 0;
    entity.rotation =
      (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
      Math.PI;
    entity.transform = transform;

    const categoryId = item.element_master_id ? item.element_master_id : 10100;
    entity.imagePath =
      getLocalImageUrl(categoryId, Category.STRUCTURE) ||
      '/Icon/master_icon/structure/10100_structure.svg';
    entity.center = {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };

    return entity;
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
      story: annotation.story || 0,
      parentIdentifier: (annotation.parentIdentifier as string) || undefined,
      transform: (annotation.transform as number[]) || [
        1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1,
      ],
      dimensions: (annotation.dimensions as number[]) || [0, 0, 0],
      meta: this.extractMetaData(item),
      spec_master_id: (annotation.parentIdentifier as string) || undefined,
    };
  }

  findRoomContainingPoint(pointX: number, pointY: number): RoomEntity | null {
    const rooms = this.getEntitiesByCategory(Category.ROOM) as RoomEntity[];
    for (const room of rooms) {
      const roomPolygon = room.polygon;
      const roomTransform = room.transform.toArray();
      const transformData = MathUtils.extractTransformData(roomTransform);
      const transformedPolygon = roomPolygon.map((p) => {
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
  ): RoomEntity | null {
    const roomA = this.getEntityByIdentifier(roomAId) as RoomEntity;
    const roomB = this.getEntityByIdentifier(roomBId) as RoomEntity;
    return roomA;
  }

  public deleteRoom(roomId: string): boolean {
    const roomEntity = this.getEntityByIdentifier(roomId) as RoomEntity;
    this.removeEntity(roomEntity);
    this.eventBus.emit('room-deleted', {
      identifier: roomId,
      name: roomEntity.name,
      timestamp: Date.now(),
      roomData: convertEntityToJson(roomEntity),
    });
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

    return false;
  }
  public removeWall(wallId: string): boolean {
    const wallEntity = this.getEntityByIdentifier(wallId) as WallEntity;
    this.removeEntity(wallEntity);
    this.eventBus.emit('wall-deleted', {
      identifier: wallId,
      name: wallEntity.name,
      timestamp: Date.now(),
      data: convertEntityToJson(wallEntity),
    });
    return true;
  }

  public addWall(wallId: string): boolean {
    const wallEntity = this.getEntityByIdentifier(wallId) as WallEntity;
    this.addEntity(wallEntity);
    this.eventBus.emit('wall-added', {
      identifier: wallId,
      name: wallEntity.name,
      timestamp: Date.now(),
      data: convertEntityToJson(wallEntity),
    });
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
        meta: opening.meta,
        spec_master_id: opening.spec_master_id,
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
      meta: stair.meta,
      spec_master_id: stair.spec_master_id,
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
      meta: pillar.meta,
      spec_master_id: pillar.spec_master_id,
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
      meta: wall.meta,
      spec_master_id: wall.spec_master_id,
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
    
    return flattenedData;
  }
  public bringtofont(roomId: string): boolean {
    const roomIndex = this.getEntityIndexByIdentifier(roomId);

    if (roomIndex === -1) {
      return false;
    }

    // Nếu room đã ở cuối danh sách (trên cùng) thì không cần làm gì
    if (roomIndex === this.entities.getLength() - 1) {
      return true;
    }

    const room = this.getEntityByIdentifier(roomId) as RoomEntity;
    // Di chuyển room đến cuối mảng (lên trên cùng trong z-order)
    // Remove room từ vị trí hiện tại
    this.removeEntity(room);
    // Thêm room vào cuối mảng
    this.addEntity(room);
    this.eventBus.emit('room-order-changed', {
      roomId,
      roomName: room.name,
      action: 'bring-to-front',
      newIndex: this.entities.getLength() - 1,
      timestamp: Date.now(),
      roomData: convertEntityToJson(room),
    });

    return true;
  }

  public sendtoback(roomId: string): boolean {
    const roomIndex = this.getEntityIndexByIdentifier(roomId);

    if (roomIndex === -1) {
      return false;
    }

    // Nếu room đã ở đầu danh sách (trên cùng) thì không cần làm gì
    if (roomIndex === this.entities.getLength() - 1) {
      return true;
    }

    const room = this.getEntityByIdentifier(roomId) as RoomEntity;
    // Di chuyển room đến đầu mảng
    // Remove room từ vị trí hiện tại
    this.removeEntity(room);
    // Thêm room vào đầu mảng
    this.entities.unshift(room);
    this.eventBus.emit('room-order-changed', {
      roomId,
      roomName: room.name,
      action: 'bring-to-front',
      newIndex: this.entities.getLength() - 1,
      timestamp: Date.now(),
      roomData: convertEntityToJson(room),
    });

    return true;
  }
  public bringForward(identifier: string): boolean {
    const index = this.getEntityIndexByIdentifier(identifier);

    // If not found or already at the top (end of array), do nothing
    if (
      index === -1 ||
      index === undefined ||
      index === this.entities.getLength() - 1
    ) {
      return false;
    }

    // Access the underlying items array to swap
    // Casting to 'any' to access 'items' since EntityCollection definition isn't fully visible,
    // but usually wraps an array named 'items' or similar.
    const items = (this.entities as any).items;

    if (items && Array.isArray(items)) {
      // Swap with the next item (index + 1)
      [items[index], items[index + 1]] = [items[index + 1], items[index]];

      const entity = this.getEntityByIdentifier(identifier);
      if (entity) {
        this.eventBus.emit('room-order-changed', {
          roomId: identifier,
          roomName: entity.name,
          action: 'bring-forward',
          newIndex: index + 1,
          timestamp: Date.now(),
          roomData: convertEntityToJson(entity),
        });
      }
      return true;
    }

    return false;
  }

  /**
   * Move entity down one layer (swap with the previous entity)
   */
  public sendBackward(identifier: string): boolean {
    const index = this.getEntityIndexByIdentifier(identifier);

    // If not found or already at the bottom (start of array), do nothing
    if (index === -1 || index === undefined || index === 0) {
      return false;
    }

    const items = (this.entities as any).items;

    if (items && Array.isArray(items)) {
      // Swap with the previous item (index - 1)
      [items[index], items[index - 1]] = [items[index - 1], items[index]];

      const entity = this.getEntityByIdentifier(identifier);
      if (entity) {
        this.eventBus.emit('room-order-changed', {
          roomId: identifier,
          roomName: entity.name,
          action: 'send-backward',
          newIndex: index - 1,
          timestamp: Date.now(),
          roomData: convertEntityToJson(entity),
        });
      }
      return true;
    }

    return false;
  }
  // Updated: 2025-11-21 - Removed currentPolygon parameter to prevent incorrect world coordinates from affecting original room
  // Updated: 2025-01-XX - Support both Room (flow cũ) and RoomEntity (flow mới)
  public duplicateRoom(roomId: string, offset?: Delta): RoomEntity | undefined {
    let roomEntity: RoomEntity | undefined = undefined;
    const roomEntities = this.getRoomEntities();
    roomEntity = roomEntities.find((re) => re.identifier === roomId);

    if (roomEntity) {
      return this.duplicateRoomEntity(roomEntity, offset);
    }
  }

  /**
   * Update room transform after drag operation
   * @param roomId - ID of the room to update
   * @param newTransform - New transform matrix (16-element array)
   */
  public updateRoomTransform(roomId: string, newTransform: number[]): boolean {
    const room = this.getEntityByIdentifier(roomId) as RoomEntity;

    if (!room) {
      return false;
    }

    room.transform.fromArray(newTransform);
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
    const roomEntities = this.getRoomEntities();
    const roomEntity = roomEntities.find((re) => re.identifier === roomId);
    if (roomEntity) {
      const newTransformMatrix = new THREE.Matrix4().fromArray(newTransform);
      roomEntity.setPolygon(
        newPolygon,
        true,
        roomEntity.transform,
        newTransformMatrix
      );

      if (newTransform && newTransform.length === 16) {
        const currentTransform = roomEntity.transform.toArray();
        const transformChanged = currentTransform.some(
          (val, i) => val !== newTransform[i]
        );
        if (transformChanged) {
          roomEntity.transform.fromArray(newTransform);
        }
      }
      return true;
    }

    return false;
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
      const room = this.getEntityByIdentifier(roomId);
      if (!room) {
        console.warn(`Room ${roomId} not found for opening rotation update.`);
        return false;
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
   * Helper function to handle rotation for ArchitecturalElement (stair, equipment, ventilation_equipment)
   */
  private rotateArchitecturalElement(
    element: ArchitecturalElement,
    furnitureId: string,
    furnitureType: string,
    rotation: number
  ): boolean {
    const beforeRotationRad = Math.atan2(
      element.transform.elements[8],
      element.transform.elements[10]
    );
    const beforeRotationDeg = (beforeRotationRad * 180) / Math.PI;

    if (typeof element.rotate === 'function') {
      element.rotate(rotation);
    } else if (element instanceof ArchitecturalElement) {
      ArchitecturalElement.prototype.rotate.call(element, rotation);
    } else {
      console.error(
        `[${furnitureType.toUpperCase()} ROTATE] Cannot call rotate() for ${furnitureId}`
      );
      return false;
    }

    const afterRotationRad = Math.atan2(
      element.transform.elements[8],
      element.transform.elements[10]
    );
    const afterRotationDeg = (afterRotationRad * 180) / Math.PI;
    const normalizedRotation = (((afterRotationDeg % 360) + 540) % 360) - 180;

    (element as any).rotateAngle = normalizedRotation;
    if (typeof (element as any).rotate !== 'function') {
      (element as any).rotate = normalizedRotation;
    }

    return true;
  }

  // public updateFurnitureRotation(
  //   roomId: string | null,
  //   furnitureId: string,
  //   furnitureType: string,
  //   rotation: number
  // ): boolean {
  //   // If roomId is provided, search in room's openings
  //   if (furnitureType === 'door') {
  //     console.log('[UPDATE FURNITURE ROTATION] furnitureType:', furnitureType);
  //     // Tìm trong standalone openings trước
  //     let opening = this.openings.find(
  //       (o) => o.id === furnitureId || (o as any).identifier === furnitureId
  //     );

  //     if (opening && opening instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         opening,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (furnitureType === 'stair') {
  //     const stair = this.stairs.find(
  //       (s) => s.id === furnitureId || s.identifier === furnitureId
  //     );
  //     if (stair) {
  //       return this.rotateArchitecturalElement(
  //         stair,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (furnitureType === 'bim') {
  //     const bim = this.bims.find(
  //       (b) => b.id === furnitureId || b.identifier === furnitureId
  //     );
  //     if (bim && bim instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         bim,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (furnitureType === 'pillar') {
  //     const pillar = this.pillars.find(
  //       (p) => p.id === furnitureId || p.identifier === furnitureId
  //     );
  //     if (pillar && pillar instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         pillar,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (furnitureType === 'wall') {
  //     const wall = this.walls.find(
  //       (w) => w.id === furnitureId || w.identifier === furnitureId
  //     );
  //     if (wall && wall instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         wall,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (
  //     furnitureType === 'window' ||
  //     furnitureType === 'door' ||
  //     furnitureType === 'opening'
  //   ) {
  //     // Tìm trong standalone openings
  //     let opening = this.openings.find(
  //       (o) => o.id === furnitureId || (o as any).identifier === furnitureId
  //     );

  //     // Nếu không tìm thấy và có roomId, tìm trong room openings
  //     if (!opening && roomId) {
  //       const room = this.getRoomById(roomId);
  //       if (room) {
  //         opening =
  //           room.doors.find(
  //             (d) =>
  //               d.id === furnitureId || (d as any).identifier === furnitureId
  //           ) ||
  //           room.windows.find(
  //             (w) =>
  //               w.id === furnitureId || (w as any).identifier === furnitureId
  //           ) ||
  //           room.openings.find(
  //             (o) =>
  //               o.id === furnitureId || (o as any).identifier === furnitureId
  //           );
  //       }
  //     }

  //     // Nếu vẫn không tìm thấy, tìm trong tất cả rooms
  //     if (!opening) {
  //       for (const room of this.rooms) {
  //         opening =
  //           room.doors.find(
  //             (d) =>
  //               d.id === furnitureId || (d as any).identifier === furnitureId
  //           ) ||
  //           room.windows.find(
  //             (w) =>
  //               w.id === furnitureId || (w as any).identifier === furnitureId
  //           ) ||
  //           room.openings.find(
  //             (o) =>
  //               o.id === furnitureId || (o as any).identifier === furnitureId
  //           );
  //         if (opening) break;
  //       }
  //     }

  //     if (opening && opening instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         opening,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   } else if (
  //     furnitureType === 'equipment' ||
  //     furnitureType === 'ventilation_equipment'
  //   ) {
  //     // Tìm trong entities collection theo category
  //     let equipment: any = null;

  //     // Tìm trong equipment category
  //     const equipmentEntities =
  //       this.entities.getByCategory(Category.EQUIPMENT) || [];
  //     equipment = equipmentEntities.find(
  //       (e: any) => e.id === furnitureId || e.identifier === furnitureId
  //     );

  //     // Nếu không tìm thấy, tìm trong ventilation_equipment category
  //     if (!equipment) {
  //       const ventilationEntities =
  //         this.entities.getByCategory(Category.VENTILATION_EQUIPMENT) || [];
  //       equipment = ventilationEntities.find(
  //         (e: any) => e.id === furnitureId || e.identifier === furnitureId
  //       );
  //     }

  //     // Nếu vẫn không tìm thấy, tìm trong furniture array của các rooms
  //     if (!equipment) {
  //       for (const room of this.rooms) {
  //         equipment = room.furniture.find(
  //           (f: any) =>
  //             (f.id === furnitureId || f.identifier === furnitureId) &&
  //             (f.category === 'equipment' ||
  //               f.category === 'ventilation_equipment')
  //         );
  //         if (equipment) break;
  //       }
  //     }

  //     if (equipment && equipment instanceof ArchitecturalElement) {
  //       return this.rotateArchitecturalElement(
  //         equipment,
  //         furnitureId,
  //         furnitureType,
  //         rotation
  //       );
  //     }
  //   }
  //   console.warn(`Furniture ${furnitureId} not found for rotation update.`);
  //   return false;
  //   // End
  // }
  // Add 09/11/2025
  /**
   * Di chuyển opening từ room cũ sang room mới hoặc standalone
   * @param openingId - ID của opening cần di chuyển
   * @param newRoomId - ID của room mới (null nếu chuyển thành standalone)
   * @param oldRoomId - ID của room cũ (null nếu từ standalone)
   * @returns true nếu di chuyển thành công
   */
  // public moveOpeningBetweenRooms(
  //   openingId: string,
  //   newRoomId: string | null,
  //   oldRoomId: string | null
  // ): boolean {
  //   let opening: any = null;

  //   // Tìm và xóa opening khỏi vị trí cũ
  //   if (oldRoomId) {
  //     // Tìm trong room cũ
  //     const oldRoom = this.getRoomById(oldRoomId);
  //     if (oldRoom) {
  //       const index = oldRoom.furniture.findIndex((o) => o.id === openingId);
  //       if (index !== -1) {
  //         opening = oldRoom.furniture[index];
  //         oldRoom.furniture.splice(index, 1);
  //         console.log(`Opening ${openingId} removed from room ${oldRoomId}`);
  //       }
  //     }
  //   } else {
  //     // Tìm trong standalone openings
  //     const index = this.openings.findIndex((o) => o.id === openingId);
  //     if (index !== -1) {
  //       opening = this.openings[index];
  //       this.openings.splice(index, 1);
  //       console.log(`Opening ${openingId} removed from standalone openings`);
  //     }
  //   }

  //   if (!opening) {
  //     console.warn(`Opening ${openingId} not found`);
  //     return false;
  //   }

  //   // Thêm opening vào vị trí mới
  //   if (newRoomId) {
  //     // Thêm vào room mới
  //     const newRoom = this.getRoomById(newRoomId);
  //     if (newRoom) {
  //       newRoom.furniture.push(opening);
  //       console.log(`Opening ${openingId} added to room ${newRoomId}`);
  //       return true;
  //     } else {
  //       console.warn(`Room ${newRoomId} not found`);
  //       // Rollback: thêm lại vào vị trí cũ
  //       if (oldRoomId) {
  //         const oldRoom = this.getRoomById(oldRoomId);
  //         if (oldRoom) oldRoom.furniture.push(opening);
  //       } else {
  //         this.openings.push(opening);
  //       }
  //       return false;
  //     }
  //   } else {
  //     // Thêm vào standalone openings
  //     this.openings.push(opening);
  //     console.log(`Opening ${openingId} moved to standalone openings`);
  //     return true;
  //   }
  // }
  // End of Add 09/11/2025

  // ========== ENTITIES COLLECTION HELPER METHODS ==========

  /**
   * Get all room entities from entities collection
   * @param isScanData - Nếu true: chỉ lấy rooms có isScanData = true, nếu false: chỉ lấy rooms có isScanData = false, nếu undefined: lấy tất cả rooms
   */
  getRoomEntities(isScanData?: boolean): RoomEntity[] {
    const allRooms = (this.entities.getByCategory(Category.ROOM) as RoomEntity[]) || [];
    
    if (isScanData === true) {
      // Chỉ lấy rooms có isScanData = true
      return allRooms.filter((room) => room.isScanData === true);
    } else if (isScanData === false) {
      // Chỉ lấy rooms có isScanData = false
      return allRooms.filter((room) => room.isScanData === false);
    } else {
      // Không truyền parameter: lấy tất cả rooms
      return allRooms;
    }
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

  getEntityIndexByIdentifier(identifier: string): number | undefined {
    return this.entities.getIndexByIdentifier(identifier);
  }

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
      // console.log('[FLOORPLAN] Adding RoomEntity to entities:', {
      //   identifier: roomEntity.identifier,
      //   id: roomEntity.id,
      //   category: roomEntity.category,
      //   name: roomEntity.name,
      //   backgroundColor: roomEntity.backgroundColor,
      //   wallColor: roomEntity.wallColor,
      //   imagePath: roomEntity.imagePath,
      //   hasAttributes: !!roomEntity.attributes,
      //   attributesKeys: Object.keys(roomEntity.attributes || {}),
      //   attributes: { ...roomEntity.attributes }, // Log toàn bộ attributes
      // });

      this.entities.add(roomEntity);
      result.roomEntity = roomEntity;

      // Kiểm tra RoomEntity sau khi add vào entities
      const addedRoomEntity = this.entities.getByIdentifier(
        roomEntity.identifier
      ) as RoomEntity;
      if (addedRoomEntity) {
        // console.log('[FLOORPLAN] RoomEntity added successfully:', {
        //   identifier: addedRoomEntity.identifier,
        //   id: addedRoomEntity.id,
        //   category: addedRoomEntity.category,
        //   name: addedRoomEntity.name,
        //   backgroundColor: addedRoomEntity.backgroundColor,
        //   wallColor: addedRoomEntity.wallColor,
        //   imagePath: addedRoomEntity.imagePath,
        //   hasAttributes: !!addedRoomEntity.attributes,
        //   attributesKeys: Object.keys(addedRoomEntity.attributes || {}),
        //   attributes: { ...addedRoomEntity.attributes }, // Log toàn bộ attributes để kiểm tra
        // });

        // So sánh các trường cơ bản trước và sau khi add để đảm bảo không mất dữ liệu
        // Không so sánh toàn bộ attributes vì có thể có circular reference
        const basicFieldsMatch =
          roomEntity.id === addedRoomEntity.id &&
          roomEntity.identifier === addedRoomEntity.identifier &&
          roomEntity.category === addedRoomEntity.category &&
          roomEntity.name === addedRoomEntity.name &&
          roomEntity.backgroundColor === addedRoomEntity.backgroundColor &&
          roomEntity.wallColor === addedRoomEntity.wallColor &&
          roomEntity.imagePath === addedRoomEntity.imagePath;

        // So sánh các trường attributes cơ bản (không stringify để tránh circular reference)
        const attributesMatch =
          roomEntity.attributes?.id === addedRoomEntity.attributes?.id &&
          roomEntity.attributes?.identifier ===
            addedRoomEntity.attributes?.identifier &&
          roomEntity.attributes?.key === addedRoomEntity.attributes?.key &&
          roomEntity.attributes?.background_color ===
            addedRoomEntity.attributes?.background_color &&
          roomEntity.attributes?.wall_color ===
            addedRoomEntity.attributes?.wall_color;

        if (!basicFieldsMatch || !attributesMatch) {
          console.warn('[FLOORPLAN] Format changed after adding to entities!', {
            basicFieldsMatch,
            attributesMatch,
          });
        } else {
          console.log('[FLOORPLAN] Format preserved after adding to entities');
        }
      } else {
        console.warn(
          '[FLOORPLAN] RoomEntity not found in entities after adding!'
        );
      }

      // KHÔNG tạo Room (flow cũ) nếu đã có RoomEntity (flow mới)
      // RoomEntity (flow mới) đã đủ để render, không cần Room (flow cũ) nữa
      // Chỉ tạo Room nếu KHÔNG có RoomEntity (fallback)
    }

    return result;
  }

  /**
<<<<<<< HEAD
   * Add fitting from payload (xử lý cả flow mới và flow cũ)
   * @param fittingEntity - FittingEntity từ flow mới (optional, ưu tiên)
   * @param rawFacilityData - Raw facility data từ flow cũ (optional, fallback)
   * @returns Object chứa fittingEntity và opening đã được add
   */
  addEntityFromPayload(
    entity?: BaseEntity,
    rawFacilityData?: any
  ): { entity?: BaseEntity } {
    const result: { entity?: BaseEntity } = {};

    // ✅ ƯU TIÊN: Flow mới với BaseEntity
    if (entity) {
      this.entities.add(entity);
      result.entity = entity;
    }
    // ⚠️ FALLBACK: Flow cũ với rawFacilityData
    else if (rawFacilityData) {
      const newOpening = new ArchitecturalElement(
        FloorPlan.convertToElementData(rawFacilityData as any)
      );
      this.openings.push(newOpening);
    }
    return result;
  }

  /**
   * Duplicate RoomEntity (flow mới)
   * @param roomEntity - RoomEntity cần duplicate
   * @param offset - Offset để di chuyển room duplicate
   * @returns RoomEntity mới đã được duplicate (trả về null để tương thích với duplicateRoom)
   */
  private duplicateRoomEntity(
    roomEntity: RoomEntity,
    offset?: Delta
  ): RoomEntity {
    // Tạo RoomEntity mới
    const duplicatedRoomEntity = new RoomEntity();

    // Tạo RoomItem từ attributes gốc để setEntityByItem
    const roomItem: RoomItem = {
      id: roomEntity.attributes?.id || roomEntity.id,
      key: roomEntity.attributes?.key || '',
      category: Category.ROOM,
      name_en: roomEntity.attributes?.name_en || roomEntity.name,
      name_ja: roomEntity.attributes?.name_ja || roomEntity.name,
      background_color:
        roomEntity.attributes?.background_color || roomEntity.backgroundColor,
      wall_color: roomEntity.attributes?.wall_color || roomEntity.wallColor,
      file_url: roomEntity.attributes?.file_url || roomEntity.imagePath,
    };

    // Set entity by item - điều này sẽ tạo identifier mới và lưu tất cả attributes
    duplicatedRoomEntity.setEntityByItem(roomItem);

    // Copy tất cả thông tin từ room gốc (chỉ thay đổi identifier để phân biệt)
    if (roomEntity.attributes && duplicatedRoomEntity.attributes) {
      // Copy tất cả các trường từ attributes gốc, nhưng override identifier với identifier mới
      Object.assign(duplicatedRoomEntity.attributes, {
        ...roomEntity.attributes,
        identifier: duplicatedRoomEntity.identifier, // Override với identifier mới để phân biệt
      });
    }

    // Copy polygon (giữ nguyên vị trí, không offset)
    duplicatedRoomEntity.polygon = [...roomEntity.polygon];

    // Copy transform (giữ nguyên vị trí)
    duplicatedRoomEntity.transform = new THREE.Matrix4().copy(
      roomEntity.transform
    );

    // Copy center (giữ nguyên vị trí)
    duplicatedRoomEntity.center = { ...roomEntity.center };

    // Copy các properties khác
    duplicatedRoomEntity.areaSquareMeters = roomEntity.areaSquareMeters;
    duplicatedRoomEntity.status = roomEntity.status;
    duplicatedRoomEntity.story = roomEntity.story;
    duplicatedRoomEntity.scale = roomEntity.scale;
    duplicatedRoomEntity.rotation = roomEntity.rotation;
    // Kiểm tra cluster mode để set màu phù hợp
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler.isRoomClusterModeEnabled()) {
      duplicatedRoomEntity.backgroundColor = '#00A5CF'; // Màu cluster mode
    } else {
      duplicatedRoomEntity.backgroundColor = roomEntity.backgroundColor;
    }
    duplicatedRoomEntity.wallColor = roomEntity.wallColor;
    duplicatedRoomEntity.imagePath = roomEntity.imagePath;

    // Thêm vào FloorPlan entities
    this.entities.add(duplicatedRoomEntity);

    // Thêm vào RoomHandler và render (không re-render tất cả để tối ưu)
    roomHandler.addEntity(duplicatedRoomEntity);
    roomHandler.render(duplicatedRoomEntity);

    // In thông tin chi tiết ra console
    console.log('[FloorPlan] ========== DUPLICATE ROOM INFORMATION ==========');
    console.log('[FloorPlan] Original Room:', {
      identifier: roomEntity.identifier,
      name: roomEntity.name,
      id: roomEntity.id,
      center: roomEntity.center,
      areaSquareMeters: roomEntity.areaSquareMeters,
    });
    console.log('[FloorPlan] Duplicated Room:', {
      identifier: duplicatedRoomEntity.identifier,
      name: duplicatedRoomEntity.name,
      id: duplicatedRoomEntity.id,
      center: duplicatedRoomEntity.center,
      areaSquareMeters: duplicatedRoomEntity.areaSquareMeters,
      polygon: duplicatedRoomEntity.polygon,
      transform: duplicatedRoomEntity.transform.toArray(),
      backgroundColor: duplicatedRoomEntity.backgroundColor,
      wallColor: duplicatedRoomEntity.wallColor,
    });
    console.log('[FloorPlan] ================================================');

    this.eventBus.emit('room-duplicated', {
      originalRoomId: roomEntity.identifier,
      originalRoomName: roomEntity.name,
      newRoomId: duplicatedRoomEntity.identifier,
      newRoomName: duplicatedRoomEntity.name,
      offset: { x: 0, y: 0, z: 0 },
      timestamp: Date.now(),
      roomData: convertEntityToJson(duplicatedRoomEntity),
    });
    return duplicatedRoomEntity;
  }
}

// Re-export Room for external use
export { Room } from './Room';
