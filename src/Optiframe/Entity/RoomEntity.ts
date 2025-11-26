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

// Constants
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_NAME = 'room-shape';
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;
export class RoomEntity extends BaseEntity implements IRoom {
  parentIdentifier: string = '';
  parent: IEntity | null = null;
  wallColor: string;
  backgroundColor: string;
  entities: IEntityCollection<IEntity>;
  walls: WallEntity[] = [];
  polygon: Point2D[];
  center?: Point2D;
  areaSquareMeters?: number;
  status?: 'active' | 'cancelled' | 'merged';
  story?: string;
  constructor(rawData: any, rotation: number);
  constructor(item: RoomItem); 
  constructor(item: RoomItem) {
    super(item);
    this.wallColor = item.wall_color || '';
    this.backgroundColor = item.background_color || '';
    this.entities = new EntityCollection<IEntity>();
    this.category = Category.ROOM;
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

    roomContainerGroup.add(roomShape);

    // Draw walls
    this.drawWalls(roomContainerGroup, scale);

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
   * Draw room walls
   */
  private drawWalls(containerGroup: Konva.Group, scale: number): void {
    // Logic draw walls từ this.entities hoặc this.polygon
    // Room-specific logic
    const walls = this.entities.getById(StructureKey["10022_structure"]) || [];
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
