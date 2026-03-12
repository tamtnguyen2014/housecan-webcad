// src/modules/FloorPlan/models/FloorPlan.ts
import * as THREE from 'three';
import { RawRoomData } from '../../types';
import {
  JsonData,
  FlattenedData,
  Delta,
  NewFormatItem,
  MetaData,
} from '../../types/Data';
import { ShapeEntity } from '../../../Optiframe/Entity/ShapeEntity';
import { MathUtils } from '../../../Optiframe/Utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { Category } from '../../../Services/DataTypes/Category';
import { RoomItem, getLocalImageUrl } from '../../../Services';

// Add by Long
import { ShapeData, ShapeType } from '../../../Optiframe/Types/ShapeTypes';
import { initMetaData } from '../../../Optiframe/Utils';
import { ShapeHandler } from '../../../Optiframe/Handler/ShapeHandler';
// End add
// Flow mới: Entities collection
import { EntityCollection } from '../../../Optiframe/Entity/EntityCollection';
import { WallType } from '../../../Optiframe/Types';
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
  VentilationEquipmentHandler,
  ElectricalHandler,
  ObjectHandler,
  WallHandler,
  PillarHandler,
  RoofHandler,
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
  PillarEntity,
  RoofEntity,
} from '../../../Optiframe/Entity';
export class FloorPlan {
  //rooms: Room[]; // Flow cũ (giữ để backward compatibility)
  // Flow mới: Collection chung cho TẤT CẢ entities
  entities: EntityCollection<IEntity>;
  removedEntities: EntityCollection<IEntity>;
  // Add by Long
  shapes: ShapeData[]; // Shapes (rectangles, circles, etc.)
  // End add
  version: string | null;
  eventBus: EventBus;
  static rootItem: NewFormatItem | null = null;
  constructor() {
    //this.rooms = [];
    this.entities = new EntityCollection<IEntity>(); // Initialize entities collection
    this.removedEntities = new EntityCollection<IEntity>();
    // Add by Long
    this.shapes = [];
    // End add
    this.version = null;
    this.eventBus = EventBus.getInstance();
  }
  /**
   * Type guard to check if item is a merged room format
   */
  private static isMergedRoomFormat(
    item: any
  ): item is { roomData: NewFormatItem; oldRoomData: NewFormatItem[] } {
    return (
      item &&
      typeof item === 'object' &&
      'roomData' in item &&
      'oldRoomData' in item
    );
  }

  static fromJson(
    items: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[]
  ): FloorPlan {
    let firstItem = items[0];
    if (FloorPlan.isMergedRoomFormat(firstItem)) {
      firstItem = firstItem.roomData;
    } else {
      firstItem = firstItem as NewFormatItem;
    }

    if (firstItem?.annotation?.item_type == 'root_item') {
      RoomEntity.needRotation = false;
      FloorPlan.rootItem = firstItem;
      items.shift();
    }
    const plan = new FloorPlan();
    // FloorContainer sẽ được tạo riêng khi cần (không tạo mặc định)
    // Sử dụng FloorPlanViewer.createFloorContainerIfNeeded() để tạo khi cần

    // Separate items into regular items and removed items
    const regularItems: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[] = [];
    const removedItems: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[] = [];
    const allItems: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[] = [];
    items.forEach((rawItem) => {
      let item: NewFormatItem;

      if (FloorPlan.isMergedRoomFormat(rawItem)) {
        item = rawItem.roomData;
      } else {
        item = rawItem as NewFormatItem;
      }

      // Check if item is removed
      if (item.annotation?.isRemoved === true) {
        removedItems.push(item);
      } else {
        regularItems.push(item);
      }
      allItems.push(item);
    });

    const roomItems: { [roomId: string]: NewFormatItem[] } = {};
    const roomRemovedItems: { [roomId: string]: NewFormatItem[] } = {};
    const standaloneItems: NewFormatItem[] = [];
    const standaloneRemovedItems: NewFormatItem[] = [];
    const shapeItems: NewFormatItem[] = [];
    const roomHandler = RoomHandler.getInstance();
    const fittingHandler = FittingHandler.getInstance();
    const stairHandler = StairHandler.getInstance();
    const equipmentHandler = EquipmentHandler.getInstance();
    const ventilationEquipmentHandler =
      VentilationEquipmentHandler.getInstance();
    const electricalHandler = ElectricalHandler.getInstance();
    const objectHandler = ObjectHandler.getInstance();
    const wallHandler = WallHandler.getInstance();
    FloorPlan.categorizeItems(
      allItems,
      roomItems,
      standaloneItems,
      standaloneRemovedItems,
      shapeItems
    );

    FloorPlan.processRoomsItems(allItems, roomItems, plan, roomHandler);
    //FloorPlan.processRoomsItems(removedItems, roomRemovedItems, plan.removedEntities);

    standaloneItems.forEach((item) => {
      plan.processStandaloneItem(item, plan);
    });

    standaloneRemovedItems.forEach((item) => {
      plan.processStandaloneRemovedItem(item, plan);
    });
    shapeItems.forEach((item) => {
      plan.processShapeItem(item, plan);
    });
    return plan;
  }

