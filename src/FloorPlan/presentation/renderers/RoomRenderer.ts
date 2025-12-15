import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import {
  RoomData,
  Point,
  BoundingBox,
  RoomDraggedPayload,
  RoomResizedPayload,
  RoomNodeDraggedPayload,
  WallClickedPayload,
  RoomContextMenuPayload,
} from '../../types';
import { MathUtils } from '../../utils/MathUtils';
import { BaseRenderer } from './BaseRenderer';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { FloorPlan } from '../../domain/models/FloorPlan';
import { SnapManager, SnapType } from '../../utils/SnapManager';
import {
  createZOrderHandler,
  flashHighlight,
} from '../helpers/Duplicate_Front_Back';
import { RotationHelper } from '../helpers/RotationHelper';
import { RoomEntity } from '../../../Optiframe/Entity/RoomEntity';
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b';
const ROOM_NAME = 'room-shape';
const ROOM_CLUSTER_OUTLINE_COLOR = '#66FFFF';
const ROOM_CLUSTER_OUTLINE_WIDTH = 3;

// Wall styling constants - sử dụng ViewerConfig
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;
const WALL_NODE_COLOR = ViewerConfig.COLORS.NODE.FILL;
const WALL_NODE_RADIUS = ViewerConfig.RENDERING.NODE_RADIUS;

// Snap constants
const SNAP_THRESHOLD_PX = 10; // Ngưỡng để hiển thị soft snap preview
const UNIT_TO_PX = 1; // Conversion factor từ unit sang pixel (có thể điều chỉnh)

export class RoomRenderer extends BaseRenderer<RoomData> {
  private isSnapActive: boolean = false;

  /**
   * Helper function to get room identifier from RoomData
   * FlattenedData uses 'identifier' field, but RoomData interface uses 'id'
   * This function handles both cases for compatibility
   */
  private getRoomIdentifier(roomData: RoomData): string {
    return (roomData as any).identifier || roomData.id;
  } // Thêm snap state
  private currentSnapValue: string = '1'; // Thêm snap value
  private gridModule: number = ViewerConfig.GRID.DEFAULT_MODULE; // Grid module value (mm) - động thay đổi theo user
  private floorPlan: FloorPlan | null = null;
  private isRotateMode: boolean = false;
  private snapManager: SnapManager; // Snap Manager instance
  private snapIndicator: Konva.Group | null = null; // Visual snap indicator
  private rotationHelper: RotationHelper;
  private roomsBeingResized: Set<string> = new Set(); // Track rooms đang được resize để tránh vòng lặp
  private roomClusterMode: boolean = false;
  private selectedRoomCluster: Set<string> = new Set();
  private clusterOutlines: Konva.Line[] = [];
  private clusterOutlineGroup: Konva.Group | null = null;

