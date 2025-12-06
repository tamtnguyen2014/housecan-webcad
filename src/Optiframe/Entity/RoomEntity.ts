import { Category, RoomItem } from '../../Services';
import { BaseEntity } from './BaseEntity';
import { IRoom } from '../Interfaces/IRoom';
import { IEntityCollection } from '../Interfaces/IEntityCollection';
import { IEntity } from '../Interfaces/IEntity';
import { EntityCollection } from './EntityCollection';
import { Point2D } from '../Utils/MathUtils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import Konva from 'konva';
import { MathUtils } from '../Utils/MathUtils';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { StructureKey } from '../../Services';
import { WallEntity } from './WallEntity';
import { IGroupEntity } from '../Properties/IGroupEntity';
import * as THREE from 'three';
import { WallType } from '../Types/WallTypes';
import { WALL_NODE_COLOR, WALL_NODE_STROKE_COLOR } from './WallEntity';
import { RawRoomData } from '../../FloorPlan/types';
import { IDraw } from '../Properties/IDraw';
import { NewFormatItem } from '../../FloorPlan/types/Data';
import { ROOM_ID_MAP } from '../../Services/Interfaces/Item';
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
  constructor() {
    super();
  }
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
      
      // Lưu TẤT CẢ các trường từ item vào attributes để giữ nguyên khi resize
      // Bao gồm: id, identifier, key, name_en, name_ja, background_color, wall_color, file_url, và các trường khác
      if (!this.attributes) {
        this.attributes = {};
      }
      
      // Lưu tất cả các trường từ item vào attributes (override nếu đã có để đảm bảo luôn cập nhật)
      // Sử dụng Object.assign để copy tất cả các trường từ item
      Object.assign(this.attributes, {
        id: item.id,
        identifier: this.identifier,
        key: item.key,
        name_en: item.name_en,
        name_ja: item.name_ja,
        background_color: item.background_color,
        wall_color: item.wall_color,
        file_url: item.file_url,
        // Copy tất cả các trường khác từ item (nếu có)
        ...Object.fromEntries(
          Object.entries(item).filter(([key]) => 
            !['id', 'identifier', 'key', 'name_en', 'name_ja', 'background_color', 'wall_color', 'file_url'].includes(key)
          )
        ),
      });
      
    }else{
      this.id = item.id;
      this.isScanData = true;

      if (item.element_master_id != null && ROOM_ID_MAP[item.element_master_id]) {
        const roomInfo = ROOM_ID_MAP[item.element_master_id];
        this.name = roomInfo.name_en || roomInfo.name_ja;
      } else {
        const defaultRoom = ROOM_ID_MAP[10002];
        this.name = defaultRoom ? (defaultRoom.name_en || defaultRoom.name_ja) : 'Room';
      }

      this.category = Category.ROOM; 
      this.imagePath = ''; 

      this.wallColor = this.wallColor || ViewerConfig.COLORS.WALL; 
      this.backgroundColor = ''; 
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

      if (!this.attributes) {
        this.attributes = {};
      }

      Object.assign(this.attributes, {
        id: item.id,
        identifier: this.identifier,
        type: item.type,
        created_at: item.created_at,
        updated_at: item.updated_at,
        project_id: item.project,
        element_master_id: item.element_master_id,
        name: this.name, 
        ...item.annotation
      });
      
      this.rotation = MathUtils.getRotationFromMatrix(this.attributes.transform); 
      this.transform=new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(this.attributes.transform, this.rotation));
      this.transform.elements[2]=-this.transform.elements[2];
      this.transform.elements[6]=-this.transform.elements[6];
      this.transform.elements[14]=-this.transform.elements[14];
    }
    
    
    // Log một lần duy nhất với tất cả thông tin
    console.log('[ROOM] setEntityByItem - RoomEntity created:', {
      id: this.attributes.id,
      identifier: this.attributes.identifier,
      key: this.attributes.key,
      name_en: this.attributes.name_en,
      name_ja: this.attributes.name_ja,
      background_color: this.attributes.background_color,
      wall_color: this.attributes.wall_color,
      file_url: this.attributes.file_url,
      // Log thêm các trường khác nếu có
      ...(Object.keys(this.attributes).length > 8 ? { 
        otherAttributes: Object.keys(this.attributes).filter(key => 
          !['id', 'identifier', 'key', 'name_en', 'name_ja', 'background_color', 'wall_color', 'file_url'].includes(key)
        )
      } : {}),
    });
  }
  /**
   * Set polygon và tính toán các properties liên quan
   * @param polygon - Array of Point2D
   */
  setPolygon(polygon: Point2D[], preserveTransform: boolean = false): void {
    // Set polygon
    this.polygon = polygon;
    
    // Tính toán center và area
    this.center = MathUtils.calculateCenter(polygon);
    this.areaSquareMeters = MathUtils.calculateAreaInSquareMeters(polygon);
    
    // Đảm bảo attributes tồn tại
    if (!this.attributes) {
      this.attributes = {};
    }
    
    // LUÔN lưu polygon, center, và areaSquareMeters vào attributes (cả khi preserveTransform = true)
    // Điều này đảm bảo polygon được lưu lại sau khi resize
    this.attributes.polygon = polygon.map(p => ({ x: p.x, y: p.y }));
    this.attributes.center = { x: this.center.x, y: this.center.y };
    this.attributes.areaSquareMeters = this.areaSquareMeters;
    
    // Chỉ set transform mới nếu không preserve (khi tạo room mới)
    if (!preserveTransform) {
      // Set transform (identity transform tại origin)
      this.transform = MathUtils.createIdentityTransform();
      
      // Tạo referenceOriginTransform từ center để giữ vị trí gốc khi rotate
      const centerX = this.center.x;
      const centerY = this.center.y;
      const refTransform = new THREE.Matrix4();
      refTransform.setPosition(centerX, 0, centerY); // X, Y (Z trong 3D = Y trong 2D)
      const referenceOriginTransform = new Array(16);
      refTransform.toArray(referenceOriginTransform);
      
      // Lưu vào attributes
      this.attributes.referenceOriginTransform = referenceOriginTransform;
      console.log(`[ROOM] Created referenceOriginTransform from center:`, { centerX, centerY, identifier: this.identifier });
    } else {
      // Khi resize, giữ nguyên transform và referenceOriginTransform
      // Đảm bảo attributes không bị reset, giữ nguyên tất cả các trường từ setEntityByItem
      console.log(`[ROOM] Preserving transform and referenceOriginTransform during resize`, {
        identifier: this.identifier,
        id: this.id,
        category: this.category,
        name: this.name,
        backgroundColor: this.backgroundColor,
        wallColor: this.wallColor,
        imagePath: this.imagePath,
        hasAttributes: !!this.attributes,
        attributesKeys: Object.keys(this.attributes || {}),
        polygon: this.attributes.polygon,
        center: this.attributes.center,
        areaSquareMeters: this.attributes.areaSquareMeters,
      });
      
      // Kiểm tra các trường quan trọng trong attributes
      const requiredFields = ['id', 'identifier', 'key', 'name_en', 'name_ja'];
      const missingFields = requiredFields.filter(field => !this.attributes[field]);
      if (missingFields.length > 0) {
        console.warn(`[ROOM] ⚠️ Missing required fields in attributes during resize:`, missingFields);
      }
    }
    
    // Set status và story (giữ nguyên khi resize)
    this.status = 'active';
    // Giữ nguyên story hiện tại nếu đã có, không reset về 'default'
    if (!this.story) {
      this.story = 'default';
    }
    
    // Tạo external walls từ polygon
    this.addExternalWalls();
  }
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
  /**
   * Render room entity và trả về Konva.Group
   * @param eventBus - EventBus để emit events
   * @param scale - Scale factor
   * @param drawWalls - Có vẽ tường hay không (mặc định: true)
   * @returns Konva.Group chứa room shapes
   */
  render(scale: number, drawWalls: boolean = true): Konva.Group | null {
    this.scale = scale;
    this.createGroup(drawWalls);      
    return this.group;
  }

  /**
   * Create room group
   * @param drawWalls - Có vẽ tường hay không (mặc định: true)
   */
  createGroup(drawWalls: boolean = true): void {
    // Trích xuất dữ liệu transform
    const transformPoints = MathUtils.applyTransform(
      this.polygon,
      this.transform || []
    );
    console.log('Transform points in createGroup: ', transformPoints);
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
      this.drawWalls();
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
    // KHÔNG setup event handlers ở đây nữa
    // RoomHandler sẽ setup handlers khi render để đảm bảo transformer được hiển thị
    // this.setupEventHandlers(this.group, EventBus.getInstance());
  }

  /**
   * Draw room walls
   */
  private drawWalls(): void {
    const walls =
      this.entities.getTypes<WallEntity>(WallEntity)?.filter((wall) => wall.wallType === WallType.EXTERNAL) || [];
    
    let nodes: Konva.Circle[] = [];
    let wallLines: Konva.Line[]=[];
    walls.forEach((wall) => {
      const startPoint = wall.startPoint;
      const endPoint = wall.endPoint;

      let wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y], 
        stroke: this.wallColor,
        strokeWidth: wall.thickness,
        lineCap: 'round',
        lineJoin: 'round',
        listening: true,
        name: `${wall.identifier}_wall_line`,
        id: wall.identifier,
        strokeScaleEnabled: false,
      });

      wallLines.push(wallLine);
      let node = new Konva.Circle({
        x: wall.startPoint.x,
        y: wall.startPoint.y,
        radius: wall.nodeRadius / this.scale, // Dùng this.scale thay vì wall.scale
        fill: WALL_NODE_COLOR,
        stroke: WALL_NODE_STROKE_COLOR,
        strokeWidth: 1 / this.scale, // Dùng this.scale thay vì wall.scale
        listening: true, // Nodes có thể interactive
        name: `${wall.identifier}_wall_node room-node`,
        id: `${wall.identifier}_wall_node`,
        draggable: true,
        strokeScaleEnabled: false,
      });
      nodes.push(node);
    });

    
    wallLines.forEach((wallLine => this.group?.add(wallLine)));
    nodes.forEach((node) => this.group?.add(node));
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

    // Xóa walls cũ trước khi tạo mới để tránh duplicate
    const existingWalls = this.entities.getTypes<WallEntity>(WallEntity) || [];
    existingWalls.forEach((wall) => {
      if (wall.parentIdentifier === this.identifier) {
        this.entities.remove(wall);
      }
    });

    // Duyệt qua các cạnh của polygon
    for (let i = 0; i < this.polygon.length; i++) {
      const start = this.polygon[i];
      const end = this.polygon[(i + 1) % this.polygon.length];

      // Tính toán thông tin wall
      const centerX = (start.x + end.x) / 2;
      const centerY = (start.y + end.y) / 2;
      const length = Math.sqrt(
        Math.pow(end.x - start.x, 2) + Math.pow(end.y - start.y, 2)
      );

      // Tính rotation angle (degrees)
      const angle = (-Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;

      // Tạo transform matrix từ center và rotation
      const wallTransform = new THREE.Matrix4();
      wallTransform.makeRotationY((angle * Math.PI) / 180);
      wallTransform.setPosition(centerX, 0, -centerY);

      // Tạo WallEntity
      const wallEntity = new WallEntity();
      
      // Set basic properties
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

      // Add vào entities collection
      this.entities.add(wallEntity);
    }
  }
  public addWallsFromJson(items: NewFormatItem[]): void{

    for(let i =0;i<items.length ;i++){
      const wall: NewFormatItem = items[i];
      const rotation = MathUtils.getRotationFromMatrix(this.attributes.transform)
      const transform=new THREE.Matrix4().fromArray(MathUtils.rotateMatrix(wall.annotation.transform,rotation));
      
      const wallEntity = new WallEntity();
      wallEntity.wallType = WallType.EXTERNAL;
      wallEntity.length = wall.annotation.dimensions ? wall.annotation.dimensions[0] : 0;
      wallEntity.thickness = wall.annotation.dimensions ? wall.annotation.dimensions[1] : 0;
      wallEntity.height= wall.annotation.dimensions ? wall.annotation.dimensions[2] : 0;
      wallEntity.color = WALL_COLOR;
      wallEntity.scale = this.scale;
      
      wallEntity.parentIdentifier = wall.annotation.parentIdentifier || '';
      wallEntity.parent = this;

      wallEntity.name = `${this.name}_wall_${i}`;
      wallEntity.identifier = `${this.identifier}_wall_${i}`;

      wallEntity.rotation = (Math.atan2(transform.elements[8], transform.elements[10]) * 180) / Math.PI;
      wallEntity.transform= transform;
      const {center, startPoint, endPoint}= wallEntity.calculateWallPoint();
      wallEntity.startPoint=startPoint
      wallEntity.endPoint = endPoint
      wallEntity.center = center;
      this.entities.add(wallEntity);
    }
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

  /**
   * Setup event handlers cho room container
   */
  private setupEventHandlers(
    containerGroup: Konva.Group,
    eventBus: EventBus
  ): void {
    containerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      e.cancelBubble = true;
      eventBus.emit('room-clicked', {
        roomId: this.identifier,
        room: this,
      });
    });

    containerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      // Drag start logic
    });

    containerGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      // Drag move logic
    });

    containerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      eventBus.emit('room-dragged', {
        roomId: this.identifier,
        delta: { x: e.target.x(), y: e.target.y() },
      });
    });

    containerGroup.on(
      'contextmenu',
      (e: Konva.KonvaEventObject<PointerEvent>) => {
        e.evt.preventDefault();
        eventBus.emit('room-context-menu', {
          roomId: this.identifier,
          top: e.evt.clientY,
          left: e.evt.clientX,
        });
      }
    );
  }
  
}