  static categorizeItems(
    items: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[],
    roomItems: { [roomId: string]: NewFormatItem[] },
    standaloneItems: NewFormatItem[],
    standaloneRemovedItems: NewFormatItem[],
    shapeItems: NewFormatItem[]
  ): void {
    items.forEach((rawItem) => {
      let item: NewFormatItem;
      let isMergedRoom = false;
      let oldRoomData: NewFormatItem[] | null = null;

      if (FloorPlan.isMergedRoomFormat(rawItem)) {
        item = rawItem.roomData;
        isMergedRoom = true;
        oldRoomData = rawItem.oldRoomData;
      } else {
        item = rawItem as NewFormatItem;
      }
      if (item.annotation) {
        if (item.object_type === 'shape') {
          shapeItems.push(item);
        } else {
          const groupId = item.project_room_id?.toString();
          if (groupId != undefined) {
            if (!roomItems[groupId]) {
              roomItems[groupId] = [];
            }
            roomItems[groupId].push(item);
          } else {
            if (item.annotation?.isRemoved) {
              standaloneRemovedItems.push(item);
            } else {
              standaloneItems.push(item);
            }
          }
        }
      }
    });
  }
  static processRoomsItems(
    items: (
      | NewFormatItem
      | { roomData: NewFormatItem; oldRoomData: NewFormatItem[] }
    )[],
    roomItems: { [roomId: string]: NewFormatItem[] },
    plan: FloorPlan,
    roomHandler: RoomHandler
  ) {
    items.forEach((rawItem) => {
      let item: NewFormatItem;
      let isMergedRoom = false;
      let oldRoomData: NewFormatItem[] | null = null;

      if (FloorPlan.isMergedRoomFormat(rawItem)) {
        item = rawItem.roomData;
        isMergedRoom = true;
        oldRoomData = rawItem.oldRoomData;
      } else {
        item = rawItem as NewFormatItem;
      }

      if (item.annotation && item.annotation.item_type === Category.ROOM) {
        const roomEntity = new RoomEntity();
        roomEntity.setEntityByItem(item);

        // Restore merged room attributes if this is a merged room
        if (isMergedRoom && oldRoomData) {
          if (!roomEntity.attributes) {
            roomEntity.attributes = {};
          }
          roomEntity.attributes.isMergedRoom = true;
          roomEntity.attributes.oldRoomData = oldRoomData;
          roomEntity.attributes.mergeCase = 'case2';
        }

        const hasWallsInAnnotation =
          roomEntity.attributes?._annotationWalls &&
          Array.isArray(roomEntity.attributes._annotationWalls) &&
          roomEntity.attributes._annotationWalls.length > 0;

        const roomGroupId = roomEntity.metaData.project_room_id;

        let hasWallsInJson = false;
        let relatedItems: NewFormatItem[] = [];

        if (roomGroupId && roomItems[roomGroupId]) {
          relatedItems = roomItems[roomGroupId];
          hasWallsInJson = relatedItems.some(
            (i) => i.annotation?.item_type === Category.WALL
          );
        }

        // Load walls based on availability
        if (hasWallsInAnnotation) {
          roomEntity.loadWallsFromAnnotation(
            roomEntity.attributes._annotationWalls
          );
          delete roomEntity.attributes._annotationWalls;

          if (relatedItems.length > 0) {
            const nonWallItems = relatedItems.filter(
              (i) => i.annotation?.item_type !== Category.WALL
            );
            if (nonWallItems.length > 0) {
              roomEntity.addItems(nonWallItems);
            }
          }
        } else if (relatedItems.length > 0) {
          roomEntity.addItems(relatedItems);
        } else if (!roomEntity.isScanData && roomEntity.polygon.length > 0) {
          if (!hasWallsInJson) {
            roomEntity.addExternalWalls();
          }
        }

        // Initialize calculated properties like area and perimeter
        roomEntity.updateCalculatedData();

        if (item.annotation?.isRemoved === true) {
          plan.removedEntities.add(roomEntity);
          roomEntity.entities.forEach((entity) => {
            plan.removedEntities.add(entity);
          });

          roomEntity.wallEntities.forEach((entity) => {
            plan.removedEntities.add(entity);
          });
        } else {
          plan.entities.add(roomEntity);
          roomHandler.addEntity(roomEntity);

          roomEntity.entities.forEach((entity) => {
            if (entity.isRemoved === true) {
              plan.removedEntities.add(entity);
            } else {
              plan.entities.add(entity);
            }
          });
          roomEntity.entities.items = roomEntity.entities.items.filter(
            (entity) => entity.isRemoved !== true
          );

          roomEntity.wallEntities.forEach((entity) => {
            plan.entities.add(entity);
          });
        }
      }
    });
  }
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
        entity = this.createWallEntity(item);
        break;