  constructor(
    initialRoomsData: RoomData[],
    konvaGroup: Konva.Group,
    eventBus: EventBus,
    scale: number,
    floorPlan?: FloorPlan
  ) {
    super(initialRoomsData, konvaGroup, eventBus, scale);

    this.floorPlan = floorPlan || null;

    // Initialize RotationHelper
    this.rotationHelper = new RotationHelper({
      konvaGroup: this.konvaGroup,
      eventBus: this.eventBus,
      getScale: () => this.scale,
      getFurniture: () => [], // Not used for room rotation
      getRooms: () => this.data,
      getRoomIdentifier: (room) => this.getRoomIdentifier(room),
      getFloorPlan: () => this.floorPlan,
      calculateArea: (polygon) =>
        this._calculateAreaSquareMetersFromPolygon(polygon),
    });

    // Initialize SnapManager with snap enabled and default value of 0.5 (1/2)
    this.snapManager = new SnapManager(
      15,
      ViewerConfig.GRID.DEFAULT_MODULE,
      scale,
      0.5
    );

    // Listen for snap state changes
    this.eventBus.on('snap-state-changed', (isActive: boolean) => {
      const oldState = this.isSnapActive;
      this.isSnapActive = isActive;
      this.snapManager.setEnabled(isActive);
    });

    // Listen for snap value changes
    this.eventBus.on('snap-value-changed', (snapValue: string) => {
      this.currentSnapValue = snapValue;
      const numericValue = this.snapManager.parseSnapValue(snapValue);
      this.snapManager.setSnapValue(numericValue);
    });

    // Listen for grid module changes
    this.eventBus.on('grid-module-changed', (module: number) => {
      this.setGridModule(module);
    });

    // ============= SETUP DUPLICATE, BRING TO FRONT, SEND TO BACK HANDLERS =============
    // Room logic khác với các element khác vì được xử lý trong FloorPlan model
    // Listen cho events từ FloorPlan và update Konva accordingly

    // Listen for room order changes (bring to front / send to back)
    // this.eventBus.on(
    //   'room-order-changed',
    //   (payload: {
    //     roomId: string;
    //     roomName: string;
    //     action: 'bring-to-front' | 'send-to-back';
    //     newIndex: number;
    //     timestamp: number;
    //   }) => {
    //     const { roomId, action } = payload;

    //     // Với room, z-order được quản lý bằng thứ tự trong mảng rooms
    //     // Cần re-render tất cả rooms theo đúng thứ tự mới từ FloorPlan
    //     if (this.floorPlan) {
    //       const flattenedData =
    //         this.floorPlan.getFlattenedActiveElementsForViewer();
    //       this.updateRoomsData(flattenedData.rooms as unknown as RoomData[]);
    //       this.drawAll();

    //       // Flash highlight cho room sau khi re-render
    //       setTimeout(() => {
    //         const roomGroup = this.konvaGroup.findOne(
    //           `#${roomId}`
    //         ) as Konva.Group;
    //         if (roomGroup) {
    //           const highlightColor =
    //             action === 'bring-to-front' ? '#22c55e' : '#f59e0b';
    //           flashHighlight(roomGroup, highlightColor);
    //         }
    //       }, 50);
    //     }
    //   }
    // );

    // Updated: 2025-11-21 - Listen for room duplicated event
    // this.eventBus.on(
    //   'room-duplicated',
    //   (payload: {
    //     originalRoomId: string;
    //     originalRoomName: string;
    //     newRoomId: string;
    //     newRoomName: string;
    //     offset: { x: number; y: number; z: number };
    //     timestamp: number;
    //   }) => {
    //     console.log('[RoomRenderer] Received room-duplicated event:', payload);

    //     // Không re-render tất cả rooms để tối ưu performance
    //     // Room đã được render bởi RoomHandler (flow mới)
    //     // Chỉ in thông tin, không cần re-render

    //     // Chỉ in thông tin về duplicate room, không flash highlight
    //     console.log(
    //       '[RoomRenderer] ========== DUPLICATE ROOM INFORMATION =========='
    //     );
    //     console.log('[RoomRenderer] Original Room:', {
    //       id: payload.originalRoomId,
    //       name: payload.originalRoomName,
    //     });
    //     console.log('[RoomRenderer] Duplicated Room:', {
    //       id: payload.newRoomId,
    //       name: payload.newRoomName,
    //       identifier: payload.newRoomId,
    //       offset: payload.offset,
    //     });

    //     // Tìm entity để in thêm thông tin chi tiết
    //     try {
    //       const {
    //         RoomHandler,
    //       } = require('../../../Optiframe/Handler/RoomHandler');
    //       const roomHandler = RoomHandler.getInstance();
    //       if (roomHandler && (roomHandler as any).entities) {
    //         const entity = (roomHandler as any).entities.getByIdentifier(
    //           payload.newRoomId
    //         );
    //         if (entity) {
    //           console.log('[RoomRenderer] Duplicated Room Entity Details:', {
    //             identifier: entity.identifier,
    //             name: entity.name,
    //             polygon: entity.polygon,
    //             center: entity.center,
    //             areaSquareMeters: entity.areaSquareMeters,
    //             transform: entity.transform?.toArray(),
    //             backgroundColor: entity.backgroundColor,
    //             wallColor: entity.wallColor,
    //           });
    //         }
    //       }
    //     } catch (e) {
    //       console.warn('[RoomRenderer] Cannot access RoomHandler:', e);
    //     }

    //     console.log(
    //       '[RoomRenderer] ================================================'
    //     );
    //   }
    // );

    // Listen for room-duplicate, room-bring-to-front, room-send-to-back events (từ UI)
    // Các event này sẽ được xử lý bởi FloorPlan model, nhưng cần forward từ UI
    // this.eventBus.on('room-duplicate', (payload: { roomId: string }) => {
    //   if (!this.floorPlan || !payload.roomId) return;

    //   // Ngăn duplicate khi cluster mode enabled
    //   const { RoomHandler } = require('../../../Optiframe/Handler/RoomHandler');
    //   const roomHandler = RoomHandler.getInstance();
    //   if (roomHandler.isRoomClusterModeEnabled()) {
    //     console.warn(
    //       '[RoomRenderer] Cannot duplicate room: cluster mode is enabled'
    //     );
    //     return;
    //   }

    //   // Updated: 2025-11-21 - KHONG lay current polygon tu Konva vi:
    //   // - currentPolygon tu Konva la world coordinates (da transform)
    //   // - room.displayPolygon can la local coordinates (chua transform)
    //   // - room.duplicate() se tu dong tinh displayPolygon tu floor.get2DPolygon()
    //   // Neu truyen currentPolygon, co the lam thay doi transform cua phong goc

    //   // Goi FloorPlan.duplicateRoom KHONG truyen currentPolygon
    //   this.floorPlan.duplicateRoom(payload.roomId, undefined);
    // });

    // this.eventBus.on('room-bring-to-front', (payload: { roomId: string }) => {
    //   if (!this.floorPlan || !payload.roomId) return;
    //   this.floorPlan.bringtofont(payload.roomId);
    // });

    // this.eventBus.on('room-send-to-back', (payload: { roomId: string }) => {
    //   if (!this.floorPlan || !payload.roomId) return;
    //   this.floorPlan.sendtoback(payload.roomId);
    // });
  }
  public setGridModule(module: number): void {
    this.gridModule = module;
    this.snapManager.setGridModule(module);
    this.data.forEach((room) => this._updateRoomArea(room));
    const layer = this.konvaGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  protected getType(): string {
    return 'room';
  }

  updateRoomsData(newRoomsData: RoomData[]): void {
    this.data = newRoomsData;
  }

  updateRoomFloorTransform(roomId: string, floorTransform: number[]): void {
    const room = this.data.find((r) => this.getRoomIdentifier(r) === roomId);
    if (room) {
      room.transform = floorTransform;
    }
  }

  setFloorTransformForAllRooms(floorTransform: number[]): void {
    this.data.forEach((room) => {
      room.transform = floorTransform;
    });
  }
  public destroy(): void {
    this._destroyTransformer();
    this._removeClusterOutline(); // Xóa cluster outlines khi destroy
    this.konvaGroup.destroyChildren();
  }
  drawAll(): void {
    // destroyChildren() sẽ cleanup tất cả event listeners và children
    // Đảm bảo không có duplicate listeners
    this.konvaGroup.destroyChildren();

    // Xóa tất cả room rotation controls cũ (room giờ dùng transformer để rotate)
    this.clearAllRoomRotationControls();

    this.data.forEach((room) => {
      if (room.polygon && room.polygon.length > 0) {
        this.drawSingleRoom(room);
      }
    });

    this.selectedIds.forEach((roomId) => this._applyHighlight(roomId));
    // Cập nhật transformer sau khi vẽ lại để đảm bảo nó attach vào group mới
    if (this.selectedIds.size === 1) {
      this._updateTransformer();
    }
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Get room color based on room key or name
   * Priority: room.key > room.name
   * For duplicated rooms (ending with _copy), use the original room's color
   */
  private getRoomColor(room: RoomData): string | null {
    // Only use background_color from menu JSON - no hardcoded mapping
    // This ensures colors come directly from room_menu.json
    return room.background_color || null;
  }

  private drawSingleRoom(room: RoomData): void {
    // Nếu là RoomEntity, RoomHandler sẽ vẽ, không cần RoomRenderer vẽ
    const roomIdentifier = this.getRoomIdentifier(room);
    if (this.floorPlan) {
      const roomEntities = this.floorPlan.getRoomEntities();
      const roomEntity = roomEntities.find(
        (re) => re.identifier === roomIdentifier
      );
      if (roomEntity) {
        console.log(
          '[ROOM RENDERER] Room is RoomEntity (flow mới), skipping drawSingleRoom'
        );
        return; // RoomHandler sẽ vẽ RoomEntity
      }
    }

    // Sử dụng identifier làm id của group để transformer có thể tìm thấy
    // identifier là unique ID (ví dụ: 10007_1764403091128_2wv077ii0), còn id là id từ menu (ví dụ: 10007)
    const roomContainerGroup = new Konva.Group({
      id: roomIdentifier, // Sử dụng identifier thay vì id từ menu
      draggable: !this.roomClusterMode, // Tắt drag khi ở cluster mode
      x: 0, // Đảm bảo position luôn bắt đầu từ (0, 0)
      y: 0, // Transform sẽ được áp dụng qua _applyTransform, không qua position
    });

    this._updateRoomArea(room);

    // Updated: 2025-11-21 - Debug: Log transform và polygon để kiểm tra
    // if (room.id && room.name) {
    //   console.log(`[RoomRenderer] Drawing room "${room.name}" (${room.id}):`, {
    //     polygonPoints: room.polygon.length,
    //     transformLength: room.transform?.length,
    //     transform: room.transform,
    //     firstPolygonPoint: room.polygon[0],
    //     transformTranslation: room.transform
    //       ? {
    //           x: room.transform[12],
    //           y: room.transform[14],
    //         }
    //       : null,
    //     transformRotation: room.transform
    //       ? {
    //           m00: room.transform[0],
    //           m02: room.transform[2],
    //           m04: room.transform[4],
    //           m06: room.transform[6],
    //         }
    //       : null,
    //   });
    // }

    const transformPoints = this._applyTransform(room.polygon, room.transform);

    // Determine room color based on room key or name
    const roomFillColor = this.getRoomColor(room) || ROOM_COLOR_ACTIVE;

    const roomShape = new Konva.Line({
      points: transformPoints.flatMap((p) => [p.x, p.y]),
      fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : roomFillColor,
      stroke: ROOM_BORDER_COLOR,
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: true,
      name: ROOM_NAME,
    });
    roomContainerGroup.add(roomShape);

    this.drawRoomChildrenWalls(room, roomContainerGroup);
    const center: Point[] = [{ x: room.center.x, y: room.center.y }];
    const centerTransform = this._applyTransform(center, room.transform);
    const areaSquareMeters =
      room.areaSquareMeters ?? this._calculateArea(room.polygon) / 1_000_000;
    const labelLines = [room.name || 'Room'];
    if (areaSquareMeters > 0) {
      labelLines.push(`${areaSquareMeters.toFixed(2)} m²`);
    }
    const labelText = labelLines.join('\n');
    const label = new Konva.Text({
      x: centerTransform[0].x,
      y: centerTransform[0].y,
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
    roomContainerGroup.add(label);
    roomContainerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
      this.handleRoomClick(e, room)
    );
    // Tắt drag khi ở cluster mode
    roomContainerGroup.on(
      'dragstart',
      (e: Konva.KonvaEventObject<DragEvent>) => {
        if (this.roomClusterMode) {
          e.cancelBubble = true;
          return;
        }
        this.handleRoomDragStart(e, room);
      }
    );
    roomContainerGroup.on(
      'dragmove',
      (e: Konva.KonvaEventObject<DragEvent>) => {
        if (this.roomClusterMode) {
          e.cancelBubble = true;
          return;
        }
        this.handleRoomDragMove(e);
      }
    );
    roomContainerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      if (this.roomClusterMode) {
        e.cancelBubble = true;
        return;
      }
      this.handleRoomDragEnd(e);
    });
    roomContainerGroup.on(
      'contextmenu',
      (e: Konva.KonvaEventObject<PointerEvent>) =>
        this.handleRoomContextMenu(e, room)
    );

    this.konvaGroup.add(roomContainerGroup);
  }

  drawRoomWalls(room: RoomData, roomContainerGroup: Konva.Group) {
    // (Kept existing logic or commented out in original code, keeping structure consistent)
    // ... [See Original Code for full implementation if needed] ...
  }

  drawRoomChildrenWalls(room: RoomData, roomContainerGroup: Konva.Group) {
    if (!room.walls) return;
    // console.log('room children walls: ', room.walls);
    const wallThickness = WALL_THICKNESS / this.scale;
    // Sử dụng wall_color từ menu JSON nếu có, nếu không thì dùng màu mặc định
    const wallColor = room.wall_color || WALL_COLOR;

    // Logic here uses _applyTransform implicitly via wall.transform usually
    // or depends on Room transform logic.

    // ... [Existing Implementation of drawRoomChildrenWalls] ...
    // The original code provided for this function seemed correct in context
    // apart from potential transform issues which are handled in _applyTransform

    room.walls.forEach((wall, idx) => {
      // Note: Wall drawing logic in original code seemed to rely on wall.startPoint/endPoint
      // If those points are local, they need transformation.
      // The original code had:
      const startPoint = wall.startPoint;
      const endPoint = wall.endPoint;

      if (!startPoint || !endPoint) return;
      const wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
        stroke: wallColor,
        strokeWidth: wallThickness,
        lineCap: 'round',
        lineJoin: 'round',
        listening: true,
        name: 'room-wall',
        id: wall.id,
      });

      // ... Events ...
      wallLine.on('mouseenter', () => {
        wallLine.strokeWidth(wallThickness * 1.5);
        wallLine.stroke('#ff6b35');
        roomContainerGroup.getLayer()?.batchDraw();
      });

      wallLine.on('mouseleave', () => {
        wallLine.strokeWidth(wallThickness);
        wallLine.stroke(wallColor);
        roomContainerGroup.getLayer()?.batchDraw();
      });

      wallLine.on('click', (e) => {
        e.cancelBubble = true;
        this.handleWallClick(e, room, idx, wall.id);
      });
      roomContainerGroup.add(wallLine);

      // Nodes
      const nodeRadius = WALL_NODE_RADIUS / this.scale;
      const node = new Konva.Circle({
        x: startPoint.x,
        y: startPoint.y,
        radius: nodeRadius,
        fill: WALL_NODE_COLOR,
        stroke: '#ffffff',
        strokeWidth: 1 / this.scale,
        listening: true,
        name: 'room-wall-node',
        id: `${room.id}-node-${idx}`,
        draggable: true,
        dragBoundFunc: (pos) => {
          return this.calculateNodeSnapPosition(pos, room, idx);
        },
      });

      node.on('click', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
      });

      node.on('dragmove', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        this.handleNodeDrag(e, room, idx, node);
      });

