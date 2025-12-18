import { Category, RoomItem, StructureKey } from '../../Services';
import { ROOM_ID_MAP } from '../Utils/RoomIdMap';
import { BaseEntity, EntityCollection, WallEntity, WALL_NODE_COLOR, WALL_NODE_STROKE_COLOR } from './';
import { IRoom, IEntityCollection, IEntity } from '../Interfaces';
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

// Node interface đơn giản
export interface RoomNode {
  id: string;
  point: Point2D;
  wallIds: string[]; // Danh sách wall IDs kết nối với node này
}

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
  nodes: RoomNode[] = []; // Danh sách nodes (điểm kết nối)
  private readonly NODE_MERGE_TOLERANCE = 0.1; // Tolerance để merge nodes gần nhau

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

  setEntityByItem(item: RoomItem):void;
  setEntityByItem(item: NewFormatItem):void;
  setEntityByItem(item: RoomItem | NewFormatItem) {
    if('file_url' in item){
      super.setEntityByItem(item as RoomItem);
      this.wallColor = item.wall_color || '';
      this.backgroundColor = item.background_color || '';
      this.entities = new EntityCollection<IEntity>();
      this.polygon = [];
      this.status = 'active';
      this.isScanData = false;
      
    }else{
      this.id = item.project_room_id || 0;
      this.isScanData = true;
      console.log('item.element_master_id: ', item.element_master_id);
      if (item.element_master_id != null && ROOM_ID_MAP[item.element_master_id]) {
        const roomInfo = ROOM_ID_MAP[item.element_master_id];
        this.name = roomInfo.name_en || roomInfo.name_ja;
        // Set màu từ ROOM_ID_MAP
        this.wallColor = roomInfo.wall_color || ViewerConfig.COLORS.WALL;
        this.backgroundColor = roomInfo.background_color || '';
        console.log(`[RoomEntity.setEntityByItem] Mapped room id ${item.element_master_id}: name=${this.name}, wallColor=${this.wallColor}, backgroundColor=${this.backgroundColor}`);
      } else {
        this.name = item.annotation.sections?.[0]?.label || 'Room';
        // Fallback về màu mặc định nếu không tìm thấy trong ROOM_ID_MAP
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
      this.attributes = (item as any).attributes || {};
      
      // Đọc transform từ item.annotation trực tiếp
      const transform = item.annotation?.transform;
      if (transform) {
        this.rotation = MathUtils.getRotationFromMatrix(transform); 
        this.transform=new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(transform, this.rotation));
        this.transform.elements[2]=-this.transform.elements[2];
        this.transform.elements[6]=-this.transform.elements[6];
        this.transform.elements[14]=-this.transform.elements[14];
      }
    }
  }


  /**
   * Set polygon và tính toán các properties liên quan
   * @param polygon - Array of Point2D
   */
  setPolygon(polygon: Point2D[], preserveTransform: boolean, oldTransform:THREE.Matrix4, newTransform:THREE.Matrix4 ): void {
    const oldPolygon = MathUtils.applyTransform(
      this.polygon,
      oldTransform
    );
    this.polygon = polygon;
    this.center = MathUtils.calculateCenter(polygon);
    this.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(polygon);
    if (!preserveTransform) {
      this.transform = MathUtils.createIdentityTransform();
    }
    
    if(this.isScanData){
      this.updateExistingWalls(oldPolygon,polygon);
    }else{
      this.addExternalWalls();
    }
    this.status = 'active';
    if (!this.story) {
      this.story = 'default';
    }
  }
  private mapWallsToPolygonEdges(
    polygonPoints: Point2D[], 
    walls: WallEntity[]
  ): Map<number, WallEntity> {
    const edgeMap = new Map<number, WallEntity>();
    const tolerance = 0.1; // Tolerance for point comparison (meters/units)

    const isSamePoint = (p1: Point2D, p2: Point2D) => {
      const dx = p1.x - p2.x;
      const dy = p1.y - p2.y;
      return Math.sqrt(dx * dx + dy * dy) < tolerance;
    };

    walls.forEach(wall => {
      for (let i = 0; i < polygonPoints.length; i++) {
        const start = polygonPoints[i];
        const end = polygonPoints[(i + 1) % polygonPoints.length];

        const matchForward = isSamePoint(wall.startPoint, start) && isSamePoint(wall.endPoint, end);
        const matchBackward = isSamePoint(wall.startPoint, end) && isSamePoint(wall.endPoint, start);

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

    const newPolygonTransform=MathUtils.applyTransform(newPolygon,this.transform);
    for (let i = 0; i < newPolygonTransform.length; i++) {
      const wall = wallMap.get(i);
      if (!wall) continue;

      const start = newPolygonTransform[i];
      const end = newPolygonTransform[(i + 1) % newPolygonTransform.length];

      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;
      const length = Math.sqrt(Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2));
      
      wall.startPoint = { x: start.x, y: start.y };
      wall.endPoint = { x: end.x, y: end.y };
      wall.center = { x: centerX, y: centerY };
      wall.length = length;
      
    }
    // Nodes sẽ được build trong drawWalls() khi render
  }
  // ============================================================================
  // Polygon & Geometry
  // ============================================================================

  getAreaSquareMeters():number{
    return this.areaSquareMeters;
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
      stroke: ROOM_BORDER_COLOR,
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
    const area =
      this.areaSquareMeters ||
      MathUtils.calculateArea(this.polygon);
    const labelText = this.createLabelText(area);

    const label = new Konva.Text({
      x: this.center.x,
      y: this.center.y,
      text: labelText,
      fontSize: 14 / this.scale,
      fontFamily: 'Arial',
      fill: '#333',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      scaleY: -1,
      lineHeight: 1.1,
    });

    label.offsetX(label.width() / 2);
    label.offsetY(label.height() / 2);
    this.group?.add(label);

    // if(this.isScanData){
    //   this.group.opacity(REDUCED_OPACITY)
    //   this.group.draggable(false)
    // }
    // KHÔNG setup event handlers ở đây nữa
    // RoomHandler sẽ setup handlers khi render để đảm bảo transformer được hiển thị
    // this.setupEventHandlers(this.group, EventBus.getInstance());
  }

  /**
   * Create label text
   */
  private createLabelText(area: number): string {
    const lines = [this.name || 'Room'];
    if (area > 0) {
      lines.push(`${area.toFixed(2)} m²`);
    }
    return lines.join('\n');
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
          x: point.x - nodeSize / 2,
          y: point.y - nodeSize / 2,
          width: nodeSize,
          height: nodeSize,
          fill: '#666666',
          stroke: WALL_NODE_STROKE_COLOR,
          strokeWidth: 1 / this.scale,
          listening: true,
          name: `${nodeId} room-node`,
          id: nodeId,
          draggable: true,
          strokeScaleEnabled: false,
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
    console.log(`[RoomEntity.drawWalls] START - Room: ${this.identifier}`);
    const walls = this.wallEntities;
    
    console.log(`[RoomEntity.drawWalls] Room: ${this.identifier}, Walls count: ${walls.length}, isScanData: ${this.isScanData}, this.scale: ${this.scale}`);
    
    if (walls.length === 0) {
      console.warn(`[RoomEntity.drawWalls] No walls to draw for room: ${this.identifier}`);
      return;
    }
    
    let wallLines: Konva.Line[]=[];
    walls.forEach((wall, index) => {
      console.log(`[RoomEntity.drawWalls] Processing wall ${index}: thickness=${wall.thickness}, scale=${wall.scale || 'undefined'}`);
      const startPoint = wall.startPoint;
      const endPoint = wall.endPoint;

      // Tính wall thickness dựa trên scale
      // Vì strokeScaleEnabled mặc định = true, Konva sẽ tự động scale stroke theo stage zoom
      // Nên chỉ cần tính base thickness, không cần cập nhật khi zoom
      // Sử dụng wall.scale thay vì this.scale để đảm bảo thickness đúng cho cả wall từ JSON và wall vẽ mới
      const wallScale = wall.scale || this.scale;
      const wallThickness = wall.thickness / wallScale;
      console.log('wallThickness: ', wallThickness);
      let wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y], 
        stroke: this.wallColor,
        strokeWidth: wallThickness,
        lineCap: 'square',
        lineJoin: 'miter',
        listening: true,
        name: `${wall.identifier}_wall_line`,
        id: wall.identifier,
        // Không set strokeScaleEnabled (mặc định = true) để Konva tự động scale theo stage zoom
        // Giống như RoomRenderer để đảm bảo wall tự động to lên khi zoom in
      });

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
    console.log(`[RoomEntity.drawWalls] room walls: ${this.group}`);
    console.log(`[RoomEntity.drawWalls] room walls: ${this.group?.children}`);
    console.log(`[RoomEntity.drawWalls] room walls: ${this.wallEntities}`);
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
        console.warn(`[RoomEntity.sortWallsByPolygonOrder] Cannot find matching wall for polygon edge ${i}`);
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

    console.log(`[RoomEntity.addExternalWalls] Room: ${this.identifier}, Polygon points: ${this.polygon.length}`);
    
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

      // Tạo WallEntity
      const wallEntity = new WallEntity();
      
      // Set basic properties (using world coordinates)
      wallEntity.wallType = WallType.EXTERNAL;
      wallEntity.startPoint = { x: start.x, y: start.y };
      wallEntity.endPoint = { x: end.x, y: end.y };
      wallEntity.center = { x: centerX, y: centerY };
      wallEntity.length = length;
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

      // Add vào wallEntities list
      this.wallEntities.push(wallEntity);
    }
    
    // Nodes sẽ được build trong drawWalls() khi render
    console.log(`[RoomEntity.addExternalWalls] Created ${this.wallEntities.length} walls for room: ${this.identifier}`);
  }
  public addWallsFromJson(items: NewFormatItem[]): void{
    console.log(`[RoomEntity.addWallsFromJson] Room: ${this.identifier}, Items count: ${items.length}`);
    
    // Clear walls cũ trước khi add mới
    this.wallEntities = [];

    for(let i =0;i<items.length ;i++){
      const wall: NewFormatItem = items[i];
      // Đọc rotation từ this.transform thay vì từ this.attributes.transform
      const rotation = this.rotation || MathUtils.getRotationFromMatrix(this.transform.toArray());
      const transform=new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(wall.annotation.transform,rotation));
      
      const wallEntity = new WallEntity();
      wallEntity.wallType = WallType.EXTERNAL;
      wallEntity.length = wall.annotation.dimensions ? wall.annotation.dimensions[0] : 0;
      // Sử dụng wall thickness của room vẽ mới (WALL_THICKNESS) thay vì tính từ dimensions
      wallEntity.thickness = WALL_THICKNESS;
      wallEntity.height= wall.annotation.dimensions ? wall.annotation.dimensions[2] : 0;
      // Sử dụng wallColor từ room (đã được set từ ROOM_ID_MAP dựa trên element_master_id)
      wallEntity.color = this.wallColor || WALL_COLOR;
      wallEntity.scale = this.scale;
      
      wallEntity.parentIdentifier = this.identifier;
      wallEntity.parent = this;

      wallEntity.name = `${this.name}_wall_${i}`;
      wallEntity.identifier = `${this.identifier}_wall_${i}`;

      wallEntity.rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      wallEntity.transform=transform;
      const {center, startPoint, endPoint}= wallEntity.calculateWallPoint();
      wallEntity.startPoint=startPoint
      wallEntity.endPoint = endPoint
      wallEntity.center = center;
      
      // Add vào wallEntities list thay vì entities
      this.wallEntities.push(wallEntity);
    }
    this.sortWallsByPolygonOrder();
    console.log(`[RoomEntity.addWallsFromJson] Created ${this.wallEntities.length} walls for room: ${this.identifier}`);
  }

}
