import { Category, RoomItem, StructureKey } from '../../Services';
import { ROOM_ID_MAP } from '../Utils/RoomIdMap';
import { BaseEntity } from './BaseEntity';
import { EntityCollection } from './EntityCollection';
import { WallEntity, WALL_NODE_COLOR, WALL_NODE_STROKE_COLOR } from './WallEntity';
import { WindowEntity } from './WindowEntity';
import { ObjectEntity } from './ObjectEntity';
import { FittingEntity } from './FittingEntity';
import { StairEntity } from './StairEntity';
import { VentilationEquipmentEntity } from './VentilationEquipmentEntity';
import { ElectricalEntity } from './ElectricalEntity';
import { EquipmentEntity } from './EquipmentEntity';
import { StructureEntity } from './StructureEntity';
import { v4 as uuidv4 } from 'uuid';
import { getLocalImageUrl } from '../../Services';
import { IRoom, IEntityCollection, IEntity, RoomNode } from '../Interfaces';
import { Point2D, MathUtils } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import Konva from 'konva';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { IGroupEntity, IDraw } from '../Properties';
import * as THREE from 'three';
import { WallType } from '../Types';
import { RawRoomData } from '../../FloorPlan/types';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { Threshold } from 'konva/lib/filters/Threshold';


// Constants
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_NAME = 'room_shape';
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;

export class RoomEntity extends BaseEntity implements IRoom, IGroupEntity {
  parentIdentifier: string = '';
  parent: IEntity | null = null;
  wallColor: string = '';
  backgroundColor: string = '';
  entities: IEntityCollection<IEntity> = new EntityCollection<IEntity>();
  polygon: Point2D[] = [];
  center: Point2D = { x: 0, y: 0 };
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  rotation: number | null = null;
  areaSquareMeters: number = 0;
  status: 'active' | 'cancelled' | 'merged' = 'active';
  story: string = '';
  scale: number = 100;
  isScanData: boolean = false;

  wallEntities: WallEntity[] = [];
  type: string = '';
  nodes: RoomNode[] = []; // Danh sách nodes (điểm kết nối)
  private readonly NODE_MERGE_TOLERANCE = 0.1; // Tolerance để merge nodes gần nhau
  private static globalCorrectionMatrix: THREE.Matrix4 | null = null;
  static needRotation: boolean = true;
  private label: Konva.Text | undefined = undefined;
  private areaLabel: Konva.Text | undefined = undefined;