      node.on('dragend', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        this.handleNodeDragEnd(e, room, idx, node);
      });
      roomContainerGroup.add(node);
    });
  }

  /**
   * Apply transform matrix to points (Forward Transform)
   * Local -> World
   */
  _applyTransform(points: Point[], transform: number[]) {
    if (!transform) {
      return points;
    }

    const transformArray = Array.isArray(transform) ? transform : transform;

    if (transformArray.length < 16) {
      return points;
    }

    // THREE.js Matrix4.toArray() returns column-major format:
    // [m00, m10, m20, m30, m01, m11, m21, m31, m02, m12, m22, m32, m03, m13, m23, m33]
    // For 2D point (x, y, 0, 1) transformation:
    // x' = m00*x + m01*y + m03 = array[0]*x + array[4]*y + array[12]
    // y' = m10*x + m11*y + m13 = array[1]*x + array[5]*y + array[13]
    // z' = m20*x + m21*y + m23 = array[2]*x + array[6]*y + array[14]
    //
    // In this coordinate system, Y in 2D corresponds to Z in 3D (inverted)
    // So we use z' (array[2], array[6], array[14]) for Y and invert it

    return points.map((point) => {
      const x = point.x;
      const y = point.y;

      // Apply transform matrix (column-major format)
      const transformedX =
        transformArray[0] * x + transformArray[4] * y + transformArray[12];
      const transformedZ =
        transformArray[2] * x + transformArray[6] * y + transformArray[14];

      // Invert Z to get Y (matching Wall's logic: centerZ = -transformArray[14])
      const transformedY = -transformedZ;

      return {
        x: transformedX,
        y: transformedY,
      };
    });
  }

  /**
   * Apply Inverse transform to a point (Inverse Transform)
   * World -> Local
   * Solves the linear system derived from _applyTransform
   */
  private _applyInverseTransform(point: Point, transform: number[]): Point {
    const m = transform;

    // From _applyTransform:
    // Wx = m[0]*Lx + m[4]*Ly + m[12]
    // Wy = -(m[2]*Lx + m[6]*Ly + m[14])  =>  -Wy - m[14] = m[2]*Lx + m[6]*Ly

    const A = m[0];
    const B = m[4];
    const C = m[2];
    const D = m[6];

    const dX = point.x - m[12];
    const dY = -point.y - m[14]; // Invert Y logic back to Z-space relative

    const det = A * D - B * C;

    if (Math.abs(det) < 1e-9) {
      console.warn('[RoomRenderer] Singular matrix, cannot invert transform');
      return point; // Fallback
    }

    const localX = (dX * D - dY * B) / det;
    const localY = (A * dY - C * dX) / det;

    return { x: localX, y: localY };
  }

  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target;
    const draggedGroupPos = draggedGroup.position();
    const draggedGroupId = draggedGroup.id();

    this.selectedIds.forEach((roomId) => {
      if (roomId !== draggedGroupId) {
        const otherGroup = this.konvaGroup.findOne(roomId);
        if (otherGroup) {
          otherGroup.position(draggedGroupPos);
        }
      }
    });
  }

  private handleRoomDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target as Konva.Group;
    let finalPos = draggedGroup.position();
    const roomId = draggedGroup.id();
    const roomData = this.data.find(
      (r) => this.getRoomIdentifier(r) === roomId
    );

    if (!roomData) return;

    const delta: Point = {
      x: finalPos.x,
      y: finalPos.y,
    };

    if (delta.x === 0 && delta.y === 0) return; // No drag occurred

    // === CHANGED: Removed manual rotation logic ===
    // transform[12] and transform[14] are World Coordinates.
    // delta from Konva is World Delta.
    // We simply apply World Delta to World Coordinates.
    const deltaForModel: Point = {
      x: delta.x,
      y: delta.y,
    };

    this.selectedIds.forEach((selectedRoomId) => {
      this.updateRoomPosition(selectedRoomId, deltaForModel, delta);
    });

    this.drawAll();

    // Không cần cập nhật rotation control vì room giờ dùng transformer để rotate

    const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(
      this.selectedIds
    ).map((id) => ({
      roomId: id,
      delta: deltaForModel,
      data: roomData,
    }));

    this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
  }

  private handleRoomClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    roomData: RoomData
  ): void {
    e.cancelBubble = true;
    const id = this.getRoomIdentifier(roomData); // Use helper to get identifier

    // Xử lý chế độ chọn cụm phòng
    if (this.roomClusterMode) {
      // this._handleRoomClusterClick(id);
      return;
    }

    // Kiểm tra xem room có phải là RoomEntity (flow mới) không
    // Nếu là RoomEntity, RoomHandler sẽ xử lý click, không cần RoomRenderer xử lý
    if (this.floorPlan) {
      const roomEntities = this.floorPlan.getRoomEntities();
      const roomEntity = roomEntities.find((re) => re.identifier === id);
      if (roomEntity) {
        console.log(
          '[ROOM CLICK] Room is RoomEntity (flow mới), RoomHandler will handle click'
        );
        // Không xử lý click ở đây, để RoomHandler xử lý
        return;
      }
    }

    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection();
      }
    }
    console.log('room with ID is selected:', id);
    // console.log("room with id is click:", id)
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      this._removeHighlight(id);
      // Xóa rotation control khi deselect room (room giờ dùng transformer để rotate)
      this.clearAllRoomRotationControls();
    } else {
      this.selectedIds.add(id);
      this._applyHighlight(id);
      // Xóa tất cả rotation control cũ trước khi hiển thị transformer
      // Room giờ dùng transformer của Konva để rotate, không cần rotation control riêng
      this.clearAllRoomRotationControls();
    }
    // Update transformer - transformer sẽ tự động hiển thị rotation handle nếu rotateEnabled: true
    this._updateTransformer();
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds));
    this.konvaGroup.getLayer()?.batchDraw();
  }

  private _calculateArea(polygon: Point[]): number {
    if (polygon.length < 3) return 0;

    let area = 0;
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      area += polygon[i].x * polygon[j].y;
      area -= polygon[j].x * polygon[i].y;
    }
    return Math.abs(area) / 2;
  }

  private _calculateAreaSquareMetersFromPolygon(polygon: Point[]): number {
    const areaSquareUnits = this._calculateArea(polygon);
    const gridModuleMm = this.gridModule || ViewerConfig.GRID.DEFAULT_MODULE;
    const areaSquareMm = areaSquareUnits * gridModuleMm * gridModuleMm;
    const areaSquareMeters = areaSquareMm / 1_000_000;
    return Number.isFinite(areaSquareMeters) ? areaSquareMeters : 0;
  }

  private _calculatePolygonCenter(polygon: Point[]): Point {
    if (polygon.length === 0) {
      return { x: 0, y: 0 };
    }
    let sumX = 0;
    let sumY = 0;
    for (const point of polygon) {
      sumX += point.x;
      sumY += point.y;
    }
    return {
      x: sumX / polygon.length,
      y: sumY / polygon.length,
    };
  }

  /**
   * Tính khoảng cách giữa hai điểm
   */
  private _pointDistance(p1: Point, p2: Point): number {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Kiểm tra xem hai phòng có liền kề nhau không
   * Dựa trên việc kiểm tra xem có cạnh chung giữa hai polygon không
   */
  private areRoomsAdjacent(room1Id: string, room2Id: string): boolean {
    const room1 = this.data.find((r) => this.getRoomIdentifier(r) === room1Id);
    const room2 = this.data.find((r) => this.getRoomIdentifier(r) === room2Id);

    if (!room1 || !room2) return false;

    // Lấy polygon đã transform của cả hai phòng
    const poly1 = this._applyTransform(room1.polygon, room1.transform);
    const poly2 = this._applyTransform(room2.polygon, room2.transform);

    // Kiểm tra xem có cạnh chung không
    const THRESHOLD = 10 / this.scale; // 10 pixels tolerance

    for (let i = 0; i < poly1.length; i++) {
      const p1Start = poly1[i];
      const p1End = poly1[(i + 1) % poly1.length];

      for (let j = 0; j < poly2.length; j++) {
        const p2Start = poly2[j];
        const p2End = poly2[(j + 1) % poly2.length];

        // Kiểm tra xem cạnh của room1 có trùng với cạnh của room2 không
        const dist1 = this._pointDistance(p1Start, p2Start);
        const dist2 = this._pointDistance(p1End, p2End);
        const dist3 = this._pointDistance(p1Start, p2End);
        const dist4 = this._pointDistance(p1End, p2Start);

        // Nếu có 2 điểm gần nhau, có thể là cạnh chung
        if (
          (dist1 < THRESHOLD && dist2 < THRESHOLD) ||
          (dist3 < THRESHOLD && dist4 < THRESHOLD)
        ) {
          return true;
        }
      }
    }

    return false;
  }

  /**
   * Tính toán outline của cụm phòng (convex hull)
   */
  private calculateClusterOutline(roomIds: string[]): Point[] {
    if (roomIds.length === 0) return [];

    // Thu thập tất cả các điểm từ các phòng đã chọn
    const allPoints: Point[] = [];

    roomIds.forEach((roomId) => {
      const room = this.data.find((r) => this.getRoomIdentifier(r) === roomId);
      if (room) {
        const transformedPolygon = this._applyTransform(
          room.polygon,
          room.transform
        );
        allPoints.push(...transformedPolygon);
      }
    });

    if (allPoints.length === 0) return [];

    // Tính convex hull
    return this._calculateConvexHull(allPoints);
  }

  /**
   * Tính toán convex hull sử dụng Graham scan algorithm
   */
  private _calculateConvexHull(points: Point[]): Point[] {
    if (points.length < 3) return points;

    // Tìm điểm dưới cùng (y nhỏ nhất, nếu bằng thì x nhỏ nhất)
    let bottomPoint = points[0];
    let bottomIndex = 0;
    for (let i = 1; i < points.length; i++) {
      if (
        points[i].y < bottomPoint.y ||
        (points[i].y === bottomPoint.y && points[i].x < bottomPoint.x)
      ) {
        bottomPoint = points[i];
        bottomIndex = i;
      }
    }

    // Swap điểm đầu với điểm bottom
    [points[0], points[bottomIndex]] = [points[bottomIndex], points[0]];

    // Sắp xếp các điểm còn lại theo góc polar
    const sortedPoints = points.slice(1).sort((a, b) => {
      const angleA = Math.atan2(a.y - bottomPoint.y, a.x - bottomPoint.x);
      const angleB = Math.atan2(b.y - bottomPoint.y, b.x - bottomPoint.x);
      if (angleA !== angleB) return angleA - angleB;
      // Nếu cùng góc, lấy điểm gần hơn
      const distA = this._pointDistance(a, bottomPoint);
      const distB = this._pointDistance(b, bottomPoint);
      return distA - distB;
    });

    // Graham scan
    const hull: Point[] = [bottomPoint];

    for (const point of sortedPoints) {
      while (hull.length > 1) {
        const p1 = hull[hull.length - 2];
        const p2 = hull[hull.length - 1];
        const cross =
          (p2.x - p1.x) * (point.y - p1.y) - (p2.y - p1.y) * (point.x - p1.x);
        if (cross <= 0) {
          hull.pop();
        } else {
          break;
        }
      }
      hull.push(point);
    }

    return hull;
  }

  /**
   * Vẽ outline của cụm phòng (chồng lên outline cũ, không xóa)
   */
  private _drawClusterOutline(outlinePoints: Point[]): void {
    // KHÔNG xóa outline cũ - để chúng chồng lên nhau

    if (outlinePoints.length < 3) {
      console.warn('[RoomCluster] Outline points < 3, cannot draw outline');
      return;
    }

    // Tạo group cho cluster outlines nếu chưa có
    if (!this.clusterOutlineGroup) {
      this.clusterOutlineGroup = new Konva.Group({
        name: 'room-cluster-outline-group',
        listening: false,
      });

      // Thêm group vào layer (không phải vào konvaGroup để tránh bị destroy khi drawAll)
      const layer = this.konvaGroup.getLayer();
      if (layer) {
        layer.add(this.clusterOutlineGroup);
        this.clusterOutlineGroup.moveToTop();
        console.log(
          '[RoomCluster] Created cluster outline group and added to layer'
        );
      } else {
        console.error('[RoomCluster] Cannot get layer, cannot draw outline');
        return;
      }
    }

    // Tạo Konva.Line mới cho outline
    const flatPoints = outlinePoints.flatMap((p) => [p.x, p.y]);
    console.log(
      '[RoomCluster] Drawing outline with',
      outlinePoints.length,
      'points:',
      flatPoints.slice(0, 10),
      '...'
    );

    const newOutline = new Konva.Line({
      points: flatPoints,
      stroke: ROOM_CLUSTER_OUTLINE_COLOR,
      strokeWidth: ROOM_CLUSTER_OUTLINE_WIDTH / this.scale,
      fill: 'transparent',
      closed: true,
      listening: false,
      dash: [5, 5],
      name: 'room-cluster-outline',
    });

    // Thêm vào mảng outlines
    this.clusterOutlines.push(newOutline);

    // Thêm vào group
    if (this.clusterOutlineGroup) {
      this.clusterOutlineGroup.add(newOutline);
      this.clusterOutlineGroup.moveToTop();

      // Vẽ lại layer
      const layer = this.konvaGroup.getLayer();
      if (layer) {
        layer.batchDraw();
        console.log(
          '[RoomCluster] Outline added to group, total outlines:',
          this.clusterOutlines.length
        );
      } else {
        console.error('[RoomCluster] Cannot get layer for batchDraw');
      }
    }
  }

  /**
   * Xóa tất cả outline của cụm phòng
   */
  private _removeClusterOutline(): void {
    // Xóa tất cả outline trong mảng
    this.clusterOutlines.forEach((outline) => {
      outline.destroy();
    });
    this.clusterOutlines = [];

    // Xóa group nếu có
    if (this.clusterOutlineGroup) {
      this.clusterOutlineGroup.destroy();
      this.clusterOutlineGroup = null;
    }
  }

  private _updateRoomArea(room: RoomData): void {
    const area = this._calculateAreaSquareMetersFromPolygon(room.polygon);
    room.areaSquareMeters = area;
    if (this.floorPlan) {
      const modelRoom = this.floorPlan.getEntityByIdentifier(
        room.identifier
      ) as RoomEntity;
      if (modelRoom) {
        modelRoom.areaSquareMeters = area;
      }
    }
  }

  private _getRoomBounds(polygon: Point[]): {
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

  private updateRoomPosition(
    roomId: string,
    delta: Point,
    screenDelta?: Point
  ): void {
    const room = this.data.find((r) => this.getRoomIdentifier(r) === roomId);
    if (!room) return;

    // Update the transform which stores the room's position
    if (room.transform && room.transform.length === 16) {
      room.transform[12] += delta.x;
      room.transform[14] -= delta.y;
    } else {
      // Fallback if transform doesn't exist
      room.center.x += delta.x;
      room.center.y += delta.y;
      room.polygon = room.polygon.map((p) => ({
        x: p.x + delta.x,
        y: p.y + delta.y,
      }));
    }
    if (room.walls && screenDelta) {
      room.walls.forEach((wall) => {
        if (wall.startPoint) {
          wall.startPoint.x += screenDelta.x;
          wall.startPoint.y += screenDelta.y;
        }
        if (wall.endPoint) {
          wall.endPoint.x += screenDelta.x;
          wall.endPoint.y += screenDelta.y;
        }
        // Also update wall transform if it exists
        if (wall.transform && wall.transform.elements.length === 16) {
          wall.transform.elements[12] += delta.x;
          wall.transform.elements[14] += delta.y;
        }
      });
    }
  }

  clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.forEach((roomId) => this._removeHighlight(roomId));
      this.selectedIds.clear();
      this._destroyTransformer();
      // Xóa hoàn toàn rotation control cũ (room giờ dùng transformer để rotate)
      this.clearAllRoomRotationControls();
      this.eventBus.emit('room-selection-changed', []);
      this.konvaGroup.getLayer()?.batchDraw();
    } else {
      // Nếu không có selection nào, vẫn xóa rotation control khi click ra ngoài
      this.clearAllRoomRotationControls();
    }
  }

  /**
   * Enable/disable chế độ chọn cụm phòng
   */
  public enableRoomClusterMode(enabled: boolean): void {
    this.roomClusterMode = enabled;
    if (enabled) {
      // Khi bật cluster mode: tắt transformer và clear selection thông thường
      this._destroyTransformer();
      this.clearSelection();
      // Tắt drag cho tất cả rooms
      this._updateRoomsDraggable(false);
      console.log(
        '[RoomCluster] Cluster mode enabled, transformer and drag disabled'
      );
    } else {
      // Khi tắt cluster mode: clear cluster selection và bật lại drag
      this.clearRoomClusterSelection();
      this._updateRoomsDraggable(true);
      console.log('[RoomCluster] Cluster mode disabled, drag enabled');
    }
  }

  /**
   * Cập nhật draggable cho tất cả rooms
   */
  private _updateRoomsDraggable(draggable: boolean): void {
    this.data.forEach((room) => {
      const roomId = this.getRoomIdentifier(room);
      const roomGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group;
      if (roomGroup) {
        roomGroup.draggable(draggable);
      }
    });
  }

  /**
   * Clear selection của cụm phòng
   */
  public clearRoomClusterSelection(): void {
    this.selectedRoomCluster.clear();
    this._removeClusterOutline();
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Xử lý click phòng trong chế độ cluster mode
   */
  private _handleRoomClusterClick(roomId: string): void {
    console.log('[RoomCluster] Room clicked in cluster mode:', roomId);

    // Nếu đây là phòng đầu tiên được chọn
    if (this.selectedRoomCluster.size === 0) {
      this.selectedRoomCluster.add(roomId);
      const room = this.data.find((r) => this.getRoomIdentifier(r) === roomId);
      if (room) {
        console.log(
          '[RoomCluster] First room selected:',
          room.name,
          'polygon points:',
          room.polygon.length
        );
        const outlinePoints = this._applyTransform(
          room.polygon,
          room.transform
        );
        console.log(
          '[RoomCluster] Transformed outline points:',
          outlinePoints.length
        );
        this._drawClusterOutline(outlinePoints);
      } else {
        console.warn('[RoomCluster] Room not found:', roomId);
      }
      return;
    }

    // Kiểm tra xem phòng này đã được chọn chưa
    if (this.selectedRoomCluster.has(roomId)) {
      // Nếu đã chọn, không làm gì
      return;
    }

    // Kiểm tra xem phòng này có liền kề với bất kỳ phòng nào trong cụm không
    let isAdjacent = false;
    for (const selectedId of this.selectedRoomCluster) {
      if (this.areRoomsAdjacent(selectedId, roomId)) {
        isAdjacent = true;
        break;
      }
    }

    if (isAdjacent) {
      // Thêm phòng vào cụm và vẽ lại outline
      this.selectedRoomCluster.add(roomId);
      const outlinePoints = this.calculateClusterOutline(
        Array.from(this.selectedRoomCluster)
      );
      this._drawClusterOutline(outlinePoints);
    }
    // Nếu không liền kề, không làm gì (theo yêu cầu)
  }

  private handleRoomDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    roomData: RoomData
  ): void {
    e.cancelBubble = true;
    const id = this.getRoomIdentifier(roomData);
    if (!this.selectedIds.has(id)) {
      this.clearSelection();
      this.selectedIds.add(id);
      this._applyHighlight(id);
      this.eventBus.emit(
        'room-selection-changed',
        Array.from(this.selectedIds)
      );
    }
  }

  private _applyHighlight(roomId: string): void {
    const konvaGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group;
    if (!konvaGroup) return;
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (roomShape) {
      roomShape.stroke(ROOM_HIGHLIGHT_COLOR);
      roomShape.strokeWidth(4 / this.scale);
    }
  }

  private _removeHighlight(roomId: string): void {
    const konvaGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group;
    if (!konvaGroup) return;
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    const roomData = this.data.find(
      (r) => this.getRoomIdentifier(r) === roomId
    );
    if (roomShape && roomData) {
      roomShape.stroke(ROOM_BORDER_COLOR);
      roomShape.strokeWidth(2 / this.scale);
    }
  }

  private _updateTransformer(): void {
    // Không hiển thị transformer nếu đang ở chế độ cluster mode
    if (this.roomClusterMode) {
      this._destroyTransformer();
      return;
    }

    this._destroyTransformer();

    // Xóa tất cả rotation control cũ từ mọi nơi (room giờ dùng transformer)
    this.rotationHelper.clearAllRotationControls();

    // Đảm bảo xóa tất cả rotation control từ stage và các layer
    const stage = this.konvaGroup.getStage();
    if (stage) {
      // Tìm tất cả rotation control groups
      stage.find('.rotation-control-group').forEach((control) => {
        control.destroy();
      });
      // Tìm tất cả các node có id bắt đầu bằng 'rotation-control-' (room rotation controls)
      stage.find('Group').forEach((node) => {
        const id = node.id();
        if (
          id &&
          typeof id === 'string' &&
          id.startsWith('rotation-control-')
        ) {
          // Kiểm tra xem có phải là room rotation control không (có thể có furniture rotation control)
          // Chỉ xóa nếu là room rotation control
          const roomId = id.replace('rotation-control-', '');
          const roomData = this.data.find((r) => {
            const roomIdentifier = this.getRoomIdentifier(r);
            return (
              roomIdentifier === roomId ||
              r.identifier === roomId ||
              (r as any).identifier === roomId
            );
          });
          if (roomData) {
            node.destroy();
          }
        }
      });
    }

    if (this.selectedIds.size === 1) {
      const roomId = this.selectedIds.values().next().value;

      // Ngăn chặn update transformer nếu room đang được resize
      if (roomId && this.roomsBeingResized.has(roomId)) {
        console.log(
          '[ROOM TRANSFORMER] Room is being resized, skipping transformer update:',
          roomId
        );
        return;
      }

      console.log('[ROOM TRANSFORMER] Looking for room group with id:', roomId);

      // Kiểm tra xem room có phải là RoomEntity (flow mới) không
      // Nếu là RoomEntity, RoomHandler sẽ xử lý transformer, không cần RoomRenderer xử lý
      if (this.floorPlan) {
        const roomEntities = this.floorPlan.getRoomEntities();
        console.log(
          '[ROOM TRANSFORMER] Checking RoomEntities:',
          roomEntities.map((re) => re.identifier)
        );
        const roomEntity = roomEntities.find((re) => re.identifier === roomId);
        if (roomEntity) {
          console.log(
            '[ROOM TRANSFORMER] Room is RoomEntity (flow mới), RoomHandler will handle transformer. Skipping RoomRenderer transformer.'
          );
          return; // RoomHandler sẽ xử lý transformer cho RoomEntity
        } else {
          console.log(
            '[ROOM TRANSFORMER] Room is NOT RoomEntity, checking RoomRenderer.data'
          );
        }
      }

      // Chỉ xử lý transformer cho rooms cũ (RoomData - flow cũ)
      const roomData = this.data.find(
        (r) => this.getRoomIdentifier(r) === roomId
      );
      if (!roomData) {
        console.log(
          '[ROOM TRANSFORMER] Room not found in RoomRenderer.data, skipping transformer'
        );
        return;
      }
      console.log(
        '[ROOM TRANSFORMER] Room found in RoomRenderer.data, creating transformer'
      );

      const konvaGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group;
      if (konvaGroup) {
        console.log(
          '[ROOM TRANSFORMER] Found room group:',
          konvaGroup.id(),
          konvaGroup.name()
        );

        // Đảm bảo transformer hiển thị 8 resize handles (4 góc + 4 cạnh) - không có rotation handle
        this.transformer = new Konva.Transformer({
          nodes: [konvaGroup],
          keepRatio: false,
          borderDash: [3, 3],
          borderStroke: '#00D9FF', // Màu xanh cho border
          borderStrokeWidth: 2,
          rotateEnabled: false, // Tắt rotation cho room (transform vẫn có thể quay được nhưng không có UI)
          centeredScaling: true, // Scale từ tâm để giữ nguyên vị trí center
          resizeEnabled: true, // Đảm bảo resize được bật
          // Đảm bảo hiển thị đủ 8 handles: 4 góc + 4 cạnh
          enabledAnchors: [
            'top-left', // Góc trên trái
            'top-center', // Cạnh trên
            'top-right', // Góc trên phải
            'middle-right', // Cạnh phải
            'bottom-right', // Góc dưới phải
            'bottom-center', // Cạnh dưới
            'bottom-left', // Góc dưới trái
            'middle-left', // Cạnh trái
          ],
          anchorSize: 8, // Kích thước anchor (handles)
          anchorFill: '#00D9FF', // Màu xanh cho handles
          anchorStroke: '#FFFFFF', // Viền trắng cho handles
          anchorStrokeWidth: 2,
          anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
            return this.calculateTransformerAnchorSnapPosition(newAbsPos);
          },
        });

        // Chỉ add transformend listener nếu room không đang được resize
        // Tránh trigger khi transformer được tạo lại sau resize
        if (roomId && !this.roomsBeingResized.has(roomId)) {
          konvaGroup.on('transformend', (e: Konva.KonvaEventObject<Event>) =>
            this.handleRoomTransformEnd(e)
          );
        }

        const layer = this.konvaGroup.getLayer();
        if (layer) {
          // Xóa tất cả rotation control cũ một lần nữa trước khi add transformer
          // Đảm bảo không còn chấm xanh (rotation control cũ)
          this.clearAllRoomRotationControls();

          layer.add(this.transformer);

          // Đảm bảo transformer được force update để hiển thị handles
          this.transformer.forceUpdate();

          // Đảm bảo transformer ở trên cùng để hiển thị
          this.transformer.moveToTop();

          layer.batchDraw();

          // Debug: Kiểm tra bounding box của room group
          const box = konvaGroup.getClientRect();
          console.log(
            '[ROOM TRANSFORMER] Transformer created and added to layer successfully',
            {
              roomId: roomId,
              groupBounds: {
                x: box.x,
                y: box.y,
                width: box.width,
                height: box.height,
              },
              transformerNodes: this.transformer.nodes().length,
              enabledAnchors: this.transformer.enabledAnchors(),
            }
          );
        } else {
          console.warn(
            '[ROOM TRANSFORMER] Layer not found, cannot add transformer'
          );
        }
      } else {
        console.warn(
          '[ROOM TRANSFORMER] Room group not found with id:',
          roomId
        );
        // Debug: List all groups to see what ids exist
        const allGroups = this.konvaGroup.find('Group');
        console.log(
          '[ROOM TRANSFORMER] Available group ids:',
          allGroups.map((g: Konva.Node) => ({
            id: g.id(),
            name: g.name(),
          }))
        );
      }
    } else {
      console.log(
        '[ROOM TRANSFORMER] No transformer (selectedIds.size =',
        this.selectedIds.size,
        ')'
      );
    }
  }

  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  private handleRoomTransformEnd(e: Konva.KonvaEventObject<Event>): void {
    const konvaGroup = e.target as Konva.Group;
    const roomId = konvaGroup.id();

    // Ngăn chặn vòng lặp vô hạn: nếu room đang được resize, bỏ qua
    if (this.roomsBeingResized.has(roomId)) {
      console.log(
        '[ROOM RENDERER] Room is being transformed, skipping transform handler to prevent loop:',
        roomId
      );
      return;
    }

    const roomData = this.data.find(
      (r) => this.getRoomIdentifier(r) === roomId
    );

    if (!roomData) return;

    // Đánh dấu room đang được transform
    this.roomsBeingResized.add(roomId);

    // 1. Capture Visual Transform Data (bao gồm cả rotation)
    const scaleX = konvaGroup.scaleX();
    const scaleY = konvaGroup.scaleY();
    const rotation = konvaGroup.rotation(); // Lấy rotation từ Konva (degrees)
    const groupPos = konvaGroup.position();
    const oldRoomTransform = [...roomData.transform];

    // Kiểm tra xem có rotation không
    const hasRotation = Math.abs(rotation) > 0.01; // Cho phép sai số nhỏ

    // Nếu có rotation, áp dụng rotation vào transform matrix
    // Rotation trong Konva là absolute rotation (tính từ 0 độ ban đầu của group)
    // Khi group được tạo, rotation = 0. Khi user rotate, rotation tăng.
    // Vì transform matrix đã được áp dụng khi vẽ room, rotation hiện tại trong matrix = 0.
    // Vậy ta có thể áp dụng rotation mới trực tiếp vào transform matrix.
    let transformAfterRotation = oldRoomTransform;
    if (hasRotation) {
      // Áp dụng rotation mới vào transform matrix
      // Rotation này là incremental từ rotation ban đầu (0)
      transformAfterRotation = MathUtils.rotateMatrix(
        oldRoomTransform,
        rotation
      );
    }

    // 2. Calculate NEW Polygon Points (Visual Bake for Polygon)
    // Với centeredScaling: true, group position là tâm của scale và rotation
    // Các điểm local được scale và rotate từ (0,0) - tâm của group
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return;
    const shapePoints = roomShape.points();
    const newWorldPoints: Point[] = [];

    // Tính toán rotation trong radians
    const rotationRad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    for (let i = 0; i < shapePoints.length; i += 2) {
      const localX = shapePoints[i];
      const localY = shapePoints[i + 1];

      // Áp dụng scale trước
      const scaledX = localX * scaleX;
      const scaledY = localY * scaleY;

      // Sau đó áp dụng rotation quanh tâm (0, 0)
      const rotatedX = scaledX * cos - scaledY * sin;
      const rotatedY = scaledX * sin + scaledY * cos;

      // Cuối cùng áp dụng translation (group position)
      const worldX = groupPos.x + rotatedX;
      const worldY = groupPos.y + rotatedY;

      newWorldPoints.push({ x: worldX, y: worldY });
    }

    // 3. Calculate New Room Center & Transform
    // Với centeredScaling: true, group position là tâm scale của Konva
    // Nhưng center của room phải tính từ polygon world mới (centroid hoặc bbox center)
    const originalWorldPoints = this._applyTransform(
      roomData.polygon,
      oldRoomTransform
    );

    // Tính center world mới từ polygon world mới (sử dụng centroid)
    const newWorldCenter = this._calculatePolygonCenter(newWorldPoints);

    // Tính center world cũ từ transform
    const oldWorldCenter = {
      x: oldRoomTransform[12],
      y: -oldRoomTransform[14], // Invert Y
    };

    // Cập nhật transform với center mới và rotation (nếu có)
    let newTransform = transformAfterRotation;
    newTransform[12] = newWorldCenter.x;
    newTransform[14] = -newWorldCenter.y; // Invert Y for Z-axis

    // 4. Update Polygon (Localize using new Transform)
    // Polygon local mới = (world points - world center)
    // Vì scale từ tâm, cần tính lại polygon local dựa trên center mới
    const newLocalPolygon: Point[] = newWorldPoints.map((p) => ({
      x: p.x - newWorldCenter.x,
      y: p.y - newWorldCenter.y,
    }));

    // 5. Update Walls từ polygon mới để đảm bảo khớp với polygon
    // Tạo lại walls từ polygon mới thay vì chỉ scale/translate
    if (
      roomData.walls &&
      roomData.walls.length > 0 &&
      newLocalPolygon.length >= 3
    ) {
      const expectedWallCount = newLocalPolygon.length;
      const currentWallCount = roomData.walls.length;

      // CASE A: Recreating walls (count mismatch)
      if (currentWallCount !== expectedWallCount) {
        const newWalls: any[] = [];
        for (let i = 0; i < newLocalPolygon.length; i++) {
          const startLocal = newLocalPolygon[i];
          const endLocal = newLocalPolygon[(i + 1) % newLocalPolygon.length];

          // FIX: Convert Local -> World using the NEW transform
          // This ensures walls are saved as World Coordinates
          const worldPoints = this._applyTransform(
            [startLocal, endLocal],
            newTransform
          );
          const startWorld = worldPoints[0];
          const endWorld = worldPoints[1];

          // Calculate lengths and centers
          const dx = endWorld.x - startWorld.x;
          const dy = endWorld.y - startWorld.y;
          const length = Math.sqrt(dx * dx + dy * dy);
          const centerWorldX = (startWorld.x + endWorld.x) / 2;
          const centerWorldY = (startWorld.y + endWorld.y) / 2;

          const oldWall = roomData.walls[i % currentWallCount];
          const newWall = {
            ...oldWall,
            startPoint: { x: startWorld.x, y: startWorld.y },
            endPoint: { x: endWorld.x, y: endWorld.y },
            length: length,
            centerPoint: { x: centerWorldX, y: centerWorldY },
          };

          // Update Wall Transform matrix (Standard logic)
          if (newWall.transform) {
            const transformData = Array.isArray(newWall.transform)
              ? newWall.transform
              : (newWall.transform as any).elements;
            if (transformData && transformData.length >= 16) {
              transformData[12] = centerWorldX;
              transformData[14] = -centerWorldY;
            }
          }
          newWalls.push(newWall);
        }
        roomData.walls = newWalls;
      }
      // CASE B: Updating existing walls
      else {
        roomData.walls.forEach((wall, index) => {
          const startLocal = newLocalPolygon[index];
          const endLocal =
            newLocalPolygon[(index + 1) % newLocalPolygon.length];

          // FIX: Convert Local -> World using NEW transform
          const worldPoints = this._applyTransform(
            [startLocal, endLocal],
            newTransform
          );
          const startWorld = worldPoints[0];
          const endWorld = worldPoints[1];

          // Update Wall Points to World Coordinates
          if (wall.startPoint) {
            wall.startPoint.x = startWorld.x;
            wall.startPoint.y = startWorld.y;
          }
          if (wall.endPoint) {
            wall.endPoint.x = endWorld.x;
            wall.endPoint.y = endWorld.y;
          }

          // Recalculate Length
          if (wall.startPoint && wall.endPoint) {
            const dx = wall.endPoint.x - wall.startPoint.x;
            const dy = wall.endPoint.y - wall.startPoint.y;
            wall.length = Math.sqrt(dx * dx + dy * dy);
          }

          // ... (Existing logic for updating wall.transform matrix if needed) ...
          if (wall.transform) {
            const centerX = (startWorld.x + endWorld.x) / 2;
            const centerY = (startWorld.y + endWorld.y) / 2;
            const transformData = Array.isArray(wall.transform)
              ? wall.transform
              : (wall.transform as any).elements;
            if (transformData && transformData.length >= 16) {
              transformData[12] = centerX;
              transformData[14] = -centerY;
            }
          }
        });
      }
    }

    // 6. Update Room Data
    const newLocalBbox = this._getPolygonBbox(newLocalPolygon);
    const newLocalCenter = {
      x: newLocalBbox.x + newLocalBbox.width / 2,
      y: newLocalBbox.y + newLocalBbox.height / 2,
    };

    roomData.polygon = newLocalPolygon;
    roomData.center = newLocalCenter;
    roomData.transform = newTransform;
    roomData.areaSquareMeters = this._calculateAreaSquareMetersFromPolygon(
      roomData.polygon
    );

    // 7. Reset Visuals & Redraw room đã transform (resize + rotate) với transform mới
    // VẤN ĐỀ: Polygon được vẽ với world coordinates (đã transform qua _applyTransform),
    // còn walls được vẽ với local coordinates. Khi transform, cả hai đều được cập nhật với
    // local coordinates mới, nhưng cần đảm bảo chúng được vẽ lại với transform mới và khớp nhau.
    // GIẢI PHÁP: Vẽ lại toàn bộ room để đảm bảo polygon và walls đều được vẽ với transform mới.
    konvaGroup.scaleX(1);
    konvaGroup.scaleY(1);
    konvaGroup.rotation(0); // Reset rotation về 0 vì đã áp dụng vào transform matrix
    konvaGroup.position({ x: 0, y: 0 });

    // Lưu lại trạng thái selection trước khi vẽ lại
    const wasSelected = this.selectedIds.has(roomId);

    // Tạm thời remove transformend listener để tránh trigger khi vẽ lại
    konvaGroup.off('transformend');

    // Bỏ đánh dấu room đang được resize TRƯỚC KHI destroy
    // Điều này cho phép transformer được update mà không trigger lại resize
    this.roomsBeingResized.delete(roomId);

    // Xóa room group cũ và vẽ lại với dữ liệu mới
    // Việc vẽ lại đảm bảo polygon và walls đều được transform đúng và khớp nhau
    konvaGroup.destroy();
    this.drawSingleRoom(roomData);

    // Khôi phục selection, transformer và rotation control nếu cần
    if (wasSelected) {
      this.selectedIds.add(roomId);
      this._applyHighlight(roomId);

      // Đợi room group được vẽ xong trước khi update transformer và rotation control
      // Sử dụng requestAnimationFrame để đảm bảo DOM đã được update
      requestAnimationFrame(() => {
        // Update transformer với bounding box mới của room đã resize
        this._updateTransformer();

        // Không cần cập nhật rotation control vì room giờ dùng transformer để rotate

        // Force update layer để đảm bảo transformer được vẽ đúng
        const layer = this.konvaGroup.getLayer();
        if (layer) {
          layer.batchDraw();
        }
      });
    }

    // 8. Emit Events
    const payload: RoomResizedPayload = {
      roomId: this.getRoomIdentifier(roomData),
      newPolygon: roomData.polygon,
      newCenter: roomData.center,
      newTransform: roomData.transform,
      data: roomData,
    };
    console.log('this is run before emit');
    this.eventBus.emit('room-resized', payload);

    if (this.floorPlan) {
      this.floorPlan.updateRoomGeometry(
        this.getRoomIdentifier(roomData),
        roomData.polygon,
        roomData.center,
        roomData.transform
      );
    }
  }

  private handleWallClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomData,
    wallIndex: number,
    wallId: string
  ): void {
    const payload: WallClickedPayload = {
      roomId: room.identifier,
      wallIndex: wallIndex,
      wallId: wallId,
      data: room,
    };
    this.eventBus.emit('wall-clicked', payload);
  }

  private handleNodeDrag(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomData,
    nodeIndex: number,
    node: Konva.Circle
  ): void {
    // Vị trí đã được snap bởi dragBoundFunc
    const currentPosition = node.position();

    console.log('[handleNodeDrag] Position after snap:', {
      roomId: room.id,
      nodeIndex: nodeIndex,
      position: currentPosition,
      snapActive: this.isSnapActive,
      snapValue: this.currentSnapValue,
    });

    // ... [Existing Snap Indicator Logic] ...
    // (Keeping snap indicator logic as it relies on SnapManager and world coords)

    const prevIndex =
      (nodeIndex - 1 + room.polygon.length) % room.polygon.length;
    const nextIndex = (nodeIndex + 1) % room.polygon.length;

    if (this.isSnapActive) {
      const transformedPolygon = this._applyTransform(
        room.polygon,
        room.transform
      );

      // Scale logic for snap comparison
      const prevNodePos = {
        x: transformedPolygon[prevIndex].x * this.scale,
        y: transformedPolygon[prevIndex].y * -this.scale,
      };
      const nextNodePos = {
        x: transformedPolygon[nextIndex].x * this.scale,
        y: transformedPolygon[nextIndex].y * -this.scale,
      };

      const distToPrev = Math.sqrt(
        Math.pow(currentPosition.x - prevNodePos.x, 2) +
          Math.pow(currentPosition.y - prevNodePos.y, 2)
      );

      const distToNext = Math.sqrt(
        Math.pow(currentPosition.x - nextNodePos.x, 2) +
          Math.pow(currentPosition.y - nextNodePos.y, 2)
      );

      if (distToPrev < 1 || distToNext < 1) {
        const gridSnapped = this.snapManager.snapToGrid(currentPosition);
        this.showSnapIndicator(gridSnapped, SnapType.ENDPOINT);
      } else {
        const stageForSnap = this.konvaGroup.getStage();
        const stageScaleForSnap = stageForSnap ? stageForSnap.scaleX() : 1;
        const snapResult = this.snapManager.findBestSnap(
          currentPosition,
          this.data,
          room.identifier,
          nodeIndex,
          stageScaleForSnap
        );
        if (snapResult) {
          this.showSnapIndicator(snapResult.point, snapResult.type);
        } else {
          const gridSnapped = this.snapManager.snapToGrid(currentPosition);
          this.showSnapIndicator(gridSnapped, SnapType.GRID);
        }
      }
    } else {
      this.hideSnapIndicator();
    }

    // === CHANGED: Use _applyInverseTransform for coordinate conversion ===

    const localPoint = this._applyInverseTransform(
      currentPosition,
      room.transform
    );
    const localX = localPoint.x;
    const localY = localPoint.y;

    console.log('[COORDINATE CONVERSION]:', {
      worldPosition: currentPosition,
      transform: room.transform,
      localPosition: { x: localX.toFixed(2), y: localY.toFixed(2) },
    });

    // Update the room polygon point with local coordinates
    room.polygon[nodeIndex] = { x: localX, y: localY };
    this._updateRoomArea(room);

    // === AUTO-SNAP ADJACENT NODES ===
    if (this.isSnapActive) {
      const transformedPolygon = this._applyTransform(
        room.polygon,
        room.transform
      );
      const currentWorldPos = transformedPolygon[nodeIndex];
      const prevNodeWorldPos = transformedPolygon[prevIndex];
      const nextNodeWorldPos = transformedPolygon[nextIndex];

      const deltaXToPrev = Math.abs(currentWorldPos.x - prevNodeWorldPos.x);
      const deltaYToPrev = Math.abs(currentWorldPos.y - prevNodeWorldPos.y);
      const deltaXToNext = Math.abs(currentWorldPos.x - nextNodeWorldPos.x);
      const deltaYToNext = Math.abs(currentWorldPos.y - nextNodeWorldPos.y);

      // Update adjacent nodes in LOCAL space
      if (deltaXToPrev < deltaYToPrev) {
        // Snap prev node X
        const prevLocalNode = room.polygon[prevIndex];
        room.polygon[prevIndex] = { x: localX, y: prevLocalNode.y };

        const prevNodeCircle = node
          .getParent()
          ?.findOne(`#${room.id}-node-${prevIndex}`) as Konva.Circle;
        if (prevNodeCircle) {
          prevNodeCircle.position({
            x: currentPosition.x,
            y: prevNodeCircle.y(),
          });
        }
      } else {
        // Snap prev node Y
        const prevLocalNode = room.polygon[prevIndex];
        room.polygon[prevIndex] = { x: prevLocalNode.x, y: localY };

        const prevNodeCircle = node
          .getParent()
          ?.findOne(`#${room.id}-node-${prevIndex}`) as Konva.Circle;
        if (prevNodeCircle) {
          prevNodeCircle.position({
            x: prevNodeCircle.x(),
            y: currentPosition.y,
          });
        }
      }

      if (deltaXToNext < deltaYToNext) {
        // Snap next node X
        const nextLocalNode = room.polygon[nextIndex];
        room.polygon[nextIndex] = { x: localX, y: nextLocalNode.y };

        const nextNodeCircle = node
          .getParent()
          ?.findOne(`#${room.id}-node-${nextIndex}`) as Konva.Circle;
        if (nextNodeCircle) {
          nextNodeCircle.position({
            x: currentPosition.x,
            y: nextNodeCircle.y(),
          });
        }
      } else {
        // Snap next node Y
        const nextLocalNode = room.polygon[nextIndex];
        room.polygon[nextIndex] = { x: nextLocalNode.x, y: localY };

        const nextNodeCircle = node
          .getParent()
          ?.findOne(`#${room.id}-node-${nextIndex}`) as Konva.Circle;
        if (nextNodeCircle) {
          nextNodeCircle.position({
            x: nextNodeCircle.x(),
            y: currentPosition.y,
          });
        }
      }
    }

    // Update connected walls in real-time
    this.updateConnectedWalls(room, nodeIndex, node.getParent() as Konva.Group);

    // Recalculate room center
    const newBbox = this._getPolygonBbox(room.polygon);
    room.center = {
      x: newBbox.x + newBbox.width / 2,
      y: newBbox.y + newBbox.height / 2,
    };

    // Update label position
    const centerTransformed = this._applyTransform(
      [room.center],
      room.transform
    )[0];
    const label = node.getParent()?.findOne('Text') as Konva.Text;
    if (label) {
      label.position({ x: centerTransformed.x, y: centerTransformed.y });
    }
  }

  private handleNodeDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomData,
    nodeIndex: number,
    node: Konva.Circle
  ): void {
    console.log('[handleNodeDragEnd] Node drag ended');

    this.hideSnapIndicator();

    const newPosition = node.position();

    // === CHANGED: Use _applyInverseTransform ===
    const localPoint = this._applyInverseTransform(newPosition, room.transform);
    const localX = localPoint.x;
    const localY = localPoint.y;

    // Final update to room polygon with local coordinates
    room.polygon[nodeIndex] = { x: localX, y: localY };
    this._updateRoomArea(room);

    // Recalculate room center in local coordinates
    const newBbox = this._getPolygonBbox(room.polygon);
    room.center = {
      x: newBbox.x + newBbox.width / 2,
      y: newBbox.y + newBbox.height / 2,
    };

    // Redraw the entire room to ensure consistency
    this.drawAll();

    // Không cần cập nhật rotation control vì room giờ dùng transformer để rotate

    // Emit event for room shape change
    const payload: RoomNodeDraggedPayload = {
      roomId: room.identifier,
      nodeIndex: nodeIndex,
      newPosition: newPosition,
      newPolygon: room.polygon,
      newCenter: room.center,
      data: room,
    };
    this.eventBus.emit('room-node-dragged', payload);

    // Emit room-resized event để đồng bộ với FloorPlan model
    const resizePayload: RoomResizedPayload = {
      roomId: room.identifier,
      newPolygon: room.polygon,
      newCenter: room.center,
      newTransform: room.transform,
      data: room,
    };
    this.eventBus.emit('room-resized', resizePayload);
  }

  private updateConnectedWalls(
    room: RoomData,
    nodeIndex: number,
    konvaGroup: Konva.Group
  ): void {
    // IMPORTANT: Walls are rendered in world (transformed) coordinates
    // So we need to transform the local polygon before updating wall positions
    const transformedPolygon = this._applyTransform(
      room.polygon,
      room.transform
    );
    const currentPoint = transformedPolygon[nodeIndex];

    // Update the wall that starts at this node
    const currentWallIndex = nodeIndex;
    const currentWall = konvaGroup.findOne(
      `#${room.id}-wall-${currentWallIndex}`
    ) as Konva.Line;
    if (currentWall) {
      const nextPoint =
        transformedPolygon[(nodeIndex + 1) % transformedPolygon.length];
      currentWall.points([
        currentPoint.x,
        currentPoint.y,
        nextPoint.x,
        nextPoint.y,
      ]);
    }

    // Update the wall that ends at this node
    const prevWallIndex =
      (nodeIndex - 1 + transformedPolygon.length) % transformedPolygon.length;
    const prevWall = konvaGroup.findOne(
      `#${room.id}-wall-${prevWallIndex}`
    ) as Konva.Line;
    if (prevWall) {
      const prevPoint = transformedPolygon[prevWallIndex];
      prevWall.points([
        prevPoint.x,
        prevPoint.y,
        currentPoint.x,
        currentPoint.y,
      ]);
    }

    // Update room shape (also needs transformed coordinates)
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (roomShape) {
      roomShape.points(transformedPolygon.flatMap((p) => [p.x, p.y]));
    }

    konvaGroup.getLayer()?.batchDraw();
  }

  private _getPolygonBbox(polygon: Point[]): BoundingBox {
    if (!polygon || polygon.length === 0)
      return { x: 0, y: 0, width: 0, height: 0 };
    let minX = polygon[0].x,
      maxX = polygon[0].x;
    let minY = polygon[0].y,
      maxY = polygon[0].y;
    for (let i = 1; i < polygon.length; i++) {
      minX = Math.min(minX, polygon[i].x);
      maxX = Math.max(maxX, polygon[i].x);
      minY = Math.min(minY, polygon[i].y);
      maxY = Math.max(maxY, polygon[i].y);
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  }
  private handleRoomContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    roomData: RoomData
  ): void {
    e.evt.preventDefault();
    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const pointerPosition = stage.getPointerPosition();
    if (!pointerPosition) return;

    const payload: RoomContextMenuPayload = {
      roomId: this.getRoomIdentifier(roomData), // Use helper to get identifier
      top: pointerPosition.y,
      left: pointerPosition.x,
      data: roomData,
    };

    this.eventBus.emit('room-context-menu', payload);
  }
  public disableRoomDragging(): void {
    this.konvaGroup.find('.room-shape').forEach((shape) => {
      const group = shape.getParent() as Konva.Group;
      if (group) {
        group.draggable(false);
      }
    });
  }

  public enableRoomDragging(): void {
    this.konvaGroup.find('.room-shape').forEach((shape) => {
      const group = shape.getParent() as Konva.Group;
      if (group) {
        group.draggable(true);
      }
    });
  }
  setRotateMode(enabled: boolean): void {
    this.isRotateMode = enabled;

    // Cập nhật draggable cho tất cả room groups
    this.konvaGroup.getChildren().forEach((child) => {
      if (child instanceof Konva.Group) {
        if (child.name() === 'rotation-control-group') {
          // Show/hide rotation controls
          const rotationButton = child.findOne(
            '.rotation-button'
          ) as Konva.Group;

          if (rotationButton) rotationButton.visible(enabled);
        } else {
          child.draggable(!enabled); // Tắt drag khi rotate mode bật
        }
      }
    });

    this.konvaGroup.getLayer()?.batchDraw();
  }
  private clearAllRotationControls(): void {
    this.konvaGroup.getChildren().forEach((child) => {
      if (
        child instanceof Konva.Group &&
        child.name() === 'rotation-control-group'
      ) {
        child.destroy();
      }
    });
  }
  // End of Add 09/11/2025

  // DEPRECATED: Room rotation giờ sử dụng transformer của Konva (rotateEnabled: true)
  // Không cần rotation control riêng nữa
  public drawRotationControl(roomId: string): void {
    // Clear tất cả rotation controls cũ để tránh hiển thị chấm xanh
    this.clearAllRoomRotationControls();
  }

  // DEPRECATED: Room rotation giờ sử dụng transformer của Konva
  // Không cần cập nhật rotation control position nữa
  public updateRotationControlPosition(roomId: string): void {
    // Không làm gì - transformer tự động cập nhật
  }

  /**
   * Xóa tất cả room rotation controls từ stage và các layer
   * Room giờ dùng transformer của Konva để rotate, không cần rotation control riêng
   */
  private clearAllRoomRotationControls(): void {
    // Xóa từ rotationHelper trước
    this.rotationHelper.clearAllRotationControls();

    // Xóa từ konvaGroup
    this.konvaGroup.find('.rotation-control-group').forEach((control) => {
      control.destroy();
    });

    // Xóa từ stage (bao gồm cả RoomHandler rotation controls)
    const stage = this.konvaGroup.getStage();
    if (stage) {
      // Tìm tất cả rotation control groups từ mọi layer
      stage.find('.rotation-control-group').forEach((control) => {
        control.destroy();
      });

      // Tìm tất cả các group có id bắt đầu bằng 'rotation-control-'
      stage.find('Group').forEach((node) => {
        const id = node.id();
        if (
          id &&
          typeof id === 'string' &&
          id.startsWith('rotation-control-')
        ) {
          // Kiểm tra xem có phải là room rotation control không
          const roomId = id.replace('rotation-control-', '');
          const roomData = this.data.find((r) => {
            const roomIdentifier = this.getRoomIdentifier(r);
            return (
              roomIdentifier === roomId ||
              r.identifier === roomId ||
              (r as any).identifier === roomId
            );
          });
          if (roomData) {
            node.destroy();
          }
        }
      });

      // Xóa tất cả các Circle có id bắt đầu bằng 'button-' (rotation button)
      stage.find('Circle').forEach((node) => {
        const id = node.id();
        if (id && typeof id === 'string' && id.startsWith('button-')) {
          const roomId = id.replace('button-', '');
          const roomData = this.data.find((r) => {
            const roomIdentifier = this.getRoomIdentifier(r);
            return (
              roomIdentifier === roomId ||
              r.identifier === roomId ||
              (r as any).identifier === roomId
            );
          });
          if (roomData) {
            // Tìm parent group và destroy
            const parent = node.getParent();
            if (parent && parent.name() === 'rotation-control-group') {
              parent.destroy();
            }
          }
        }
      });

      // Batch draw để cập nhật
      stage.getLayers().forEach((layer) => {
        layer.batchDraw();
      });
    }
  }

  // ============================================================================
  // SNAP METHODS
  // ============================================================================

  private calculateNodeSnapPosition(
    pos: { x: number; y: number },
    room: RoomData,
    nodeIndex: number
  ): { x: number; y: number } {
    const stage = this.konvaGroup.getStage();
    const stageScale = stage ? stage.scaleX() : 1;

    return this.snapManager.calculateNodeSnapPosition(
      pos,
      room,
      nodeIndex,
      this.data,
      stageScale
    );
  }

  private calculateTransformerAnchorSnapPosition(newAbsPos: {
    x: number;
    y: number;
  }): { x: number; y: number } {
    return this.snapManager.calculateTransformerAnchorSnapPosition(newAbsPos);
  }

  private showSnapIndicator(position: Point, snapType: SnapType): void {
    console.log('[SNAP INDICATOR] Showing at position:', {
      x: position.x.toFixed(2),
      y: position.y.toFixed(2),
      type: snapType,
      snapValue: this.currentSnapValue,
    });

    this.hideSnapIndicator();

    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const transform = this.konvaGroup.getAbsoluteTransform();
    const screenPos = transform.point(position);

    this.snapIndicator = new Konva.Group({
      name: 'snap-indicator',
      listening: false,
      x: screenPos.x,
      y: screenPos.y,
    });

    let color = '#00FF00'; // Green for object snap
    if (snapType === SnapType.GRID) {
      color = '#0080FF'; // Blue for grid snap
    }

    const circle = new Konva.Circle({
      x: 0,
      y: 0,
      radius: 8,
      stroke: color,
      strokeWidth: 2,
      fill: 'transparent',
    });

    const crosshair = new Konva.Line({
      points: [-12, 0, 12, 0, 0, 0, 0, -12, 0, 12],
      stroke: color,
      strokeWidth: 1.5,
    });

    const label = new Konva.Text({
      x: 12,
      y: -20,
      text: snapType.toUpperCase(),
      fontSize: 10,
      fill: 'white',
      padding: 4,
      background: color,
    });

    const labelBg = new Konva.Rect({
      x: 12,
      y: -20,
      width: label.width(),
      height: label.height(),
      fill: color,
      cornerRadius: 3,
      opacity: 0.8,
    });

    this.snapIndicator.add(labelBg);
    this.snapIndicator.add(circle);
    this.snapIndicator.add(crosshair);
    this.snapIndicator.add(label);

    const layer = this.konvaGroup.getLayer();
    if (layer) {
      layer.add(this.snapIndicator);
      this.snapIndicator.moveToTop();
      layer.batchDraw();
    }
  }

  private hideSnapIndicator(): void {
    if (this.snapIndicator) {
      this.snapIndicator.destroy();
      this.snapIndicator = null;
      this.konvaGroup.getLayer()?.batchDraw();
    }
  }
}