      case Category.PILLAR:
        entity = this.createPillarEntity(item);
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

      case Category.ROOF:
        entity = this.createRoofEntity(item);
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
  private processShapeItem(item: NewFormatItem, floorPlan: FloorPlan): void {
    if (!item.annotation) {
      console.warn(
        '[FloorPlan.processShapeItem] Item missing annotation:',
        item
      );
      return;
    }

    // 1. Extract Shape Attributes & Transform
    const shapeAttributes = item.annotation.category?.shape || {};
    const type = shapeAttributes.type as ShapeType;

    if (!type) {
      console.warn('[FloorPlan.processShapeItem] Missing shape type:', item);
      return;
    }

    const transformArray = item.annotation.transform;
    const transform = new THREE.Matrix4().fromArray(transformArray || []);

    // Decompose transform to get x, y, rotation, scale
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    transform.decompose(position, quaternion, scale);

    const euler = new THREE.Euler().setFromQuaternion(quaternion);
    const rotation = (euler.z * 180) / Math.PI; // Konva uses degrees

    // 2. Base Shape Data
    const baseShapeData: Partial<ShapeData> = {
      id: typeof item.id === 'string' ? parseInt(item.id) : item.id,
      identifier: item.annotation.identifier || `shape_${item.id}`,
      type: type,
      x: position.x,
      y: position.y,
      rotation: rotation,
      scaleX: scale.x,
      scaleY: scale.y,
      fill: shapeAttributes.fill,
      stroke: shapeAttributes.stroke,
      strokeWidth: shapeAttributes.strokeWidth,
      draggable: true, // Default to true
      isRemoved: item.annotation.isRemoved || false,
      meta: {
        metaData: {
          id: typeof item.id === 'string' ? parseInt(item.id) : item.id,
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
          spec_master_id: item.spec_master_id,
        },
      } as any,
    };

    // 3. Specific Shape Data
    let specificShapeData: any = {};
    const dimensions = item.annotation.dimensions; // [w, h, d]
    const polygonCorners = item.annotation.polygonCorners;

    switch (type) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
      case ShapeType.TEXT:
        if (dimensions && dimensions.length >= 2) {
          specificShapeData = {
            width: dimensions[0],
            height: dimensions[1],
          };
        }
        // For Text, we might need extra attributes like text content, fontSize, etc.
        // These should be in shapeAttributes if saved correctly.
        if (type === ShapeType.TEXT) {
          specificShapeData = {
            ...specificShapeData,
            text: (shapeAttributes as any).text || 'TextBox',
            fontSize: (shapeAttributes as any).fontSize || 50,
            fontFamily: (shapeAttributes as any).fontFamily || 'Arial',
            align: (shapeAttributes as any).align || 'center',
            fontStyle: (shapeAttributes as any).fontStyle || 'normal',
          };
        }
        break;

      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        if (dimensions && dimensions.length >= 1) {
          // dimensions[0] is diameter (2*r) based on convertShapeDataToJson
          specificShapeData = {
            radius: dimensions[0] / 2,
          };
        }
        break;

      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        if (dimensions && dimensions.length >= 2) {
          specificShapeData = {
            radiusX: dimensions[0] / 2,
            radiusY: dimensions[1] / 2,
          };
        }
        break;

      case ShapeType.LINE:
      case ShapeType.ARROW:
      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
      case ShapeType.FREE_DRAW:
        if (polygonCorners) {
          const points: number[] = [];
          polygonCorners.forEach((p) => {
            points.push(p[0], p[1]);
          });
          specificShapeData = {
            points: points,
          };
          if (type === ShapeType.ARROW) {
            specificShapeData.pointerLength =
              (shapeAttributes as any).pointerLength || 0.2;
            specificShapeData.pointerWidth =
              (shapeAttributes as any).pointerWidth || 0.2;
          }
        }
        break;
    }