  // Thêm các properties mới để lưu dữ liệu tính toán
  floorPerimeter: number = 0; // Chu vi sàn = tổng chiều dài các cạnh của polygon
  wallPerimeter: number = 0; // Chu vi tường = tổng chiều dài các tường
  edgeLengths: Array<{ polygon1: Point2D; polygon2: Point2D; length: number }> = []; // Chiều dài các cạnh

  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor(other?: RoomEntity) {
    super();

    if (other) {
      // Copy attributes
      this.attributes = { ...other.attributes };
      this.attributes.isMergedRoom = true; // Đánh dấu là merged room

      // Copy các properties cơ bản
      this.id = other.id;
      this.name = other.name || 'Merged Room';
      this.category = Category.ROOM;
      this.imagePath = other.imagePath || '';
      this.backgroundColor = other.backgroundColor || '';
      this.wallColor = other.wallColor || '';
      this.status = 'active';
      this.story = other.story || 'default';
      this.isScanData = other.isScanData;
    }
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: RoomItem): void;
  setEntityByItem(item: NewFormatItem): void;
  setEntityByItem(item: RoomItem | NewFormatItem) {
    if ('file_url' in item) {
      super.setEntityByItem(item as RoomItem);
      this.wallColor = item.wall_color || '';
      this.backgroundColor = item.background_color || '';
      this.entities = new EntityCollection<IEntity>();
      this.polygon = [];
      this.status = 'active';
      this.isScanData = false;
      this.metaData.project_room_id = uuidv4();
      this.type = "existing";
      // Lưu các thông tin từ room_menu.json vào attributes nếu chưa có
      if (!this.attributes) {
        this.attributes = {};
      }

    } else {
      this.id = item.element_master_id || 0;
      this.object_id = item.id.toString() || '';
      this.metaData.project_room_id = item.project_room_id ? item.project_room_id.toString() : null;
      // Check if item is scan data from annotation (default to true for backward compatibility)
      this.isScanData = item.annotation.isScanData !== false;
      this.isRemoved = item.annotation.isRemoved;
      // Restore identifier from annotation if available
      if (item.annotation.identifier) {
        this.identifier = item.annotation.identifier;
      }

      console.log('item.element_master_id: ', item.element_master_id);

      if (item.element_master_id != null && ROOM_ID_MAP[item.element_master_id]) {
        const roomInfo = ROOM_ID_MAP[item.element_master_id];
        this.name = item.annotation.sections?.[0]?.label || 'Room';
        // Set màu từ ROOM_ID_MAP
        this.wallColor = roomInfo.wall_color || ViewerConfig.COLORS.WALL;
        this.backgroundColor = roomInfo.background_color || '';
        console.log(`[RoomEntity.setEntityByItem] Mapped room id ${item.element_master_id}: name=${this.name}, wallColor=${this.wallColor}, backgroundColor=${this.backgroundColor}`);
      } else {
        this.name = item.annotation.sections?.[0]?.label || 'Room';
        this.wallColor = ViewerConfig.COLORS.WALL;
        this.backgroundColor = '';
        console.log(`[RoomEntity.setEntityByItem] No mapping found for element_master_id=${item.element_master_id}, using defaults`);
      }

      this.category = Category.ROOM;
      this.imagePath = '';

      this.entities = new EntityCollection<IEntity>();
      this.status = 'active';

      if (item.annotation && Array.isArray(item.annotation.polygonCorners)) {
        this.polygon = item.annotation.polygonCorners.map(corner => ({
          x: corner[0],
          y: corner[1]
        }));
      } else {
        this.polygon = [];
      }

      // NewFormatItem không có attributes, nên để {}
      const { annotation, ...attributes } = item;
      this.attributes = {
        ...attributes,
        sections: annotation?.sections
      };

      // Check if annotation has walls data, load them instead of auto-generating
      const hasWallsInAnnotation = annotation?.walls && Array.isArray(annotation.walls) && annotation.walls.length > 0;

      if (hasWallsInAnnotation && annotation.walls) {
        console.log(`[RoomEntity.setEntityByItem] Found ${annotation.walls.length} walls in annotation for room: ${this.identifier}`);
        // Store walls data to load after transform is set
        this.attributes._annotationWalls = annotation.walls;
      }

      // Check if item is scan data and apply appropriate transform
      if (this.isScanData && RoomEntity.needRotation) {
        // Đọc transform từ item.annotation trực tiếp
        const transform = item.annotation?.transform;
        if (RoomEntity.globalCorrectionMatrix == null) {
          RoomEntity.globalCorrectionMatrix = new THREE.Matrix4().fromArray(transform);
        }
        if (transform) {
          this.rotation = MathUtils.getRotationFromMatrix(RoomEntity.globalCorrectionMatrix.toArray());
          console.log('room rotation:', this.rotation);
          this.transform = new THREE.Matrix4().fromArray(transform);
          this.transform = new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(transform, this.rotation));
          // const rotationY = new THREE.Matrix4();
          // rotationY.makeRotationY(Math.PI);
          // this.transform.premultiply(rotationY);
          const mirrorMatrix = new THREE.Matrix4().makeScale(-1, 1, 1);
          this.transform.premultiply(mirrorMatrix);
        }
      } else if (RoomEntity.needRotation === false) {
        const transform = item.annotation?.transform;
        if (transform) {
          this.transform = new THREE.Matrix4().fromArray(transform);
          this.rotation = MathUtils.getRotationFromMatrix(transform);
          const mirrorMatrix = new THREE.Matrix4().makeScale(1, 1, -1);
          this.transform.premultiply(mirrorMatrix);
        }
      }
      else {
        // User data: Transform is already correct, just load it
        const transform = item.annotation?.transform;
        if (transform) {
          this.transform = new THREE.Matrix4().fromArray(transform);
          // Preserve rotation if needed for UI controls or logic
          // logic rotation extraction might still be useful but standard
          this.rotation = MathUtils.getRotationFromMatrix(transform);
        }
      }
    }
  }


  /**
   * Set polygon và tính toán các properties liên quan
   * @param polygon - Array of Point2D
   */
  setPolygon(polygon: Point2D[], preserveTransform: boolean, oldTransform: THREE.Matrix4, newTransform: THREE.Matrix4, updateWalls: boolean = true): void {
    const oldPolygon = MathUtils.applyTransform(
      this.polygon,
      oldTransform
    );

    console.log(`[RoomEntity.setPolygon] onChange - Room: ${this.identifier || this.name}`, {
      roomId: this.identifier,
      oldPolygonPoints: oldPolygon?.length || 0,
      newPolygonPoints: polygon.length,
      isScanData: this.isScanData,
      preserveTransform,
      oldArea: this.areaSquareMeters?.toFixed(2),
    });

    this.polygon = polygon;
    this.center = MathUtils.calculateCenter(polygon);
    this.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(polygon);
    if (!preserveTransform) {
      this.transform = MathUtils.createIdentityTransform();
      // } else {
      //   this.transform = newTransform;
    }
    if (updateWalls) {
      if (this.isScanData) {
        this.updateExistingWalls(oldPolygon, polygon);
      } else {
        // this.updateExistingWalls(oldPolygon, polygon);
        if (oldPolygon.length > 0) {
          this.updateExistingWalls(oldPolygon, polygon);
        } else {
          this.addExternalWalls();
        }
      }
    }
    this.status = 'active';
    if (!this.story) {
      this.story = 'default';
    }

    // Cập nhật các dữ liệu tính toán sau khi set polygon và walls
    this.updateCalculatedData();
  }
  private mapWallsToPolygonEdges(
    polygonPoints: Point2D[],
    walls: WallEntity[]
  ): Map<number, WallEntity> {
    const edgeMap = new Map<number, WallEntity>();
    // const tolerance = 0.1; // Tolerance for point comparison (meters/units)
    // const isSamePoint = (p1: Point2D, p2: Point2D) => {
    //   const dx = p1.x - p2.x;
    //   const dy = p1.y - p2.y;
    //   // console.log("[DEBUG IS SAME POINT] dx", dx);
    //   // console.log("[DEBUG IS SAME POINT] dy", dy);
    //   return Math.sqrt(dx * dx + dy * dy) < tolerance;
    // };

    walls.forEach(wall => {
      for (let i = 0; i < polygonPoints.length; i++) {
        const start = polygonPoints[i];
        const end = polygonPoints[(i + 1) % polygonPoints.length];
        // console.log("[DEBUG MAP WALLS TO POLYGON EDGES] start", wall.startPoint);
        // console.log("[DEBUG MAP WALLS TO POLYGON EDGES] end", wall.endPoint);
        const matchForward = this.isSamePoint(wall.startPoint, start) && this.isSamePoint(wall.endPoint, end);
        const matchBackward = this.isSamePoint(wall.startPoint, end) && this.isSamePoint(wall.endPoint, start);
        if (matchForward || matchBackward) {
          edgeMap.set(i, wall);
          break;
        }
      }
    });

    return edgeMap;
  }

  /**
   * Updates properties of existing external walls by mapping them from the old polygon to the new polygon.
   * Only updates walls that correspond to an edge in the old polygon.
   */
  private updateExistingWalls(oldPolygon: Point2D[], newPolygon: Point2D[]): void {
    const walls = this.wallEntities;
    if (walls.length === 0) return;
    const wallMap = this.mapWallsToPolygonEdges(oldPolygon, walls);
    const newPolygonTransform = MathUtils.applyTransform(newPolygon, this.transform);
    let diffIndex: number[] = [];
    if (newPolygonTransform.length > oldPolygon.length) {
      diffIndex = this.getDiffIndex(oldPolygon, newPolygonTransform);
    }
    const updatedWalls: WallEntity[] = [];
    const usedWallIds = new Set<string>();
    let mapIndex = 0;
    for (let i = 0; i < newPolygonTransform.length; i++) {
      let wall = wallMap.get(mapIndex);
      // if (!wall) continue;
      const start = newPolygonTransform[(i + 1) % newPolygonTransform.length];
      const end = newPolygonTransform[i];

      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;
      const length = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));

      // Calculate rotation angle depending on the new wall segment
      const angle = (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
      if (diffIndex.includes(i)) {
        // Nếu newPolygon dài hơn oldPolygon, tạo thêm wall cho các cạnh mới
        // if (newPolygon.length > oldPolygon.length) {
        wall = new WallEntity();
        wall.wallType = WallType.EXTERNAL;
        wall.isScanData = this.isScanData;
        wall.color = this.wallColor || WALL_COLOR;
        wall.thickness = WALL_THICKNESS;
        wall.scale = 100;
        wall.project_room_id = this.metaData.project_room_id;
      } else {
        mapIndex++;
      }

      if (wall) {
        wall.startPoint = { x: start.x, y: start.y };
        wall.endPoint = { x: end.x, y: end.y };
        wall.center = { x: centerX, y: centerY };
        wall.length = length;
      }

      // Update transform to match new geometry
      // NOTE: Do NOT update wall.rotation here to preserve serialization logic (it stores Room Rotation for scan data)
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY((angle * Math.PI) / 180);
      wallTransform.setPosition(centerX, 0, -centerY);
      if (wall) {
        wall.transform = wallTransform;
        updatedWalls.push(wall);
        usedWallIds.add(wall.identifier);
      }
    }

    // Giữ lại các tường INTERNAL không nằm trong polygon (ví dụ tường ngăn chia)
    const internalWalls = this.wallEntities.filter(w => w.wallType === WallType.INTERNAL && !usedWallIds.has(w.identifier));

    this.wallEntities = [...updatedWalls, ...internalWalls];
    // Nodes sẽ được build trong drawWalls() khi render
  }

  private getDiffIndex = (oldPolygon: Point2D[], newPolygon: Point2D[]) => {
    const diffIndex: number[] = [];
    newPolygon.forEach((newPoint, index) => {
      if (!oldPolygon.some(oldPoint => this.isSamePoint(oldPoint, newPoint))) {
        diffIndex.push(index);
      }
    });
    return diffIndex;
  }

  private isSamePoint = (p1: Point2D, p2: Point2D) => {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    const tolerance = 0.1;
    return Math.sqrt(dx * dx + dy * dy) < tolerance;
  };
  /**
   * Reset the shared global correction matrix when switching floors or reloading data.
   */
  public static resetGlobalCorrectionMatrix(): void {
    RoomEntity.globalCorrectionMatrix = null;
  }
  // ============================================================================
  // Polygon & Geometry
  // ============================================================================

  getAreaSquareMeters(): number {
    return this.areaSquareMeters;
  }

  /**
   * Cập nhật tất cả các dữ liệu tính toán (chu vi, diện tích, chiều dài cạnh)
   * Gọi các hàm từ MathUtils để tính toán
   */
  updateCalculatedData(): void {
    try {
      // console.log(`[RoomEntity.updateCalculatedData] START - Room: ${this.identifier || this.name}`, {
      //   hasPolygon: !!this.polygon,
      //   polygonLength: this.polygon?.length || 0,
      //   wallsCount: this.wallEntities?.length || 0,
      //   hasTransform: !!this.transform
      // });

      // Cập nhật diện tích (đã có sẵn)
      this.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(this.polygon);

      // Cập nhật chu vi sàn = tổng chiều dài các cạnh của polygon
      this.floorPerimeter = MathUtils.calculateFloorPerimeter(this.polygon, this.transform);

      // Cập nhật chu vi tường = tổng chiều dài các tường
      this.wallPerimeter = MathUtils.calculateWallPerimeter(this.wallEntities);

      // Cập nhật chiều dài các cạnh
      this.edgeLengths = MathUtils.calculatePolygonEdgeLengths(this.polygon, this.transform);

      // Lưu các dữ liệu tính toán vào attributes để có thể export/serialize
      if (!this.attributes) {
        this.attributes = {};
      }
      // Lưu các dữ liệu tính toán
      this.attributes.areaSquareMeters = this.areaSquareMeters;
      this.attributes.floorPerimeter = this.floorPerimeter;
      this.attributes.wallPerimeter = this.wallPerimeter;
      this.attributes.edgeLengths = this.edgeLengths.map(edge => ({
        polygon1: { x: edge.polygon1.x, y: edge.polygon1.y },
        polygon2: { x: edge.polygon2.x, y: edge.polygon2.y },
        length: edge.length
      }));
      this.attributes.wallsCount = this.wallEntities.length;
      this.attributes.polygonPointsCount = this.polygon.length;

      // Emit chu vi phòng (wallPerimeter) + room segment wall
      const eventBus = EventBus.getInstance();
      const wallPerimeterPayload = {
        roomId: this.identifier,
        roomName: this.name,
        segments: this.edgeLengths.map(edge => ({
          startPoint: { x: edge.polygon1.x, y: edge.polygon1.y },
          endPoint: { x: edge.polygon2.x, y: edge.polygon2.y },
          length: edge.length
        })),
        wallPerimeter: this.wallPerimeter
      };

      // Emit chu vi floor (perimeter)
      const floorPerimeterPayload = {
        roomId: this.identifier,
        roomName: this.name,
        perimeter: this.floorPerimeter
      };

      console.log(`[RoomEntity] [EMIT] room-wall-perimeter-changed - Room: ${this.identifier || this.name}`, {
        roomId: this.identifier,
        roomName: this.name,
        segmentsCount: wallPerimeterPayload.segments.length,
        segments: wallPerimeterPayload.segments,
        wallPerimeter: this.wallPerimeter.toFixed(2)
      });

      console.log(`[RoomEntity] [EMIT] room-floor-perimeter-changed - Room: ${this.identifier || this.name}`, {
        roomId: this.identifier,
        roomName: this.name,
        floorPerimeter: this.floorPerimeter.toFixed(2)
      });

      eventBus.emit('room-wall-perimeter-changed', wallPerimeterPayload);
      eventBus.emit('room-floor-perimeter-changed', floorPerimeterPayload);

      // Log kết quả tính toán - chỉ log 1 lần khi đã tính xong hết
      console.log(`[RoomEntity] Room: ${this.identifier || this.name}`, {
        identifier: this.identifier,
        name: this.name,
        id: this.id,
        areaSquareMeters: this.areaSquareMeters.toFixed(2),
        floorPerimeter: this.floorPerimeter.toFixed(2),
        wallPerimeter: this.wallPerimeter.toFixed(2),
        edgeLengths: this.edgeLengths.map(edge => ({
          polygon1: `(${edge.polygon1.x.toFixed(2)}, ${edge.polygon1.y.toFixed(2)})`,
          polygon2: `(${edge.polygon2.x.toFixed(2)}, ${edge.polygon2.y.toFixed(2)})`,
          length: edge.length.toFixed(2)
        })),
        wallsCount: this.wallEntities.length,
        polygonPointsCount: this.polygon.length,
      });

      console.log(`[RoomEntity] Chu vi sàn: ${this.floorPerimeter.toFixed(2)}m, Chu vi tường: ${this.wallPerimeter.toFixed(2)}m`);

      this.updateTextPosition();
    } catch (error) {
      console.error(`[RoomEntity.updateCalculatedData] ERROR - Room: ${this.identifier || this.name}`, error);
    }
  }

  /**
   * Lấy polygon points từ room.group (world coordinates)
   * Points trong Konva.Line là local coordinates (đối với group)
   * Cần áp dụng transform của group (position, rotation, scale) để có world coordinates
   * @returns Point2D[] | null - Polygon points trong world coordinates, hoặc null nếu không tìm thấy
   */
  getPolygonPoints(): Point2D[] | null {
    if (!this.group) {
      return null;
    }

    // Tìm Konva.Line bằng name (name là `${this.identifier}_room_shape`)
    const roomShape = this.group.findOne(`#${this.identifier}_room_shape`) as Konva.Line | undefined;

    // Nếu không tìm thấy bằng name, tìm bằng cách duyệt children để tìm Konva.Line đầu tiên
    if (!roomShape) {
      const children = this.group.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child instanceof Konva.Line && child.name().includes('room_shape')) {
          const line = child as Konva.Line;
          return this._applyGroupTransformToPoints(line.points());
        }
      }
      return null;
    }

    // Lấy points từ Konva.Line (flat array [x1, y1, x2, y2, ...])
    // Points là local coordinates (đối với group)
    const localPoints = roomShape.points();

    // Áp dụng transform của group để có world coordinates
    return this._applyGroupTransformToPoints(localPoints);
  }

  /**
   * Áp dụng transform của group (position, rotation, scale) lên points để có world coordinates
   * Transform order: scale → rotate → translate
   */
  private _applyGroupTransformToPoints(localPoints: number[]): Point2D[] {
    if (!this.group) {
      return [];
    }

    // Lấy transform từ group
    const groupPosition = this.group.position();
    const groupRotation = this.group.rotation(); // degrees
    const groupScaleX = this.group.scaleX();
    const groupScaleY = this.group.scaleY();

    // Convert rotation to radians
    const rotationRad = (groupRotation * Math.PI) / 180;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    // Apply transform: scale → rotate → translate
    const worldPoints: Point2D[] = [];
    for (let i = 0; i < localPoints.length; i += 2) {
      const localX = localPoints[i];
      const localY = localPoints[i + 1];

      // 1. Apply scale
      const scaledX = localX * groupScaleX;
      const scaledY = localY * groupScaleY;

      // 2. Apply rotation around origin (0, 0)
      const rotatedX = scaledX * cos - scaledY * sin;
      const rotatedY = scaledX * sin + scaledY * cos;

      // 3. Apply translation (group position)
      worldPoints.push({
        x: groupPosition.x + rotatedX,
        y: groupPosition.y + rotatedY
      });
    }

    return worldPoints;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Render room entity và trả về Konva.Group
   * @param eventBus - EventBus để emit events
   * @param scale - Scale factor
   * @param drawWalls - Có vẽ tường hay không (mặc định: true)
   * @returns Konva.Group chứa room shapes
   */
  render(scale: number, drawWalls: boolean = true): Konva.Group | null {
    console.log(`[RoomEntity.render] START - Room: ${this.identifier}, scale: ${scale}, drawWalls: ${drawWalls}`);
    this.scale = scale;
    this.createGroup(scale, drawWalls);
    console.log(`[RoomEntity.render] END - Room: ${this.identifier}, group: ${this.group ? 'created' : 'null'}`);
    return this.group;
  }

  /**
   * Create room group
   * @param scale - Scale factor
   * @param drawWalls - Có vẽ tường hay không (mặc định: true)
   */
  createGroup(scale: number, drawWalls?: boolean): void {
    console.log(`[RoomEntity.createGroup] START - Room: ${this.identifier}, scale: ${scale}, drawWalls: ${drawWalls}, wallEntities count: ${this.wallEntities.length}`);
    // Trích xuất dữ liệu transform
    const REDUCED_OPACITY = 0.5;
    const transformPoints = MathUtils.applyTransform(
      this.polygon,
      this.transform || []
    );

    const roomFillColor = this.backgroundColor || ROOM_COLOR_ACTIVE;

    // Preserve position và transform của group nếu đã tồn tại
    let preservedPosition = { x: 0, y: 0 };
    let preservedRotation = 0;
    let preservedScale = { x: 1, y: 1 };

    // Nếu group đã tồn tại, chỉ cập nhật id và các thuộc tính, không tạo mới
    if (this.group) {
      // Preserve position, rotation, scale trước khi update
      preservedPosition = this.group.position();
      preservedRotation = this.group.rotation();
      preservedScale = { x: this.group.scaleX(), y: this.group.scaleY() };

      // Đảm bảo id của group luôn là identifier
      this.group.id(this.identifier);
      this.group.name(`${this.identifier}_room_group`);
      this.group.draggable(true);
    } else {
      // Tạo group mới với id là identifier (không có scale vì đã được apply ở floorPlanGroup)
      this.group = new Konva.Group({
        id: this.identifier,
        draggable: true,
        name: `${this.identifier}_room_group`,
      });
    }
    // Nếu group đã tồn tại, xóa các children cũ trước khi thêm mới
    if (this.group && this.group.children.length > 0) {
      // Xóa tất cả children cũ (room shape và walls)
      this.group.destroyChildren();
    }

    // Restore position, rotation, scale sau khi update children
    if (this.group && preservedPosition.x !== 0 || preservedPosition.y !== 0) {
      this.group.position(preservedPosition);
      this.group.rotation(preservedRotation);
      this.group.scaleX(preservedScale.x);
      this.group.scaleY(preservedScale.y);
    }

    const roomShape = new Konva.Line({
      points: transformPoints.flatMap((p) => [p.x, p.y]),
      fill: roomFillColor,
      stroke: 'transparent',
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: true,
      id: `${this.identifier}_room_shape`, // Set id để có thể tìm bằng findOne(`#id`)
      name: `${this.identifier}_room_shape`,
      className: ROOM_NAME, // Thêm className để có thể tìm bằng .room-shape
    });
    this.group?.add(roomShape);
    // Chỉ vẽ tường nếu drawWalls = true
    if (drawWalls) {
      console.log(`[RoomEntity.createGroup] drawWalls=true, calling drawWalls(), wallEntities count: ${this.wallEntities.length}`);
      // buildNodes() sẽ được gọi trong drawWalls() và nodes sẽ được add vào group
      this.drawWalls();
    } else {
      console.log(`[RoomEntity.createGroup] drawWalls=false, skipping drawWalls()`);
    }

    // Luôn tính center từ transformPoints (world coordinates sau khi apply transform)
    // Điều này đảm bảo center luôn khớp với polygon đã được transform
    // Transform đã được cập nhật đúng trong handleRoomResizeEnd, nên center này sẽ đúng
    this.center = MathUtils.calculateCenter(transformPoints);
    let textCenter = MathUtils.calculateVisualCenter(transformPoints);
    const area =
      this.areaSquareMeters ||
      MathUtils.calculateArea(this.polygon);
    const areaText = area > 0 ? `${area.toFixed(2)} m²` : '';

    // --- Name label ---
    const label = new Konva.Text({
      x: textCenter.x,
      y: textCenter.y, // repositioned below
      text: this.name || 'Room',
      fontSize: 28,
      fontFamily: 'Arial',
      fontStyle: 'bold',
      fill: '#1e293b',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      name: 'room_label',
      id: `${this.identifier}_room_label`,
      scaleX: 1 / this.scale,
      scaleY: -1 / this.scale,
      lineHeight: 1.1,
    });

    // --- Area label (green badge style) ---
    const areaLabel = new Konva.Text({
      x: textCenter.x,
      y: textCenter.y, // repositioned below
      text: areaText,
      fontSize: 30,
      fontFamily: 'Arial',
      fontStyle: 'bold',
      fill: '#16a34a',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      name: 'room_area_label',
      id: `${this.identifier}_room_area_label`,
      scaleX: 1 / this.scale,
      scaleY: -1 / this.scale,
      lineHeight: 1.1,
    });

    // Stack: name above (higher world Y), area below (lower world Y)
    // gap = 8 font-pixels between the two labels
    const GAP = 8;
    const nameH = label.height();
    const areaH = areaLabel.height();
    label.y(textCenter.y + (areaH + GAP) / (2 * this.scale));
    areaLabel.y(textCenter.y - (nameH + GAP) / (2 * this.scale));

    label.offsetX(label.width() / 2);
    label.offsetY(nameH / 2);
    areaLabel.offsetX(areaLabel.width() / 2);
    areaLabel.offsetY(areaH / 2);

    this.label = label;
    this.areaLabel = areaLabel;
    this.group?.add(label);
    this.group?.add(areaLabel);

    // if(this.isScanData){
    //   this.group.opacity(REDUCED_OPACITY)
    //   this.group.draggable(false)
    // }
    // KHÔNG setup event handlers ở đây nữa
    // RoomHandler sẽ setup handlers khi render để đảm bảo transformer được hiển thị
    // this.setupEventHandlers(this.group, EventBus.getInstance());
  }

  /**
   * Create label text (name only — area is rendered in a separate areaLabel node)
   */
  private createLabelText(_area: number): string {
    return this.name || 'Room';
  }

  /**
   * Recalculate text position and content based on current polygon and transform.
   * This is useful when the polygon changes but we want to update the text without full re-render.
   */
  public updateTextPosition(): void {
    if (!this.group) return;

    const label = this.group.findOne('.room_label') as Konva.Text | undefined;
    const areaLabel = this.group.findOne('.room_area_label') as Konva.Text | undefined;
    if (!label) return;

    const transformPoints = MathUtils.applyTransform(
      this.polygon,
      this.transform || []
    );

    const textCenter = MathUtils.calculateVisualCenter(transformPoints);
    const area = this.areaSquareMeters || MathUtils.calculateArea(this.polygon);

    label.text(this.name || 'Room');
    label.x(textCenter.x);

    if (areaLabel) {
      const areaText = area > 0 ? `${area.toFixed(2)} m²` : '';
      areaLabel.text(areaText);
      areaLabel.x(textCenter.x);

      const GAP = 8;
      const nameH = label.height();
      const areaH = areaLabel.height();
      label.y(textCenter.y + (areaH + GAP) / (2 * this.scale));
      areaLabel.y(textCenter.y - (nameH + GAP) / (2 * this.scale));

      label.offsetX(label.width() / 2);
      label.offsetY(nameH / 2);
      areaLabel.offsetX(areaLabel.width() / 2);
      areaLabel.offsetY(areaH / 2);
    } else {
      label.y(textCenter.y);
      label.offsetX(label.width() / 2);
      label.offsetY(label.height() / 2);
    }
  }

  // ============================================================================
  // Label Scaling
  // ============================================================================

  /**
   * Update label scale based on stage scale
   * Ensures label maintains visually fixed size
   */
  public updateLabelScale(scale: number): void {
    this.scale = scale;
    if (this.label) {
      this.label.fontSize(28);
      this.label.scaleX(1 / scale);
      this.label.scaleY(-1 / scale);
    }
    if (this.areaLabel) {
      this.areaLabel.fontSize(30);
      this.areaLabel.scaleX(1 / scale);
      this.areaLabel.scaleY(-1 / scale);
    }
  }

  // ============================================================================
  // Walls
  // ============================================================================

  /**
   * Build nodes từ wall endpoints và tạo Konva.Rect nodes (hình vuông)
   * Sau khi sortWallsByPolygonOrder(), external walls đã có startPoint và endPoint từ polygon
   * Internal walls cũng đã được update nếu match với polygon
   * Merge các points gần nhau thành unique nodes và tạo Konva.Rect cho mỗi node
   * @returns Danh sách Konva.Rect nodes
   */
  private buildNodes(): Konva.Rect[] {
    this.nodes = [];
    const konvaRects: Konva.Rect[] = [];

    if (this.wallEntities.length === 0) {
      return konvaRects;
    }

    // Collect tất cả points từ wall endpoints
    // Sau sortWallsByPolygonOrder(), external walls đã có points từ polygon rồi
    const allPoints: Array<{ point: Point2D; wallId: string }> = [];
    // Thêm wall endpoints
    this.wallEntities.forEach(wall => {
      allPoints.push({ point: wall.startPoint, wallId: wall.identifier });
      allPoints.push({ point: wall.endPoint, wallId: wall.identifier });
    });

    // Merge các points gần nhau thành nodes
    // Sau sortWallsByPolygonOrder(), points đã được update từ polygon rồi
    // Tìm node gần nhất trong tolerance, nếu không có thì tạo node mới
    allPoints.forEach(({ point, wallId }) => {
      // Tìm node gần nhất trong tolerance
      let foundNode: RoomNode | null = null;
      for (const node of this.nodes) {
        const distance = MathUtils.calculateDistance(point, node.point);
        if (distance <= this.NODE_MERGE_TOLERANCE) {
          foundNode = node;
          break;
        }
      }

      if (foundNode) {
        // Thêm wallId vào node đã tồn tại (nếu chưa có)
        if (!foundNode.wallIds.includes(wallId)) {
          foundNode.wallIds.push(wallId);
        }
      } else {
        // Tạo node mới với điểm chính xác từ polygon
        const nodeId = `${this.identifier}_node_${this.nodes.length}`;
        const newNode: RoomNode = {
          id: nodeId,
          point: point,
          wallIds: [wallId]
        };
        this.nodes.push(newNode);

        // Tạo Konva.Rect cho node mới (hình vuông)
        // Lấy nodeRadius từ wall đầu tiên (tất cả walls có cùng nodeRadius)
        const nodeRadius = this.wallEntities[0]?.nodeRadius || 5;
        const nodeSize = (nodeRadius * 2) / this.scale;
        const konvaRect = new Konva.Rect({
          x: point.x,
          y: point.y,
          offsetX: nodeSize / 2,
          offsetY: nodeSize / 2,
          width: nodeSize,
          height: nodeSize,
          fill: '#666666',
          stroke: WALL_NODE_STROKE_COLOR,
          strokeWidth: 1 / this.scale,
          listening: false,
          name: `${nodeId} room-node`,
          id: nodeId,
          wallIds: [wallId],
          draggable: true,
          strokeScaleEnabled: false,
          visible: false,
        });

        konvaRects.push(konvaRect);
      }
    });
    return konvaRects;
  }

  /**
   * Get nodes list (public API)
   */
  getNodes(): RoomNode[] {
    return this.nodes;
  }

  /**
   * Get node by id
   * @param nodeId - Node identifier
   * @returns RoomNode nếu tìm thấy, undefined nếu không tìm thấy
   */
  getNodeById(nodeId: string): RoomNode | undefined {
    return this.nodes.find(node => node.id === nodeId);
  }

  private drawWalls(): void {
    // console.log(`[RoomEntity.drawWalls] START - Room: ${this.identifier}`);
    const walls = this.wallEntities;

    // console.log(`[RoomEntity.drawWalls] Room: ${this.identifier}, Walls count: ${walls.length}, isScanData: ${this.isScanData}, this.scale: ${this.scale}`);

    if (walls.length === 0) {
      // console.warn(`[RoomEntity.drawWalls] No walls to draw for room: ${this.identifier}`);
      return;
    }

    let wallLines: Konva.Line[] = [];
    walls.forEach((wall, index) => {
      // console.log(`[RoomEntity.drawWalls] Processing wall ${index}: thickness=${wall.thickness}, scale=${wall.scale || 'undefined'}, isVisible=${wall.isVisible}`);
      const startPoint = wall.startPoint;
      const endPoint = wall.endPoint;

      // Tính wall thickness dựa trên scale
      // Vì strokeScaleEnabled mặc định = true, Konva sẽ tự động scale stroke theo stage zoom
      // Nên chỉ cần tính base thickness, không cần cập nhật khi zoom
      // Sử dụng wall.scale thay vì this.scale để đảm bảo thickness đúng cho cả wall từ JSON và wall vẽ mới
      const wallScale = wall.scale || this.scale;
      const wallThickness = wall.thickness / wallScale;
      // console.log('wallThickness: ', wallThickness);
      let wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
        stroke: this.wallColor,
        strokeWidth: wallThickness,
        lineCap: 'square',
        lineJoin: 'miter',
        listening: true,
        name: `${wall.identifier}_wall_line`,
        id: wall.identifier,
        opacity: wall.isVisible ? 1 : 0, // Respect wall visibility
        // Không set strokeScaleEnabled (mặc định = true) để Konva tự động scale theo stage zoom
        // Giống như RoomRenderer để đảm bảo wall tự động to lên khi zoom in
      });

      // Lưu reference konvaLine vào WallEntity để có thể xử lý hover/visibility
      wall.konvaLine = wallLine;
      // Lưu màu gốc từ room
      wall.color = this.wallColor;

      wallLines.push(wallLine);
    });

    // Add wall lines
    wallLines.forEach((wallLine => this.group?.add(wallLine)));

    // Build nodes và lấy Konva.Rect nodes
    // Nodes đã có identifier là node.id (không phải wall.identifier)
    const konvaRects = this.buildNodes();
    konvaRects.forEach((konvaRect) => {
      this.group?.add(konvaRect);
    });

    // Log removed - không cần thiết và làm rối console
    // console.log('[RoomEntity.drawWalls] room group:', this.group);
    // console.log('[RoomEntity.drawWalls] room group children:', this.group?.children);
    // console.log('[RoomEntity.drawWalls] room wallEntities:', this.wallEntities);
  }

  /**
   * Sort walls theo thứ tự polygon
   * Sắp xếp lại wallEntities dựa trên polygon order và update các properties
   */
  sortWallsByPolygonOrder(): void {
    if (!this.polygon || this.polygon.length < 3) {
      console.warn('[RoomEntity.sortWallsByPolygonOrder] Cannot sort walls: polygon has less than 3 points');
      return;
    }

    // Apply transform để có world coordinates
    const worldPolygon = MathUtils.applyTransform(this.polygon, this.transform);
    const tolerance = 0.1;
    const sortedWalls: WallEntity[] = [];
    const usedWalls = new Set<WallEntity>();

    // Duyệt qua các cạnh của polygon
    for (let i = 0; i < worldPolygon.length; i++) {
      const start = worldPolygon[i];
      const end = worldPolygon[(i + 1) % worldPolygon.length];

      // Tìm wall có startPoint và endPoint gần trùng với start và end
      let matchedWall: WallEntity | null = null;
      let isReversed = false;

      for (const wall of this.wallEntities) {
        if (usedWalls.has(wall)) continue;

        // Kiểm tra forward match (startPoint = start, endPoint = end)
        const forwardMatch =
          Math.abs(wall.startPoint.x - start.x) < tolerance &&
          Math.abs(wall.startPoint.y - start.y) < tolerance &&
          Math.abs(wall.endPoint.x - end.x) < tolerance &&
          Math.abs(wall.endPoint.y - end.y) < tolerance;

        // Kiểm tra reverse match (startPoint = end, endPoint = start)
        const reverseMatch =
          Math.abs(wall.startPoint.x - end.x) < tolerance &&
          Math.abs(wall.startPoint.y - end.y) < tolerance &&
          Math.abs(wall.endPoint.x - start.x) < tolerance &&
          Math.abs(wall.endPoint.y - start.y) < tolerance;

        if (forwardMatch) {
          matchedWall = wall;
          isReversed = false;
          break;
        } else if (reverseMatch) {
          matchedWall = wall;
          isReversed = true;
          break;
        }
      }

      if (matchedWall) {
        // Match cả 2 điểm với polygon edge → External wall
        // Luôn luôn gán startPoint và endPoint từ polygon để đảm bảo map chính xác: polygon[i] -> startPoint, polygon[i+1] -> endPoint
        matchedWall.startPoint = { x: start.x, y: start.y };
        matchedWall.endPoint = { x: end.x, y: end.y };

        // Tính toán lại các properties từ polygon points
        const centerX = (start.x + end.x) / 2;
        const centerY = (start.y + end.y) / 2;
        const length = Math.sqrt(
          Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
        );
        const angle = (-Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;

        // Update wall properties
        matchedWall.center = { x: centerX, y: centerY };
        matchedWall.length = length;
        // KHÔNG update thickness

        // Update transform
        const wallTransform = new THREE.Matrix4();
        wallTransform.makeRotationY((angle * Math.PI) / 180);
        wallTransform.setPosition(centerX, 0, -centerY);
        matchedWall.transform = wallTransform;
        matchedWall.rotation = angle;

        // Phân loại: match cả 2 điểm = External
        matchedWall.wallType = WallType.EXTERNAL;

        // Update name và identifier theo index mới
        matchedWall.name = `${this.name}_wall_${i}`;
        matchedWall.identifier = `${this.identifier}_wall_${i}`;

        sortedWalls.push(matchedWall);
        usedWalls.add(matchedWall);
      } else {
        // Log chi tiết để debug khi không tìm thấy matching wall
        console.warn(`[RoomEntity.sortWallsByPolygonOrder] Cannot find matching wall for polygon edge ${i}`, {
          roomId: this.identifier,
          roomName: this.name,
          polygonEdge: {
            start: { x: start.x.toFixed(3), y: start.y.toFixed(3) },
            end: { x: end.x.toFixed(3), y: end.y.toFixed(3) }
          },
          availableWalls: this.wallEntities.map((w, idx) => ({
            index: idx,
            startPoint: { x: w.startPoint.x.toFixed(3), y: w.startPoint.y.toFixed(3) },
            endPoint: { x: w.endPoint.x.toFixed(3), y: w.endPoint.y.toFixed(3) },
            length: w.length?.toFixed(3),
            used: usedWalls.has(w)
          })),
          totalWalls: this.wallEntities.length,
          totalPolygonEdges: worldPolygon.length,
          tolerance: tolerance
        });
      }
    }

    // Xử lý các walls không match cả 2 điểm với polygon edges (chỉ match 1 điểm hoặc không match) → Internal walls
    const internalWalls: WallEntity[] = [];
    this.wallEntities.forEach(wall => {
      if (!usedWalls.has(wall)) {
        // Kiểm tra xem có match 1 điểm với polygon không
        let startPointMatched = false;
        let endPointMatched = false;
        let matchedStartPolygonPoint: Point2D | null = null;
        let matchedEndPolygonPoint: Point2D | null = null;

        // Tìm match cho startPoint và endPoint với tất cả polygon points
        for (const polygonPoint of worldPolygon) {
          const startMatch = Math.abs(wall.startPoint.x - polygonPoint.x) < tolerance &&
            Math.abs(wall.startPoint.y - polygonPoint.y) < tolerance;
          const endMatch = Math.abs(wall.endPoint.x - polygonPoint.x) < tolerance &&
            Math.abs(wall.endPoint.y - polygonPoint.y) < tolerance;

          if (startMatch && !startPointMatched) {
            startPointMatched = true;
            matchedStartPolygonPoint = polygonPoint;
          }
          if (endMatch && !endPointMatched) {
            endPointMatched = true;
            matchedEndPolygonPoint = polygonPoint;
          }
        }

        // Nếu match 1 điểm, update điểm đó từ polygon point
        if (startPointMatched && matchedStartPolygonPoint) {
          wall.startPoint = { x: matchedStartPolygonPoint.x, y: matchedStartPolygonPoint.y };
        }
        if (endPointMatched && matchedEndPolygonPoint) {
          wall.endPoint = { x: matchedEndPolygonPoint.x, y: matchedEndPolygonPoint.y };
        }

        // Tính lại các properties sau khi update point
        if (startPointMatched || endPointMatched) {
          const centerX = (wall.startPoint.x + wall.endPoint.x) / 2;
          const centerY = (wall.startPoint.y + wall.endPoint.y) / 2;
          const length = Math.sqrt(
            Math.pow(wall.endPoint.x - wall.startPoint.x, 2) +
            Math.pow(wall.endPoint.y - wall.startPoint.y, 2)
          );
          const angle = (-Math.atan2(wall.endPoint.y - wall.startPoint.y, wall.endPoint.x - wall.startPoint.x) * 180) / Math.PI;

          wall.center = { x: centerX, y: centerY };
          wall.length = length;
          wall.rotation = angle;

          // Update transform
          const wallTransform = new THREE.Matrix4();
          wallTransform.makeRotationY((angle * Math.PI) / 180);
          wallTransform.setPosition(centerX, 0, -centerY);
          wall.transform = wallTransform;
        }

        // Phân loại: chỉ match 1 điểm hoặc không match = Internal
        wall.wallType = WallType.INTERNAL;
        internalWalls.push(wall);
      }
    });

    // Update wallEntities: external walls (đã sắp xếp theo polygon order) + internal walls
    this.wallEntities = [...sortedWalls, ...internalWalls];

    const externalCount = sortedWalls.length;
    const internalCount = internalWalls.length;
    console.log(`[RoomEntity.sortWallsByPolygonOrder] Sorted ${externalCount} external walls, ${internalCount} internal walls for room: ${this.identifier}`);

    // Nodes sẽ được build trong drawWalls() khi render
  }

  /**
   * Add external walls to room from polygon
   * Tạo WallEntity cho mỗi cạnh của polygon và add vào this.entities
   */
  addExternalWalls(): void {
    if (!this.polygon || this.polygon.length < 3) {
      console.warn('[RoomEntity] Cannot create walls: polygon has less than 3 points');
      return;
    }

    // console.log(`[RoomEntity.addExternalWalls] Room: ${this.identifier}, Polygon points: ${this.polygon.length}`);

    // Xóa walls cũ trước khi tạo mới để tránh duplicate
    this.wallEntities = [];

    // Apply transform to get world coordinates (same as updateExistingWalls does)
    const worldPolygon = MathUtils.applyTransform(this.polygon, this.transform);

    // Duyệt qua các cạnh của polygon
    for (let i = 0; i < worldPolygon.length; i++) {
      const start = worldPolygon[i];
      const end = worldPolygon[(i + 1) % worldPolygon.length];

      // Tính toán thông tin wall (using world coordinates)
      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;
      const length = Math.sqrt(
        Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
      );

      // Tính rotation angle (degrees)
      const angle = (-Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;

      // Tạo transform matrix từ center và rotation (using world coordinates)
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY((angle * Math.PI) / 180);
      wallTransform.setPosition(centerX, 0, -centerY);

      // Ensure project_room_id exists for user-drawn rooms
      if (!this.metaData.project_room_id) {
        this.metaData.project_room_id = uuidv4();
      }

      // Tạo WallEntity
      const wallEntity = new WallEntity();

      // Set basic properties (using world coordinates)
      wallEntity.wallType = WallType.EXTERNAL;
      wallEntity.isScanData = this.isScanData; // Inherit isScanData from parent room
      wallEntity.startPoint = { x: start.x, y: start.y };
      wallEntity.endPoint = { x: end.x, y: end.y };
      wallEntity.center = { x: centerX, y: centerY };
      wallEntity.length = length;
      wallEntity.metaData.project_room_id = this.metaData.project_room_id;
      wallEntity.thickness = WALL_THICKNESS;
      wallEntity.color = this.wallColor || WALL_COLOR;
      wallEntity.scale = this.scale;
      wallEntity.transform = wallTransform;

      // Set parent relationship
      wallEntity.parentIdentifier = this.identifier;
      wallEntity.parent = this;

      // Set name và identifier
      wallEntity.name = `${this.name}_wall_${i}`;
      wallEntity.identifier = `${this.identifier}_wall_${i}`;
      wallEntity.object_id = uuidv4();
      // Add vào wallEntities list
      this.wallEntities.push(wallEntity);
    }

    // Nodes sẽ được build trong drawWalls() khi render
    // console.log(`[RoomEntity.addExternalWalls] Created ${this.wallEntities.length} walls for room: ${this.identifier}`);
  }
  public addWallsFromJson(items: NewFormatItem[]): void {
    console.log(`[RoomEntity.addWallsFromJson] Room: ${this.identifier}, Items count: ${items.length}`);
    items.forEach(item => {
      // console.log('item transform:', item.annotation.transform);
    });
    // Clear walls cũ trước khi add mới
    this.wallEntities = [];
    for (let i = 0; i < items.length; i++) {
      const wall: NewFormatItem = items[i];

      // Check if wall is scan data
      const isScanData = wall.annotation.isScanData !== false;

      let transform: THREE.Matrix4;
      let rotation: number;

      if (isScanData && RoomEntity.needRotation) {
        // Scan data: Apply room rotation and mirror
        rotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(wall.annotation.transform, rotation));
        const mirrorMatrix = new THREE.Matrix4().makeScale(-1, 1, -1);
        transform.premultiply(mirrorMatrix);
      } else {
        // User data: Transform is already correct, just load it
        transform = new THREE.Matrix4().fromArray(wall.annotation.transform);
        rotation = MathUtils.getRotationFromMatrix(wall.annotation.transform);
      }

      const wallEntity = new WallEntity();
      wallEntity.wallType = WallType.EXTERNAL;
      wallEntity.isScanData = isScanData;
      wallEntity.length = wall.annotation.dimensions ? wall.annotation.dimensions[0] : 0;
      wallEntity.thickness = WALL_THICKNESS;
      wallEntity.height = wall.annotation.dimensions ? wall.annotation.dimensions[2] : 0;
      wallEntity.color = this.wallColor || WALL_COLOR;
      wallEntity.scale = this.scale;
      // Load isVisible from JSON, default to true if not present
      wallEntity.isVisible = wall.annotation.isVisible !== undefined ? wall.annotation.isVisible : true;

      wallEntity.parentIdentifier = this.identifier;
      wallEntity.parent = this;
      wallEntity.object_id = wall.id.toString() || '';
      wallEntity.metaData.project_room_id = wall.project_room_id ? wall.project_room_id.toString() : null;
      wallEntity.name = `${this.name}_wall_${i}`;
      wallEntity.identifier = `${this.identifier}_wall_${i}`;

      // Lưu rotation gốc từ room (quan trọng để revert đúng khi save)
      // KHÔNG tính từ transform sau mirror vì mirror sẽ làm thay đổi rotation
      wallEntity.rotation = rotation;
      wallEntity.transform = transform;
      const { center, startPoint, endPoint } = wallEntity.calculateWallPoint();
      wallEntity.startPoint = startPoint
      wallEntity.endPoint = endPoint
      wallEntity.center = center;
      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = wall;
      wallEntity.attributes = attributes;
      wallEntity.isRemoved = wall.annotation.isRemoved;
      // Add vào wallEntities list thay vì entities
      wallEntity.object_id = wall.id.toString() || '';
      wallEntity.metaData.project_room_id = wall.project_room_id ? wall.project_room_id.toString() : null;
      this.wallEntities.push(wallEntity);
    }
    this.wallEntities.forEach(wall => {
      console.log('wall transform:', wall.transform.toArray());
    });
    // this.sortWallsByPolygonOrder();
    console.log(`[RoomEntity.addWallsFromJson] Created ${this.wallEntities.length} walls for room: ${this.identifier}`);
  }

  /**
   * Load walls from annotation.walls data (simplified format from room annotation)
   * This is called when room JSON contains walls data in annotation.walls
   * @returns Array of removed WallEntities
   */
  public loadWallsFromAnnotation(wallsData: any[]) {
    // Clear existing walls
    this.wallEntities = [];

    for (let i = 0; i < wallsData.length; i++) {
      const wallData = wallsData[i];

      const wallEntity = new WallEntity();
      wallEntity.identifier = wallData.id || `${this.identifier}_wall_${i}`;
      wallEntity.wallType = wallData.type === 'internal' ? WallType.INTERNAL : WallType.EXTERNAL;
      wallEntity.isScanData = wallData.isScanData !== false;
      wallEntity.length = wallData.length || 0;
      wallEntity.thickness = wallData.thickness || WALL_THICKNESS;
      wallEntity.height = wallData.height || 0;
      wallEntity.color = this.wallColor || WALL_COLOR;
      wallEntity.scale = wallData.scale || this.scale;
      wallEntity.isVisible = wallData.isVisible !== false;
      wallEntity.isRemoved = wallData.isRemoved;
      wallEntity.parentIdentifier = wallData.parentRoomId || this.identifier;
      wallEntity.parent = this;
      wallEntity.name = `${this.name}_wall_${i}`;

      // Set transform
      if (wallData.transform && Array.isArray(wallData.transform)) {
        // Apply room rotation and mirror for scan data
        if (wallEntity.isScanData) {
          const rotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
          const transform = new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(wallData.transform, rotation));
          const mirrorMatrix = new THREE.Matrix4().makeScale(-1, 1, -1);
          transform.premultiply(mirrorMatrix);
          wallEntity.transform = transform;
          wallEntity.rotation = rotation;
        } else {
          wallEntity.transform = new THREE.Matrix4().fromArray(wallData.transform);
          wallEntity.rotation = MathUtils.getRotationFromMatrix(wallData.transform);
        }
      } else {
        wallEntity.transform = new THREE.Matrix4();
        wallEntity.rotation = wallData.rotation || 0;
      }

      // Set points from wallData or calculate from transform
      if (wallData.startPoint && wallData.endPoint && wallData.center) {
        wallEntity.startPoint = { x: wallData.startPoint.x, y: wallData.startPoint.y };
        wallEntity.endPoint = { x: wallData.endPoint.x, y: wallData.endPoint.y };
        wallEntity.center = { x: wallData.center.x, y: wallData.center.y };
      } else {
        const { center, startPoint, endPoint } = wallEntity.calculateWallPoint();
        wallEntity.startPoint = startPoint;
        wallEntity.endPoint = endPoint;
        wallEntity.center = center;
      }

      // Check if wall is removed
      this.wallEntities.push(wallEntity);
    }
  }
  addFittingsFromJson(items: NewFormatItem[]) {
    console.log(`[RoomEntity.addFittingsFromJson] Adding ${items.length} fittings to room ${this.identifier}`);
    for (let i = 0; i < items.length; i++) {
      const fitting: NewFormatItem = items[i];
      const matrixArray = fitting.annotation.transform;
      let transform = new THREE.Matrix4().fromArray(matrixArray)
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
        Math.PI;
      // Apply room rotation to fitting transform
      const isScanData = fitting.annotation.isScanData;

      if ((isScanData === undefined || isScanData === true) && RoomEntity.needRotation) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(fitting.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }
      // console.log('fittingEntity transform 1:', transform.toArray());
      // console.log('fittingEntity transform 2:', fitting.annotation.transform);
      // const fittingEntity = new FittingEntity();
      // fittingEntity.id = fitting.element_master_id ?? 0;
      // // const item_type = fitting.annotation.item_type == "door" ? Category.DOOR: Category.OPENING;
      // fittingEntity.category = Category.FITTING;
      // fittingEntity.width = fitting.annotation.dimensions ? 100*fitting.annotation.dimensions[0] : 0;
      // fittingEntity.height= 80;
      // fittingEntity.parentIdentifier = this.identifier;
      // fittingEntity.parent = this;
      // fittingEntity.name = `${this.name}_fitting_${i}`;
      // fittingEntity.identifier = `${this.identifier}_fitting_${i}`;
      //
      console.log('fittingEntity transform 1:', transform.toArray());
      console.log('fittingEntity transform 2:', fitting.annotation.transform);
      const fittingEntity = new FittingEntity();
      fittingEntity.id = fitting.element_master_id ?? 0;
      // const item_type = fitting.annotation.item_type == "door" ? Category.DOOR: Category.OPENING;
      fittingEntity.category = Category.FITTING;
      fittingEntity.width = fitting.annotation.dimensions ? 100 * fitting.annotation.dimensions[0] : 20;
      // fittingEntity.height = fitting.annotation.dimensions ? 100*fitting.annotation.dimensions[1] : 99;
      fittingEntity.height = 80;

      fittingEntity.parentIdentifier = this.identifier;
      fittingEntity.parent = this;
      fittingEntity.name = `${this.name}_fitting_${i}`;
      fittingEntity.identifier = `${this.identifier}_fitting_${i}`;
      fittingEntity.isRemoved = fitting.annotation.isRemoved;

      // Lưu rotation gốc từ room (quan trọng để revert đúng khi save)
      // Transform chỉ được apply room rotation, nên khi save chỉ cần revert room rotation
      fittingEntity.rotation = rotation;
      fittingEntity.transform = transform;

      const categoryId = fitting.element_master_id ? fitting.element_master_id : 10043;
      fittingEntity.imagePath = getLocalImageUrl(categoryId, Category.FITTING) || "/Icon/master_icon/fittings/10043_fitting.svg";
      if ((isScanData === undefined || isScanData === true) && RoomEntity.needRotation) {
        fittingEntity.center = MathUtils.getCenterRevert(transform);
      } else if (isScanData === false) {
        fittingEntity.center = MathUtils.getCenterRevertY(transform);
      } else if (RoomEntity.needRotation === false) {
        fittingEntity.center = MathUtils.getCenter(transform);
      }
      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = fitting;
      fittingEntity.attributes = attributes;

      fittingEntity.object_id = fitting.id.toString() || '';
      fittingEntity.metaData.project_room_id = fitting.project_room_id ? fitting.project_room_id.toString() : null;
      fittingEntity.object_id = fitting.id.toString() || '';
      fittingEntity.metaData.project_room_id = fitting.project_room_id ? fitting.project_room_id.toString() : null;
      fittingEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(fittingEntity);
    }
  }
  addWindowsFromJson(items: NewFormatItem[]) {

    for (let i = 0; i < items.length; i++) {
      const window: NewFormatItem = items[i];
      const matrixArray = window.annotation.transform;
      let transform = new THREE.Matrix4().fromArray(matrixArray)
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) /
        Math.PI;

      const isScanData = window.annotation.isScanData;

      if ((isScanData === undefined || isScanData === true) && RoomEntity.needRotation) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(window.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }
      console.log('windowEntity transform 1:', transform.toArray());
      console.log('windowEntity transform 2:', window.annotation.transform);
      const windowEntity = new WindowEntity();
      windowEntity.category = Category.WINDOW;
      windowEntity.id = window.element_master_id ?? 0;
      windowEntity.width = window.annotation.dimensions ? 100 * window.annotation.dimensions[0] : 200;
      windowEntity.height = 10;
      windowEntity.parentIdentifier = this.identifier;
      windowEntity.parent = this;
      windowEntity.name = `${this.name}_window_${i}`;
      windowEntity.identifier = `${this.identifier}_window_${i}`;
      windowEntity.isRemoved = window.annotation.isRemoved;
      // Lưu rotation gốc từ room (quan trọng để revert đúng khi save)
      // Transform chỉ được apply room rotation, nên khi save chỉ cần revert room rotation
      windowEntity.rotation = rotation;
      windowEntity.transform = transform;

      const categoryId = window.element_master_id ? window.element_master_id : 10043;
      windowEntity.imagePath = getLocalImageUrl(categoryId, Category.WINDOW) || "/Icon/master_icon/windows/10043_window.svg";
      if ((isScanData === undefined || isScanData === true) && RoomEntity.needRotation) {
        windowEntity.center = MathUtils.getCenterRevert(transform);
      } else if (isScanData === false) {
        windowEntity.center = MathUtils.getCenterRevertY(transform);
      } else if (RoomEntity.needRotation === false) {
        windowEntity.center = MathUtils.getCenter(transform);
      }

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = window;
      windowEntity.attributes = attributes;

      windowEntity.object_id = window.id.toString() || '';
      windowEntity.metaData.project_room_id = window.project_room_id ? window.project_room_id.toString() : null;
      windowEntity.object_id = window.id.toString() || '';
      windowEntity.metaData.project_room_id = window.project_room_id ? window.project_room_id.toString() : null;
      windowEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(windowEntity);
    }

  }
  addItems(items: NewFormatItem[]) {
    // Group items by type
    const itemsByType: { [key: string]: NewFormatItem[] } = {};
    console.log('items:', items);
    items.forEach(item => {
      const itemType = item.annotation?.item_type;
      if (itemType) {
        if (!itemsByType[itemType]) {
          itemsByType[itemType] = [];
        }
        itemsByType[itemType].push(item);
      }
    });

    // Process each type
    if (itemsByType[Category.WALL]) {
      this.addWallsFromJson(itemsByType[Category.WALL]);
    }

    if (itemsByType[Category.FITTING] || itemsByType[Category.DOOR] || itemsByType[Category.OPENING]) {
      const fittings = [
        ...(itemsByType[Category.FITTING] || []),
        ...(itemsByType[Category.DOOR] || []),
        ...(itemsByType[Category.OPENING] || [])
      ];
      this.addFittingsFromJson(fittings);
    }

    if (itemsByType[Category.WINDOW]) {
      this.addWindowsFromJson(itemsByType[Category.WINDOW]);
    }

    if (itemsByType[Category.STAIR]) {
      this.addStairsFromJson(itemsByType[Category.STAIR]);
    }

    if (itemsByType[Category.EQUIPMENT]) {
      this.addEquipmentsFromJson(itemsByType[Category.EQUIPMENT]);
    }

    if (itemsByType[Category.ELECTRICAL]) {
      this.addElectricalsFromJson(itemsByType[Category.ELECTRICAL]);
    }

    if (itemsByType[Category.VENTILATION_EQUIPMENT]) {
      this.addVentilationEquipmentsFromJson(itemsByType[Category.VENTILATION_EQUIPMENT]);
    }

    if (itemsByType[Category.OBJECT]) {
      this.addObjectsFromJson(itemsByType[Category.OBJECT]);
    }

    if (itemsByType[Category.STRUCTURE]) {
      this.addStructuresFromJson(itemsByType[Category.STRUCTURE]);
    }
  }

  /**
   * Add stairs from JSON items
   */
  addStairsFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const stair: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(stair.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = stair.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(stair.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const stairEntity = new StairEntity();
      stairEntity.category = Category.STAIR;
      stairEntity.id = stair.id;
      stairEntity.width = stair.annotation.dimensions ? 100 * stair.annotation.dimensions[0] : 0;
      stairEntity.height = stair.annotation.dimensions ? 100 * stair.annotation.dimensions[1] : 0;
      stairEntity.parentIdentifier = this.identifier;
      stairEntity.parent = this;
      stairEntity.name = `${this.name}_stair_${i}`;
      stairEntity.identifier = `${this.identifier}_stair_${i}`;
      stairEntity.rotation = rotation;
      stairEntity.transform = transform;
      stairEntity.isRemoved = stair.annotation.isRemoved;
      const categoryId = stair.element_master_id ? stair.element_master_id : 10025;
      stairEntity.imagePath = getLocalImageUrl(categoryId, Category.STAIR) || "/Icon/Stair_SVG/10025_stair.svg";

      stairEntity.center = { x: -100 * transform.elements[12], y: -100 * transform.elements[14] };

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = stair;
      stairEntity.attributes = attributes;

      stairEntity.object_id = stair.id.toString() || '';
      stairEntity.metaData.project_room_id = stair.project_room_id ? stair.project_room_id.toString() : null;
      stairEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(stairEntity);
    }
  }

  /**
   * Add equipments from JSON items
   */
  addEquipmentsFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const equipment: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(equipment.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = equipment.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(equipment.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const equipmentEntity = new EquipmentEntity();
      equipmentEntity.category = Category.EQUIPMENT;
      equipmentEntity.id = equipment.id;
      equipmentEntity.width = equipment.annotation.dimensions ? 100 * equipment.annotation.dimensions[0] : 0;
      equipmentEntity.height = equipment.annotation.dimensions ? 100 * equipment.annotation.dimensions[1] : 0;
      equipmentEntity.parentIdentifier = this.identifier;
      equipmentEntity.parent = this;
      equipmentEntity.name = `${this.name}_equipment_${i}`;
      equipmentEntity.identifier = `${this.identifier}_equipment_${i}`;
      equipmentEntity.rotation = rotation;
      equipmentEntity.transform = transform;
      equipmentEntity.isRemoved = equipment.annotation.isRemoved;
      const categoryId = equipment.element_master_id ? equipment.element_master_id : 10060;
      equipmentEntity.imagePath = getLocalImageUrl(categoryId, Category.EQUIPMENT) || "/Icon/master_icon/equipment/10060_equipment.svg";

      equipmentEntity.center = { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = equipment;
      equipmentEntity.attributes = attributes;

      equipmentEntity.object_id = equipment.id.toString() || '';
      equipmentEntity.metaData.project_room_id = equipment.project_room_id ? equipment.project_room_id.toString() : null;
      equipmentEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(equipmentEntity);
    }
  }

  /**
   * Add electricals from JSON items
   */
  addElectricalsFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const electrical: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(electrical.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = electrical.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(electrical.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const electricalEntity = new ElectricalEntity();
      electricalEntity.category = Category.ELECTRICAL;
      electricalEntity.id = electrical.id;
      electricalEntity.width = electrical.annotation.dimensions ? 100 * electrical.annotation.dimensions[0] : 0;
      electricalEntity.height = electrical.annotation.dimensions ? 100 * electrical.annotation.dimensions[1] : 0;
      electricalEntity.parentIdentifier = this.identifier;
      electricalEntity.parent = this;
      electricalEntity.name = `${this.name}_electrical_${i}`;
      electricalEntity.identifier = `${this.identifier}_electrical_${i}`;
      electricalEntity.rotation = rotation;
      electricalEntity.transform = transform;
      electricalEntity.isScanData = isScanData ? isScanData : true;
      const categoryId = electrical.element_master_id ? electrical.element_master_id : 10080;
      electricalEntity.imagePath = getLocalImageUrl(categoryId, Category.ELECTRICAL) || "/Icon/master_icon/electrical/10080_electrical.svg";

      electricalEntity.center = { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };
      electricalEntity.isRemoved = electrical.annotation.isRemoved;
      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = electrical;
      electricalEntity.attributes = attributes;

      electricalEntity.object_id = electrical.id.toString() || '';
      electricalEntity.metaData.project_room_id = electrical.project_room_id ? electrical.project_room_id.toString() : null;
      // electricalEntity.isScanData = isScanData ? isScanData : true; // Already added by user, ensuring consistency
      electricalEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(electricalEntity);
    }
  }

  /**
   * Add ventilation equipments from JSON items
   */
  addVentilationEquipmentsFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const ventilation: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(ventilation.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = ventilation.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(ventilation.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const ventilationEntity = new VentilationEquipmentEntity();
      ventilationEntity.category = Category.VENTILATION_EQUIPMENT;
      ventilationEntity.id = ventilation.id;
      ventilationEntity.width = ventilation.annotation.dimensions ? 100 * ventilation.annotation.dimensions[0] : 0;
      ventilationEntity.height = ventilation.annotation.dimensions ? 100 * ventilation.annotation.dimensions[1] : 0;
      ventilationEntity.parentIdentifier = this.identifier;
      ventilationEntity.parent = this;
      ventilationEntity.name = `${this.name}_ventilation_${i}`;
      ventilationEntity.identifier = `${this.identifier}_ventilation_${i}`;
      ventilationEntity.rotation = rotation;
      ventilationEntity.transform = transform;

      const categoryId = ventilation.element_master_id ? ventilation.element_master_id : 10070;
      ventilationEntity.imagePath = getLocalImageUrl(categoryId, Category.VENTILATION_EQUIPMENT) || "/Icon/master_icon/ventilation/10070_ventilation.svg";
      ventilationEntity.isRemoved = ventilation.annotation.isRemoved;
      ventilationEntity.center = { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = ventilation;
      ventilationEntity.attributes = attributes;

      ventilationEntity.object_id = ventilation.id.toString() || '';
      ventilationEntity.metaData.project_room_id = ventilation.project_room_id ? ventilation.project_room_id.toString() : null;
      ventilationEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(ventilationEntity);
    }
  }

  /**
   * Add objects from JSON items
   */
  addObjectsFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const object: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(object.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = object.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(object.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const objectEntity = new ObjectEntity();
      objectEntity.category = Category.OBJECT;
      objectEntity.id = object.id;
      objectEntity.width = object.annotation.dimensions ? 100 * object.annotation.dimensions[0] : 0;
      objectEntity.height = object.annotation.dimensions ? 100 * object.annotation.dimensions[1] : 0;
      objectEntity.parentIdentifier = this.identifier;
      objectEntity.parent = this;
      objectEntity.name = `${this.name}_object_${i}`;
      objectEntity.identifier = `${this.identifier}_object_${i}`;
      objectEntity.rotation = rotation;
      objectEntity.transform = transform;
      objectEntity.isRemoved = object.annotation.isRemoved;
      const categoryId = object.element_master_id ? object.element_master_id : 10090;
      objectEntity.imagePath = getLocalImageUrl(categoryId, Category.OBJECT) || "/Icon/master_icon/objects/10090_object.svg";
      objectEntity.center = { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = object;
      objectEntity.attributes = attributes;

      objectEntity.object_id = object.id.toString() || '';
      objectEntity.metaData.project_room_id = object.project_room_id ? object.project_room_id.toString() : null;
      objectEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(objectEntity);
    }
  }

  /**
   * Add structures from JSON items
   */
  addStructuresFromJson(items: NewFormatItem[]): void {
    for (let i = 0; i < items.length; i++) {
      const structure: NewFormatItem = items[i];
      let transform = new THREE.Matrix4().fromArray(structure.annotation.transform);
      let rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;

      const isScanData = structure.annotation.isScanData;

      if (isScanData === undefined || isScanData === true) {
        const roomRotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
        transform = new THREE.Matrix4().fromArray(
          MathUtils.rotateMatrix(structure.annotation.transform, roomRotation)
        );
        rotation = -(Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      }

      const structureEntity = new StructureEntity();
      structureEntity.category = Category.STRUCTURE;
      structureEntity.id = structure.id;
      structureEntity.width = structure.annotation.dimensions ? 100 * structure.annotation.dimensions[0] : 0;
      structureEntity.height = structure.annotation.dimensions ? 100 * structure.annotation.dimensions[1] : 0;
      structureEntity.parentIdentifier = this.identifier;
      structureEntity.parent = this;
      structureEntity.name = `${this.name}_structure_${i}`;
      structureEntity.identifier = `${this.identifier}_structure_${i}`;
      structureEntity.rotation = rotation;
      structureEntity.transform = transform;

      const categoryId = structure.element_master_id ? structure.element_master_id : 10100;
      structureEntity.imagePath = getLocalImageUrl(categoryId, Category.STRUCTURE) || "/Icon/master_icon/structure/10100_structure.svg";
      structureEntity.isRemoved = structure.annotation.isRemoved;

      structureEntity.center = { x: 100 * transform.elements[12], y: -100 * transform.elements[14] };

      // Extract all properties from NewFormatItem except annotation
      const { annotation, ...attributes } = structure;
      structureEntity.attributes = attributes;

      structureEntity.object_id = structure.id.toString() || '';
      structureEntity.metaData.project_room_id = structure.project_room_id ? structure.project_room_id.toString() : null;
      structureEntity.isScanData = isScanData !== undefined ? isScanData : true;
      this.entities.add(structureEntity);
    }
  }

  getVisibleWalls(): WallEntity[] {
    return this.wallEntities.filter(wall => wall.isVisible);
  }

  getHiddenWalls(): WallEntity[] {
    return this.wallEntities.filter(wall => !wall.isVisible);
  }

  public setVisibleWallNodes(visible: boolean, wallId: string): void {
    this.nodes.forEach((node) => {
      if (!visible) {
        if (node.wallIds.includes(wallId)) {
          node.wallIds = node.wallIds.filter((id) => id !== wallId);
        }
      } else {
        node.wallIds.push(wallId);
      }
    });
    const nodeGroup = this.group?.find('.room-node');
    nodeGroup?.forEach((node: Konva.Node) => {
      if (!visible) {
        if (node.attrs.wallIds.includes(wallId)) {
          node.attrs.wallIds = node.attrs.wallIds.filter((id: string) => id !== wallId);
        }
        if (!this.checkVisibleWallNodes(node)) {
          node.hide();
        }
      } else {
        node.show();
      }
    });
  }

  public checkVisibleWallNodes(node: Konva.Node): boolean {
    return node.attrs.wallIds.length > 0;
  }
}
