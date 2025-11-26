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
// Constants
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_NAME = 'room-shape';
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
  constructor() {
    super();
  }

  setEntityByItem(item: RoomItem) {
    super.setEntityByItem(item);
    this.wallColor = item.wall_color || '';
    this.backgroundColor = item.background_color || '';
    this.entities = new EntityCollection<IEntity>();
    this.polygon = [];
    this.status = 'active';
  }

  /**
   * Render room entity và trả về Konva.Group
   * @param eventBus - EventBus để emit events
   * @param scale - Scale factor
   * @returns Konva.Group chứa room shapes
   */
  render(eventBus: EventBus, scale: number): Konva.Group {
    const roomContainerGroup = new Konva.Group({
      id: this.identifier,
      draggable: true,
    });

    // Apply transform lên polygon
    const transformPoints = MathUtils.applyTransform(
      this.polygon,
      this.transform
    );

    // Get room color
    const roomFillColor = this.backgroundColor || ROOM_COLOR_ACTIVE;

    // Create room shape
    const roomShape = new Konva.Line({
      points: transformPoints.flatMap((p) => [p.x, p.y]),
      fill: this.status === 'cancelled' ? ROOM_COLOR_CANCELLED : roomFillColor,
      stroke: this.wallColor || ROOM_BORDER_COLOR,
      strokeWidth: 2 / scale,
      closed: true,
      listening: true,
      name: ROOM_NAME,
    });

    // roomContainerGroup.add(roomShape);

    // // Draw walls
    // this.drawWalls(roomContainerGroup, scale);

    // Draw label
    const center = MathUtils.calculateCenter(transformPoints);
    const area =
      this.areaSquareMeters ||
      MathUtils.calculateAreaInSquareMeters(this.polygon);
    const labelText = this.createLabelText(area);

    const label = new Konva.Text({
      x: center.x,
      y: center.y,
      text: labelText,
      fontSize: 14 / scale,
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
    roomContainerGroup.add(label);

    // Setup event handlers
    this.setupEventHandlers(roomContainerGroup, eventBus);

    return roomContainerGroup;
  }

  /**
   * Create room group
   */
  createGroup(eventBus: EventBus): void {
    // Trích xuất dữ liệu transform
    const transformPoints = MathUtils.applyTransform(
      this.polygon,
      this.transform || []
    );
    console.log('Transform points in createGroup: ', transformPoints);
    const roomFillColor = ROOM_COLOR_ACTIVE;
    this.group = new Konva.Group({
      id: this.identifier,
      draggable: true,
      name: `${this.identifier}_room_group`,
      scaleX: this.scale,
      scaleY: -this.scale,
    });
    const roomShape = new Konva.Line({
      points: transformPoints.flatMap((p) => [p.x, p.y]),
      fill: roomFillColor,
      stroke: ROOM_BORDER_COLOR,
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: true,
      name: `${this.identifier}_room_shape`,
    });
    this.group?.add(roomShape);
    this.drawWalls();

    this.center = MathUtils.calculateCenter(transformPoints);
    const area =
      this.areaSquareMeters ||
      MathUtils.calculateAreaInSquareMeters(this.polygon);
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

    // Setup event handlers
    this.setupEventHandlers(this.group, eventBus);
  }

  /**
   * Draw room walls
   */
  private drawWalls(): void {
    // Logic draw walls từ this.entities hoặc this.polygon
    // Room-specific logic
    const walls =
      this.entities.getTypes<WallEntity>(WallEntity)?.filter((wall) => wall.wallType === WallType.EXTERNAL) || [];

    let nodes: Konva.Circle[] = [];

    const nodeRadius = 0.05;
    walls.forEach((wall) => {
      let start = wall.startPoint;
      let end = wall.endPoint;
      let wallLine = new Konva.Line({
        points: [start.x, start.y, end.x, end.y],
        stroke: this.wallColor,
        strokeWidth: wall.thickness / wall.scale,
        lineCap: 'round',
        lineJoin: 'round',
        listening: true, // Walls có thể interactive
        name: `${wall.identifier}_wall_line`,
        id: wall.identifier,
      });
      this.group?.add(wallLine);
      let node = new Konva.Circle({
        x: wall.startPoint.x,
        y: wall.startPoint.y,
        radius: nodeRadius,
        fill: WALL_NODE_COLOR,
        stroke: WALL_NODE_STROKE_COLOR,
        strokeWidth: 0.01,
        listening: true, // Nodes có thể interactive
        name: `${wall.identifier}_wall_node`,
        id: `${wall.identifier}_wall_node`,
        draggable: true,
      });
      nodes.push(node);
    });
    nodes.forEach((node) => this.group?.add(node));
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