    const shapeData = { ...baseShapeData, ...specificShapeData } as ShapeData;

    // 4. Create Entity
    const entity = new ShapeEntity(shapeData);

    // 5. Add to collections
    if (item.annotation.isRemoved) {
      floorPlan.removedEntities.add(entity);
    } else {
      floorPlan.entities.add(entity);
      // Add to handler
      ShapeHandler.getInstance().addEntity(entity);
    }
  }
  /**
   * Process removed item (item with annotation.isRemoved === true)
   * Create appropriate entity based on item_type
   * Entity will be added to removedEntities collection only, NOT to handlers
   */
  private processStandaloneRemovedItem(
    item: NewFormatItem,
    floorPlan: FloorPlan
  ): void {
    if (!item.annotation || !item.annotation.item_type) {
      console.warn(
        '[FloorPlan.processRemovedItem] Item missing annotation or item_type:',
        item
      );
      return;
    }

    const itemType = item.annotation.item_type;
    let entity: BaseEntity | null = null;

    switch (itemType) {
      case Category.WALL:
        entity = this.createWallEntity(item);
        break;

      case Category.PILLAR:
        entity = this.createPillarEntity(item);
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

      case Category.ROOF:
        entity = this.createRoofEntity(item);
        break;

      default:
        console.warn(
          `[FloorPlan.processStandaloneItem] Unknown item_type: ${itemType}`,
          item
        );
        break;
    }

    if (entity) {
      // Add to removedEntities collection only, NOT to handlers
      floorPlan.removedEntities.add(entity);
      console.log(
        `[FloorPlan.processRemovedItem] Added removed entity: ${entity.identifier} (${entity.category})`
      );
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
      case Category.WINDOW:
        return FittingHandler.getInstance();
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
      case Category.WALL:
        return WallHandler.getInstance();
      case Category.PILLAR:
        return PillarHandler.getInstance();
      case Category.ROOF:
        return RoofHandler.getInstance();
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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

    // Restore parentIdentifier saved by convertEntityToJson (annotation.parentIdentifier)
    entity.parentIdentifier = item.annotation.parentIdentifier || '';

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

    // Restore parentIdentifier saved by convertEntityToJson (annotation.parentIdentifier)
    entity.parentIdentifier = item.annotation.parentIdentifier || '';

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

    // Set identifier from annotation or generate new one
    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    // Extract attributes from item (all properties except annotation)
    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

    return entity;
  }

  /**
   * Create WallEntity from NewFormatItem
   */
  private createWallEntity(item: NewFormatItem): WallEntity {
    const entity = new WallEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );
    entity.category = Category.WALL;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Wall';

    let w = 1;
    let thickness = 0.1;
    let height = 0;
    if (item.annotation.dimensions && item.annotation.dimensions.length >= 2) {
      w =
        item.annotation.dimensions[0] > 10
          ? item.annotation.dimensions[0] / 100
          : item.annotation.dimensions[0];
      thickness =
        item.annotation.dimensions[1] > 10
          ? item.annotation.dimensions[1] / 100
          : item.annotation.dimensions[1];
      height =
        item.annotation.dimensions.length >= 3
          ? item.annotation.dimensions[2] > 10
            ? item.annotation.dimensions[2] / 100
            : item.annotation.dimensions[2]
          : 0;
    } else if (
      item.annotation.dimensions &&
      item.annotation.dimensions.length >= 1
    ) {
      w =
        item.annotation.dimensions[0] > 10
          ? item.annotation.dimensions[0] / 100
          : item.annotation.dimensions[0];
    }

    entity.length = w;
    entity.thickness = thickness;
    entity.height = height;

    entity.rotation =
      item.annotation.rotation !== undefined
        ? item.annotation.rotation
        : (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
          Math.PI;

    entity.transform = transform;

    entity.center = item.annotation.center
      ? { x: item.annotation.center.x, y: item.annotation.center.y }
      : { x: transform.elements[12], y: -transform.elements[14] };

    if (item.annotation.startPoint) {
      entity.startPoint = {
        x: item.annotation.startPoint.x,
        y: item.annotation.startPoint.y,
      };
    }
    if (item.annotation.endPoint) {
      entity.endPoint = {
        x: item.annotation.endPoint.x,
        y: item.annotation.endPoint.y,
      };
    }

    // IMPORTANT: Standalone walls must be marked as internal so they render their own lines/groups
    // Room walls are not INTERNAL so they don't produce duplicate Konva.Line
    entity.wallType = WallType.INTERNAL;

    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.isVisible = item.annotation.isVisible ?? true;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

    return entity;
  }

  /**
   * Create PillarEntity from NewFormatItem
   */
  private createPillarEntity(item: NewFormatItem): PillarEntity {
    const entity = new PillarEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.category = Category.PILLAR;
    entity.id = item.id;
    entity.name = item.annotation.sections?.[0]?.label || 'Pillar';

    entity.width =
      item.annotation.dimensions && item.annotation.dimensions.length >= 1
        ? 100 * item.annotation.dimensions[0]
        : 0.5;
    entity.height =
      item.annotation.dimensions && item.annotation.dimensions.length >= 2
        ? 100 * item.annotation.dimensions[1]
        : 0.5;

    // ensure it is a square
    if (entity.width !== entity.height) {
      const size = Math.max(entity.width, entity.height);
      entity.width = size;
      entity.height = size;
    }

    entity.rotation =
      item.annotation.rotation !== undefined
        ? item.annotation.rotation
        : (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
          Math.PI;

    entity.transform = transform;

    entity.center = item.annotation.center
      ? { x: 100 * item.annotation.center.x, y: 100 * item.annotation.center.y }
      : { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };

    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    const { annotation, ...attributes } = item;
    entity.attributes = attributes;
    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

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

  // findRoomContainingPoint has been moved to RoomHandler for consistency
  // Use RoomHandler.getInstance().findRoomContainingPoint() instead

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
    this.deleteEntity(roomEntity);
    this.eventBus.emit('room-deleted', {
      identifier: roomId,
      name: roomEntity.name,
      timestamp: Date.now(),
      roomData: convertEntityToJson(roomEntity),
    });
    return false;
  }

  public deleteRoof(roofId: string): boolean {
    const roofEntity = this.getEntityByIdentifier(roofId) as RoofEntity;
    this.deleteEntity(roofEntity);
    this.eventBus.emit('roof-deleted', {
      identifier: roofId,
      name: roofEntity.name,
      timestamp: Date.now(),
      roofData: convertEntityToJson(roofEntity),
    });
    return true;
  }

  public removeWall(wallId: string): boolean {
    // Tìm wall trong FloorPlan entities hoặc trong RoomEntity.wallEntities
    let wallEntity = this.getEntityByIdentifier(wallId) as WallEntity | null;

    // Nếu không tìm thấy trong FloorPlan entities, tìm trong room wallEntities
    if (!wallEntity) {
      const roomEntities = this.getRoomEntities();
      for (const room of roomEntities) {
        const wall = room.wallEntities.find((w) => w.identifier === wallId);
        if (wall) {
          wallEntity = wall;
          break;
        }
      }
    }

    if (!wallEntity) {
      console.warn('[FloorPlan.removeWall] Wall not found:', wallId);
      return false;
    }

    // Set isVisible = false thay vì remove khỏi collection
    // Điều này cho phép wall được restore lại khi addWall
    wallEntity.setVisible(false);

    this.eventBus.emit('wall-deleted', {
      identifier: wallId,
      name: wallEntity.name,
      timestamp: Date.now(),
      data: convertEntityToJson(wallEntity),
    });
    return true;
  }

  public addWall(wallId: string): boolean {
    // Tìm wall trong FloorPlan entities hoặc trong RoomEntity.wallEntities
    let wallEntity = this.getEntityByIdentifier(wallId) as WallEntity | null;

    // Nếu không tìm thấy trong FloorPlan entities, tìm trong room wallEntities
    if (!wallEntity) {
      const roomEntities = this.getRoomEntities();
      for (const room of roomEntities) {
        const wall = room.wallEntities.find((w) => w.identifier === wallId);
        if (wall) {
          wallEntity = wall;
          break;
        }
      }
    }

    if (!wallEntity) {
      console.warn('[FloorPlan.addWall] Wall not found:', wallId);
      return false;
    }

    // Set isVisible = true để restore wall
    wallEntity.setVisible(true);

    this.eventBus.emit('wall-added', {
      identifier: wallId,
      name: wallEntity.name,
      timestamp: Date.now(),
      data: convertEntityToJson(wallEntity),
    });
    return true;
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
      objects: [],
      furniture: [],
      rooms: [],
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
    this.deleteEntity(room);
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
    this.deleteEntity(room);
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
    const allRooms =
      (this.entities.getByCategory(Category.ROOM) as RoomEntity[]) || [];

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

  getRemovedRoomEntities(isRemoved?: boolean) {
    const removedRooms = this.removedEntities.getByCategory(
      Category.ROOM
    ) as RoomEntity[];
    const notRemovedRooms = this.entities.getByCategory(
      Category.ROOM
    ) as RoomEntity[];
    const allRooms =
      (this.entities.getByCategory(Category.ROOM) as RoomEntity[]) || [];

    if (isRemoved === true) {
      return removedRooms;
    } else if (isRemoved === false) {
      return notRemovedRooms;
    } else {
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
  deleteEntity(entity: IEntity): void {
    this.entities.remove(entity);
  }
  removeEntity(entity: IEntity): void {
    entity.isRemoved = true;
    this.removedEntities.add(entity);
    this.entities.remove(entity);
  }
  restoreEntity(entity: IEntity): void {
    entity.isRemoved = false;
    this.removedEntities.remove(entity);
    this.entities.add(entity);
  }

  /**
   * Get the room entity that contains a specific wall
   * @param wallIdentifier - The identifier of the wall
   * @returns The room entity that contains the wall, or null if not found
   */
  getRoomByWallIdentifier(
    wallIdentifier: string,
    isRemoved?: boolean
  ): RoomEntity | null {
    const rooms = this.getRemovedRoomEntities(isRemoved);
    for (const room of rooms) {
      if (wallIdentifier.includes(room.identifier)) {
        return room;
      }
    }

    // Also check in removed rooms
    const removedRooms = this.removedEntities.items.filter(
      (e) => e.category === Category.ROOM
    ) as RoomEntity[];

    for (const room of removedRooms) {
      if (room.wallEntities && room.wallEntities.length > 0) {
        const hasWall = room.wallEntities.some(
          (wall) => wall.identifier === wallIdentifier
        );
        if (hasWall) {
          return room;
        }
      }
    }

    return null;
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
   * Add room from payload
   * @param roomEntity - RoomEntity to add
   * @returns Object chứa roomEntity đã được add
   */
  addRoomFromPayload(roomEntity?: RoomEntity): { roomEntity?: RoomEntity } {
    const result: { roomEntity?: RoomEntity } = {};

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
    }

    return result;
  }

  /**
   * Add entity from payload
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

  /**
   * Create RoofEntity from NewFormatItem
   */
  private createRoofEntity(item: NewFormatItem): RoofEntity {
    const entity = new RoofEntity();
    const transform = new THREE.Matrix4().fromArray(
      item.annotation.transform || []
    );

    entity.id = item.id;
    entity.transform = transform;

    if (item.annotation.polygonCorners) {
      entity.setPolygon(
        item.annotation.polygonCorners.map((p) => ({ x: p[0], y: p[1] }))
      );
    }

    if (item.annotation.identifier) {
      entity.identifier = item.annotation.identifier;
    }

    const { annotation, ...attributes } = item;
    entity.attributes = attributes;

    if (item.annotation.attributes) {
      if (item.annotation.attributes.roofStyle !== undefined)
        entity.roofStyle = item.annotation.attributes.roofStyle;
      if (item.annotation.attributes.overhang !== undefined)
        entity.overhang = item.annotation.attributes.overhang;
      if (item.annotation.attributes.eaveOverhang !== undefined)
        entity.eaveOverhang = item.annotation.attributes.eaveOverhang;
      if (item.annotation.attributes.gableOverhang !== undefined)
        entity.gableOverhang = item.annotation.attributes.gableOverhang;
      if (item.annotation.attributes.rise !== undefined)
        entity.rise = item.annotation.attributes.rise;
      if (item.annotation.attributes.run !== undefined)
        entity.run = item.annotation.attributes.run;
      if (item.annotation.attributes.shedDirection !== undefined)
        entity.shedDirection = item.annotation.attributes.shedDirection;
      if (item.annotation.attributes.eaveHeight !== undefined)
        entity.eaveHeight = item.annotation.attributes.eaveHeight; // 軒高
      if (item.annotation.attributes.eaveHeightOffset !== undefined)
        entity.eaveHeightOffset = item.annotation.attributes.eaveHeightOffset; // 軒高±
      if (item.annotation.attributes.finishId !== undefined)
        entity.finishId = item.annotation.attributes.finishId; // 仕上げ
      if (item.annotation.attributes.substrateId !== undefined)
        entity.substrateId = item.annotation.attributes.substrateId; // 下地
    }

    entity.object_id = item.id?.toString() || '';
    entity.isScanData = item.annotation.isScanData ?? false;
    entity.metaData.project_room_id = item.project_room_id?.toString() || null;

    return entity;
  }
}
