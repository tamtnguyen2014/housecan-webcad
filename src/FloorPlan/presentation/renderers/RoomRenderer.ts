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
import { getRoomTypeColor } from '../helpers/RoomDrawHelper';
const ROOM_COLOR_ACTIVE = '#e0f7fa';
const ROOM_COLOR_CANCELLED = '#ffcdd2';
const ROOM_BORDER_COLOR = '#00bcd4';
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b';
const ROOM_NAME = 'room-shape';

// Wall styling constants - sử dụng ViewerConfig
const WALL_COLOR = ViewerConfig.COLORS.WALL;
const WALL_THICKNESS = ViewerConfig.WALL.THICKNESS;
const WALL_NODE_COLOR = ViewerConfig.COLORS.NODE.FILL;
const WALL_NODE_RADIUS = ViewerConfig.RENDERING.NODE_RADIUS;

// Snap constants
const SNAP_THRESHOLD_PX = 10; // Ngưỡng để hiển thị soft snap preview
const UNIT_TO_PX = 1; // Conversion factor từ unit sang pixel (có thể điều chỉnh)

export class RoomRenderer extends BaseRenderer<RoomData> {
  private isSnapActive: boolean = false; // Thêm snap state
  private currentSnapValue: string = '1'; // Thêm snap value
  private gridModule: number = ViewerConfig.GRID.DEFAULT_MODULE; // Grid module value (mm) - động thay đổi theo user
  private floorPlan: FloorPlan | null = null;
  private isRotateMode: boolean = false;
  private rotateStartAngle: number = 0;
  private roomCenterOnRotateStart: { x: number; y: number } | null = null;
  private currentRotationAngle: number = 0; // Thêm để track góc hiện tại
  private rotationTrackCenter: { x: number; y: number } | null = null;
  private snapManager: SnapManager; // Snap Manager instance
  private snapIndicator: Konva.Group | null = null; // Visual snap indicator

  constructor(
    initialRoomsData: RoomData[],
    konvaGroup: Konva.Group,
    eventBus: EventBus,
    scale: number,
    floorPlan?: FloorPlan
  ) {
    super(initialRoomsData, konvaGroup, eventBus, scale);

    this.floorPlan = floorPlan || null;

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
      // console.log('[RoomRenderer] Snap value changed:', {
      //   stringValue: snapValue,
      //   parsedValue: numericValue,
      // });
      this.snapManager.setSnapValue(numericValue);

      // NOTE: We do NOT automatically re-snap all nodes when snap value changes
      // because this would modify the room shapes unexpectedly.
      // Instead, nodes will snap to the new grid value only when user actively drags them.
    });

    // Listen for grid module changes
    this.eventBus.on('grid-module-changed', (module: number) => {
      this.setGridModule(module);
    });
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
    const room = this.data.find((r) => r.id === roomId);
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
    this.konvaGroup.destroyChildren();
  }
  drawAll(): void {
    this.konvaGroup.destroyChildren();
    this.data.forEach((room) => {
      if (room.polygon && room.polygon.length > 0) {
        this.drawSingleRoom(room);
      }
    });

    this.selectedIds.forEach((roomId) => this._applyHighlight(roomId));
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Get room color based on room key or name
   * Priority: room.key > room.name
   * For duplicated rooms (ending with _copy), use the original room's color
   */
  private getRoomColor(room: { key?: string; name: string }): string | null {
    // Priority 1: Try to get color from room.key
    if (room.key) {
      const colorFromKey = getRoomTypeColor(room.key);
      if (colorFromKey) return colorFromKey;
    }

    // Priority 2: Fallback to room.name (for backward compatibility)
    // Nếu phòng có tên kết thúc bằng "_copy", lấy màu từ tên gốc
    let baseRoomName = room.name;
    if (room.name.endsWith('_copy')) {
      baseRoomName = room.name.replace('_copy', '');
    }

    const roomColors: Record<string, string> = {
      Bedroom: '#e3f2fd', // Light Blue - Phòng ngủ
      'Living Room': '#f3e5f5', // Light Purple - Phòng khách
      Kitchen: '#fff3e0', // Light Orange - Bếp
      Bathroom: '#e8f5e8', // Light Green - Phòng tắm
      Office: '#f1f8e9', // Light Lime - Văn phòng
      Storage: '#fafafa', // Light Gray - Kho chứa đồ
      'Dining Room': '#fff8e1', // Light Yellow - Phòng ăn
      'Western Style Room': '#fce4ec', // Light Pink - Phòng kiểu Tây
      'Japanese Style Room (Tatami)': '#e8f5e8', // Light Green - Phòng kiểu Nhật
      'Entrance Hall / Main Entrance': '#e1f5fe', // Light Cyan - Sảnh vào
      'Porch / Front Awning': '#f3e5f5', // Light Purple - Hiên/Mái che
      'Garage / Car Storage': '#efebe9', // Light Brown - Garage
      'Living & Dining Room': '#f1f8e9', // Light Lime - Phòng khách + ăn
      'Living + Dining + Kitchen': '#fff3e0', // Light Orange - Phòng khách + ăn + bếp
      Toilet: '#e8f5e8', // Light Green - Nhà vệ sinh
      'Washroom / Lavatory': '#e0f2f1', // Light Teal - Phòng rửa mặt
      'Corridor / Hallway': '#f5f5f5', // Light Gray - Hành lang
      Balcony: '#e3f2fd', // Light Blue - Ban công
      'Decorative Alcove (Tokonoma)': '#fff8e1', // Light Yellow - Hốc trang trí
      'External Corridor (Engawa)': '#f3e5f5', // Light Purple - Hành lang ngoài
      'Loft / Open Space': '#fce4ec', // Light Pink - Gác thông tầng
      'Earth Floor / Sunken Area': '#efebe9', // Light Brown - Sàn đất
      Other: '#f5f5f5', // Light Gray - Khác
    };

    const colorFromName = roomColors[baseRoomName] || null;
    // console.log(
    //   `[GET ROOM COLOR] Color from name '${baseRoomName}': ${colorFromName || 'NOT FOUND'}`
    // );
    return colorFromName;
  }

  private drawSingleRoom(room: RoomData): void {
    const roomContainerGroup = new Konva.Group({
      id: room.id,
      draggable: true,
    });

    this._updateRoomArea(room);
    console.log('room transform in drawSingleRoom: ', room.transform);
    const transformPoints = this._applyTransform(room.polygon, room.transform);

    // Determine room color based on room key or name
    const roomFillColor = this.getRoomColor(room) || ROOM_COLOR_ACTIVE;
      transformPoints.forEach((point, index) => {
        console.log(
          `      Point ${index + 1}: [${point.x.toFixed(3)}, ${point.y.toFixed(3)}]`
        );
      });    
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

    //this.drawRoomWalls(room, roomContainerGroup);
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
    roomContainerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleRoomDragStart(e, room)
    );
    roomContainerGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleRoomDragMove(e)
    );
    roomContainerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleRoomDragEnd(e)
    );
    roomContainerGroup.on(
      'contextmenu',
      (e: Konva.KonvaEventObject<PointerEvent>) =>
        this.handleRoomContextMenu(e, room)
    );

    this.konvaGroup.add(roomContainerGroup);
  }
  drawRoomWalls(room: RoomData, roomContainerGroup: Konva.Group) {
    if (!room.polygon || room.polygon.length < 3) return;

    const wallThickness = WALL_THICKNESS / this.scale;
    const wallColor = WALL_COLOR;

    const transformPoints = this._applyTransform(room.polygon, room.transform);
    let nodes: Konva.Circle[] = [];
    for (let i = 0; i < transformPoints.length; i++) {
      const startPoint = transformPoints[i];
      const endPoint = transformPoints[(i + 1) % transformPoints.length];

      // Check if wall exists for this polygon edge
      const wall = room.walls[i];
      if (!wall) {
        console.warn(`No wall found for polygon edge ${i} in room ${room.id}`);
        continue; // Skip this edge if no corresponding wall
      }

      const wallId = wall.id;

      // Check if this wall should be rendered (not deleted)
      if (wall && (wall.isDeleted || !wall.isVisible)) {
        // console.log(`Rendering deleted wall ${wall.id} for polygon edge ${i}`);

        // Render a dashed line for deleted walls (still clickable for restoration)
        const deletedWallLine = new Konva.Line({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: '#cccccc',
          strokeWidth: wallThickness / 3,
          lineCap: 'round',
          lineJoin: 'round',
          dash: [10, 10], // Dashed line to show where wall was
          listening: true, // Make it clickable so it can be restored
          name: 'deleted-wall',
          id: wallId,
          opacity: 0.5,
        });

        // Add hover effect for deleted walls
        deletedWallLine.on('mouseenter', () => {
          deletedWallLine.strokeWidth(wallThickness / 2);
          deletedWallLine.stroke('#4ade80'); // Green color to indicate it can be restored
          deletedWallLine.opacity(0.8);
          roomContainerGroup.getLayer()?.batchDraw();
        });

        deletedWallLine.on('mouseleave', () => {
          deletedWallLine.strokeWidth(wallThickness / 3);
          deletedWallLine.stroke('#cccccc');
          deletedWallLine.opacity(0.5);
          roomContainerGroup.getLayer()?.batchDraw();
        });

        // Click event for deleted wall
        deletedWallLine.on('click', (e) => {
          e.cancelBubble = true;
          e.evt.stopPropagation();
          this.handleWallClick(e, room, i, wallId);
        });

        roomContainerGroup.add(deletedWallLine);
        continue; // Skip normal wall rendering
      }

      const wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
        stroke: wallColor,
        strokeWidth: wallThickness,
        lineCap: 'round',
        lineJoin: 'round',
        listening: true, // Walls có thể interactive
        name: 'room-wall',
        id: wallId,
      });

      // Add hover effect cho walls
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

      // Click event cho wall
      wallLine.on('click', (e) => {
        e.cancelBubble = true; // Prevent room click
        e.evt.stopPropagation(); // Stop event propagation
        this.handleWallClick(e, room, i, wallId);
      });

      roomContainerGroup.add(wallLine);

      // Add wall nodes (corners) - có thể drag được
      const nodeRadius = WALL_NODE_RADIUS / this.scale;
      const node = new Konva.Circle({
        x: startPoint.x,
        y: startPoint.y,
        radius: nodeRadius,
        fill: WALL_NODE_COLOR,
        stroke: '#ffffff',
        strokeWidth: 1 / this.scale,
        listening: true, // Nodes có thể interactive
        name: 'room-wall-node',
        id: `${room.id}-node-${i}`,
        draggable: true,
        // dragBoundFunc để snap liên tục khi kéo
        dragBoundFunc: (pos) => {
          return this.calculateNodeSnapPosition(pos, room, i);
        },
      });

      // Node click event
      node.on('click', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        // console.log(`Node ${i} of room ${room.id} clicked`);
      });

      // Node drag events
      node.on('dragmove', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        this.handleNodeDrag(e, room, i, node);
      });

      node.on('dragend', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        this.handleNodeDragEnd(e, room, i, node);
      });
      nodes.push(node);
    }
    nodes.forEach((node) => {
      roomContainerGroup.add(node);
    });
  }
  drawRoomChildrenWalls(room: RoomData, roomContainerGroup: Konva.Group) {
    if (!room.walls) return;
    console.log('room children walls: ', room.walls);
    const wallThickness = WALL_THICKNESS / this.scale;
    const wallColor = WALL_COLOR;
    const transformPoints = this._applyTransform(room.polygon, room.transform);
    let nodes: Konva.Circle[] = [];
    room.walls.forEach((wall, idx) => {
      const wallTransform = wall.transform ? wall.transform.toArray() : [];
      const startPoint = wall.startPoint;
      const endPoint = wall.endPoint;
      //const startPoint = wall.startPoint ? this._applyTransform([wall.startPoint], wallTransform)[0] : {x: 0, y: 0};
      //const endPoint = wall.endPoint ? this._applyTransform([wall.endPoint], wallTransform)[0] : {x: 0, y: 0};
      console.log('startPoint: ', startPoint);
      console.log('endPoint: ', endPoint);
      if (!startPoint || !endPoint) return;
      const wallLine = new Konva.Line({
        points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
        stroke: wallColor,
        strokeWidth: wallThickness,
        lineCap: 'round',
        lineJoin: 'round',
        listening: true, // Walls có thể interactive
        name: 'room-wall',
        id: wall.id,
      });
      // Add hover effect cho walls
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

      // Click event cho wall
      wallLine.on('click', (e) => {
        e.cancelBubble = true; // Prevent room click
        // e.evt.stopPropagation(); // Stop event propagation
        this.handleWallClick(e, room, idx, wall.id);
      });
      roomContainerGroup.add(wallLine);

      // Add wall nodes (corners) - có thể drag được
      const nodeRadius = WALL_NODE_RADIUS / this.scale;
      const node = new Konva.Circle({
        x: startPoint.x,
        y: startPoint.y,
        radius: nodeRadius,
        fill: WALL_NODE_COLOR,
        stroke: '#ffffff',
        strokeWidth: 1 / this.scale,
        listening: true, // Nodes có thể interactive
        name: 'room-wall-node',
        id: `${room.id}-node-${idx}`,
        draggable: true,
        // dragBoundFunc để snap liên tục khi kéo
        dragBoundFunc: (pos) => {
          return this.calculateNodeSnapPosition(pos, room, idx);
        },
      });

      // Node click event
      node.on('click', (e) => {
        e.cancelBubble = true;
        e.evt.stopPropagation();
        // console.log(`Node ${i} of room ${room.id} clicked`);
      });

      // Node drag events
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
      nodes.push(node);
    });
    nodes.forEach((node) => {
      roomContainerGroup.add(node);
    });
  }

  _applyTransform(points: Point[], transform: number[]) {
    if (!transform) {
      // console.log('Không có transform matrix, sử dụng điểm gốc')
      return points;
    }

    // Sử dụng cách extract trực tiếp giống Wall (không dùng extractTransformData)
    const transformArray = Array.isArray(transform) ? transform : transform;

    if (transformArray.length < 16) {
      return points;
    }

    // THREE.js Matrix4.toArray() trả về column-major order:
    // [m00, m10, m20, m30, m01, m11, m21, m31, m02, m12, m22, m32, m03, m13, m23, m33]
    // Để transform 2D point (x, y) với matrix:
    // x' = m00*x + m01*y + m03 = array[0]*x + array[4]*y + array[12]
    // y' = m10*x + m11*y + m13 = array[1]*x + array[5]*y + array[13]
    // z' = m20*x + m21*y + m23 = array[2]*x + array[6]*y + array[14] (không dùng trực tiếp)

    // Nhưng trong hệ tọa độ này, Y và Z được swap (giống Wall sử dụng index[14] cho Z và đảo chiều)
    // Wall sử dụng: centerX = transformArray[12], centerZ = -transformArray[14]
    // Và extract rotation từ: Math.atan2(transformArray[8], transformArray[10])

    // Áp dụng transform matrix trực tiếp vào từng điểm
    return points.map((point) => {
      const x = point.x;
      const y = point.y;

      // Apply transform matrix: x' = m00*x + m01*y + m03
      const transformedX =
        transformArray[0] * x + transformArray[4] * y + transformArray[12];

      // Apply transform matrix cho Y: y' = m10*x + m11*y + m13
      // Nhưng cần đảo chiều Y (giống Wall sử dụng -transformArray[14] cho Z)
      // Vì trong hệ tọa độ này, Y trong 2D tương ứng với Z trong 3D
      const transformedY = -(
        transformArray[2] * x +
        transformArray[6] * y +
        transformArray[14]
      );

      return {
        x: transformedX,
        y: transformedY,
      };
    });
  }
  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target;
    const draggedGroupPos = draggedGroup.position();
    const draggedGroupId = draggedGroup.id();

    // Logic gốc: đồng bộ vị trí cho các room được chọn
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
    const roomData = this.data.find((r) => r.id === roomId);

    if (!roomData) return;

    const delta: Point = {
      x: finalPos.x,
      y: finalPos.y,
    };

    if (delta.x === 0 && delta.y === 0) return; // No drag occurred

    const transformData = MathUtils.extractTransformData(roomData.transform);
    const radians = (transformData.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const deltaForModel: Point = {
      x: delta.x * cos - delta.y * sin,
      y: delta.x * sin - delta.y * cos,
    };

    this.selectedIds.forEach((selectedRoomId) => {
      this.updateRoomPosition(selectedRoomId, deltaForModel, delta);
    });

    this.drawAll();

    const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(
      this.selectedIds
    ).map((id) => ({
      roomId: id,
      delta: deltaForModel,
    }));

    // Notify the main model of the change.
    this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
  }

  private handleRoomClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    roomData: RoomData
  ): void {
    e.cancelBubble = true;
    const { id } = roomData;
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection();
      }
    }
    console.log("room with id is click:", roomData.id)
    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      this._removeHighlight(id);
      // console.log('=== ROOM DESELECTED ===');
      // console.log(`Room "${roomData.name}" (ID: ${id}) đã được hủy chọn`);
    } else {
      this.selectedIds.add(id);
      this._applyHighlight(id);
    }
    this._updateTransformer();
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds));
    this.konvaGroup.getLayer()?.batchDraw();
  }

  // Helper method để tính diện tích polygon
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
    // console.log('[ROOM AREA] Grid module mm:', gridModuleMm);
    // console.log('[ROOM AREA] Area square units:', areaSquareUnits);
    const areaSquareMm = areaSquareUnits * gridModuleMm * gridModuleMm;
    // console.log('[ROOM AREA] Raw area (grid^2):', areaSquareUnits);
    // console.log('[ROOM AREA] Raw area (mm^2):', areaSquareMm);
    const areaSquareMeters = areaSquareMm / 1_000_000;
    // console.log('[ROOM AREA] Converted area (m^2):', areaSquareMeters);
    return Number.isFinite(areaSquareMeters) ? areaSquareMeters : 0;
  }

  private _updateRoomArea(room: RoomData): void {
    const area = this._calculateAreaSquareMetersFromPolygon(room.polygon);
    room.areaSquareMeters = area;
    if (this.floorPlan) {
      const modelRoom = this.floorPlan.getRoomById(room.id);
      if (modelRoom) {
        modelRoom.areaSquareMeters = area;
      }
    }
  }

  // Helper method để tính bounding box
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
  
  private updateRoomPosition(roomId: string, delta: Point, screenDelta?: Point): void {
    const room = this.data.find((r) => r.id === roomId);
    if (!room) return;

    // Update the transform which stores the room's position
    if (room.transform && room.transform.length === 16) {
      room.transform[12] += delta.x;
      room.transform[14] += delta.y;
    } else {
      // Fallback if transform doesn't exist, though it should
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
    // Only proceed if there are rooms currently selected.
    if (this.selectedIds.size > 0) {
      this.selectedIds.forEach((roomId) => this._removeHighlight(roomId));
      this.selectedIds.clear();

      // Notify the application that the selection is now empty.
      this.eventBus.emit('room-selection-changed', []);

      this.konvaGroup.getLayer()?.batchDraw();
    }
  }

  private handleRoomDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    roomData: RoomData
  ): void {
    e.cancelBubble = true;
    if (!this.selectedIds.has(roomData.id)) {
      this.clearSelection();
      this.selectedIds.add(roomData.id);
      this._applyHighlight(roomData.id);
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
    const roomData = this.data.find((r) => r.id === roomId);
    if (roomShape && roomData) {
      roomShape.stroke(ROOM_BORDER_COLOR);
      roomShape.strokeWidth(2 / this.scale);
    }
  }

  private _updateTransformer(): void {
    this._destroyTransformer();
    // Only show transformer when exactly ONE room is selected.
    if (this.selectedIds.size === 1) {
      const roomId = this.selectedIds.values().next().value;
      const konvaGroup = this.konvaGroup.findOne(`#${roomId}`);
      if (konvaGroup) {
        this.transformer = new Konva.Transformer({
          nodes: [konvaGroup],
          keepRatio: false, // Allow non-uniform scaling
          borderDash: [3, 3],
          rotateEnabled: false,
          centeredScaling: false, // Scale from edges/corners, not center
          // Apply snap-aware dragging to transformer anchors
          anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
            return this.calculateTransformerAnchorSnapPosition(newAbsPos);
          },
        });

        // Listen for the end of a transform event
        konvaGroup.on('transformend', (e: Konva.KonvaEventObject<Event>) =>
          this.handleRoomResizeEnd(e)
        );

        this.konvaGroup.getLayer()?.add(this.transformer);
      }
    }
  }

  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  private handleRoomResizeEnd(e: Konva.KonvaEventObject<Event>): void {
    const konvaGroup = e.target as Konva.Group;
    const roomId = konvaGroup.id();
    const roomData = this.data.find((r) => r.id === roomId);

    if (!roomData) return;

    // Logic resize bình thường khi snap không active

    // Lưu polygon cũ trước khi resize
    const oldPolygon = roomData.polygon.map((p) => ({ x: p.x, y: p.y }));
    const oldCenter = { x: roomData.center.x, y: roomData.center.y };
    const oldTransform = [...roomData.transform];

    // Get the current transform state from the group after resize
    const scaleX = konvaGroup.scaleX();
    const scaleY = konvaGroup.scaleY();
    const groupPos = konvaGroup.position();

    //test print
    // console.log('scaleX:', scaleX)
    // console.log('scaleY:', scaleY)
    // console.log('groupPos:', groupPos)
    // console.log('roomData.transform:', roomData.transform)
    // console.log('roomData.polygon:', roomData.polygon)
    // console.log('roomData.center:', roomData.center)
    // console.log('roomData.id:', roomData.id)
    // console.log('roomData.name:', roomData.name)

    // Get the room shape to see where points actually are after transformation
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return;

    // Get the original transformed points (before resize, in world space)
    const transformData = MathUtils.extractTransformData(roomData.transform);
    const originalWorldPoints = this._applyTransform(
      roomData.polygon,
      roomData.transform
    );

    const shapePoints = roomShape.points();
    const newWorldPoints: Point[] = [];

    for (let i = 0; i < shapePoints.length; i += 2) {
      const localX = shapePoints[i];
      const localY = shapePoints[i + 1];

      // Apply the group's transformation (scale + position)
      const worldX = localX * scaleX + groupPos.x;
      const worldY = localY * scaleY + groupPos.y;

      newWorldPoints.push({ x: worldX, y: worldY });
    }

    // Calculate the center shift in world space
    const originalWorldBbox = this._getPolygonBbox(originalWorldPoints);
    const originalWorldCenter = {
      x: originalWorldBbox.x + originalWorldBbox.width / 2,
      y: originalWorldBbox.y + originalWorldBbox.height / 2,
    };

    const newWorldBbox = this._getPolygonBbox(newWorldPoints);
    const newWorldCenter = {
      x: newWorldBbox.x + newWorldBbox.width / 2,
      y: newWorldBbox.y + newWorldBbox.height / 2,
    };

    const worldCenterDelta = {
      x: newWorldCenter.x - originalWorldCenter.x,
      y: newWorldCenter.y - originalWorldCenter.y,
    };

    // Now convert new world points back to local space
    const radians = (transformData.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    // Calculate the new transform position
    const newTransformPosX = transformData.posX + worldCenterDelta.x;
    const newTransformPosZ = transformData.posZ + worldCenterDelta.y;

    const newLocalPolygon: Point[] = newWorldPoints.map((point) => {
      // Remove translation with NEW transform position
      const translatedX = point.x - newTransformPosX;
      const translatedY = point.y - newTransformPosZ;

      // Reverse rotation
      const localX = translatedX * cos + translatedY * sin;
      const localY = -translatedX * sin + translatedY * cos;

      return { x: localX, y: localY };
    });

    // Calculate new local center
    const newLocalBbox = this._getPolygonBbox(newLocalPolygon);
    const newLocalCenter = {
      x: newLocalBbox.x + newLocalBbox.width / 2,
      y: newLocalBbox.y + newLocalBbox.height / 2,
    };

    // Update transform matrix
    const newTransform = [...roomData.transform];
    newTransform[12] = newTransformPosX;
    newTransform[14] = -newTransformPosZ; // Remember: transform[14] = -posZ

    // Update room data
    roomData.polygon = newLocalPolygon;
    roomData.center = newLocalCenter;
    roomData.transform = newTransform;
    roomData.areaSquareMeters = this._calculateAreaSquareMetersFromPolygon(
      roomData.polygon
    );

    // Reset the group's transform properties
    konvaGroup.scaleX(1);
    konvaGroup.scaleY(1);
    konvaGroup.position({ x: 0, y: 0 });

    // Redraw everything to reflect the changes
    this.drawAll();
    // Emit the resize event
    const payload: RoomResizedPayload = {
      roomId: roomData.id,
      newPolygon: roomData.polygon,
      newCenter: roomData.center,
      newTransform: roomData.transform,
    };

    this.eventBus.emit('room-resized', payload);

    // Cập nhật FloorPlan model với polygon mới
    if (this.floorPlan) {
      // console.log('Updating FloorPlan model with new polygon...');
      // console.log('Room ID:', roomData.id);
      // console.log('New polygon:', roomData.polygon);
      // console.log('New center:', roomData.center);
      // console.log('New transform:', roomData.transform);
      this.floorPlan.updateRoomGeometry(
        roomData.id,
        roomData.polygon,
        roomData.center,
        roomData.transform
      );
      // console.log('FloorPlan model đã được cập nhật với polygon mới');
    } else {
      console.warn('FloorPlan model không có sẵn để cập nhật!');
    }

    // Cập nhật polygon của object sau khi resize
    // console.log('=== SO SÁNH POLYGON CŨ VÀ MỚI SAU RESIZE ===');
    // console.log(`Room ID: ${roomData.id}`);
    // console.log(`Room Name: ${roomData.name}`);
    // console.log('--- POLYGON CŨ ---');
    // console.log('Old Polygon:', oldPolygon);
    // console.log('Old Center:', oldCenter);
    // console.log('Old Transform:', oldTransform);
    // console.log('--- POLYGON MỚI ---');
    // console.log('New Polygon:', roomData.polygon);
    // console.log('New Center:', roomData.center);
    // console.log('New Transform:', roomData.transform);
    // console.log('==========================================');
  }

  /**
   * Lấy scale hiện tại từ stage
   * @returns Scale hiện tại
   */
  private getCurrentScale(): number {
    const stage = this.konvaGroup.getStage();
    return stage ? stage.scaleX() : 1; // Giả sử scale đồng nhất
  }

  // --- Wall and Node Interaction Handlers ---

  private handleWallClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    room: RoomData,
    wallIndex: number,
    wallId: string
  ): void {
    
    const payload: WallClickedPayload = {
      roomId: room.id,
      wallIndex: wallIndex,
      wallId: wallId,
      room: room,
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

    // === IN RA 3 NODE LIÊN KẾT ===
    const prevIndex =
      (nodeIndex - 1 + room.polygon.length) % room.polygon.length;
    const nextIndex = (nodeIndex + 1) % room.polygon.length;

    console.log('[CONNECTED NODES]:', {
      previousNode: { index: prevIndex, position: room.polygon[prevIndex] },
      currentNode: { index: nodeIndex, position: room.polygon[nodeIndex] },
      nextNode: { index: nextIndex, position: room.polygon[nextIndex] },
    });

    // Hiển thị snap indicator nếu snap đang bật
    if (this.isSnapActive) {
      // Kiểm tra xem có đang snap với node liền kề không
      // Lưu ý: _applyTransform trả về meters, nhưng currentPosition là pixels
      // Cần scale lên pixels để so sánh đúng
      // floorPlanGroup có scaleX = scale, scaleY = -scale, nên cần invert Y
      const transformedPolygon = this._applyTransform(
        room.polygon,
        room.transform
      );

      // Scale lên pixels để so sánh với currentPosition (đã là pixels)
      // Lưu ý: floorPlanGroup có scaleY = -scale, nên cần invert Y
      const prevNodePos = {
        x: transformedPolygon[prevIndex].x * this.scale,
        y: transformedPolygon[prevIndex].y * -this.scale, // Invert Y để match với floorPlanGroup
      };
      const nextNodePos = {
        x: transformedPolygon[nextIndex].x * this.scale,
        y: transformedPolygon[nextIndex].y * -this.scale, // Invert Y để match với floorPlanGroup
      };

      const distToPrev = Math.sqrt(
        Math.pow(currentPosition.x - prevNodePos.x, 2) +
          Math.pow(currentPosition.y - prevNodePos.y, 2)
      );

      const distToNext = Math.sqrt(
        Math.pow(currentPosition.x - nextNodePos.x, 2) +
          Math.pow(currentPosition.y - nextNodePos.y, 2)
      );

      // Nếu đang snap với node liền kề, hiển thị ENDPOINT snap indicator
      // Nhưng vẫn snap về grid để đảm bảo indicator nằm đúng vị trí
      if (distToPrev < 1 || distToNext < 1) {
        const gridSnapped = this.snapManager.snapToGrid(currentPosition);
        this.showSnapIndicator(gridSnapped, SnapType.ENDPOINT);
      } else {
        // Sử dụng SnapManager để xác định loại snap chính xác
        // Truyền stage scale để điều chỉnh tolerance theo zoom level
        const stageForSnap = this.konvaGroup.getStage();
        const stageScaleForSnap = stageForSnap ? stageForSnap.scaleX() : 1;
        const snapResult = this.snapManager.findBestSnap(
          currentPosition,
          this.data,
          room.id,
          nodeIndex,
          stageScaleForSnap
        );
        if (snapResult) {
          // Hiển thị snap indicator tại vị trí đã được snap
          this.showSnapIndicator(snapResult.point, snapResult.type);
        } else {
          // Fallback: snap về grid và hiển thị vị trí đã snap
          const gridSnapped = this.snapManager.snapToGrid(currentPosition);
          this.showSnapIndicator(gridSnapped, SnapType.GRID);
        }
      }
    } else {
      this.hideSnapIndicator();
    }

    // === CONVERT TO LOCAL COORDINATES ===
    // IMPORTANT: node.position() is in world (transformed) coordinates
    // We need to convert it back to local (untransformed) coordinates
    const transformData = MathUtils.extractTransformData(room.transform);

    // Reverse the transformation: remove translation first
    const translatedX = currentPosition.x - transformData.posX;
    const translatedY = currentPosition.y - transformData.posZ;

    // Then reverse rotation
    const radians = (transformData.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const localX = translatedX * cos + translatedY * sin;
    const localY = -translatedX * sin + translatedY * cos;

    console.log('[COORDINATE CONVERSION]:', {
      worldPosition: currentPosition,
      transform: {
        posX: transformData.posX,
        posZ: transformData.posZ,
        rotation: transformData.rotation,
      },
      localPosition: { x: localX.toFixed(2), y: localY.toFixed(2) },
    });

    // Update the room polygon point with local coordinates
    room.polygon[nodeIndex] = { x: localX, y: localY };
    this._updateRoomArea(room);

    // === AUTO-SNAP ADJACENT NODES ===
    // Các node liền kề sẽ luôn snap theo node hiện tại (không cần điều kiện khoảng cách)
    if (this.isSnapActive) {
      // Xác định hướng di chuyển chính (X hoặc Y)
      const transformedPolygon = this._applyTransform(
        room.polygon,
        room.transform
      );
      const currentWorldPos = transformedPolygon[nodeIndex];
      const prevNodeWorldPos = transformedPolygon[prevIndex];
      const nextNodeWorldPos = transformedPolygon[nextIndex];

      // Tính độ lệch theo mỗi trục
      const deltaXToPrev = Math.abs(currentWorldPos.x - prevNodeWorldPos.x);
      const deltaYToPrev = Math.abs(currentWorldPos.y - prevNodeWorldPos.y);
      const deltaXToNext = Math.abs(currentWorldPos.x - nextNodeWorldPos.x);
      const deltaYToNext = Math.abs(currentWorldPos.y - nextNodeWorldPos.y);

      // Snap node trước theo trục gần nhất
      if (deltaXToPrev < deltaYToPrev) {
        // Kéo theo trục X (ngang) - snap node trước theo X
        const prevLocalNode = room.polygon[prevIndex];
        room.polygon[prevIndex] = { x: localX, y: prevLocalNode.y };
        console.log('[AUTO-SNAP] Previous node snapped to X:', localX);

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
        // Kéo theo trục Y (dọc) - snap node trước theo Y
        const prevLocalNode = room.polygon[prevIndex];
        room.polygon[prevIndex] = { x: prevLocalNode.x, y: localY };
        console.log('[AUTO-SNAP] Previous node snapped to Y:', localY);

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

      // Snap node sau theo trục gần nhất
      if (deltaXToNext < deltaYToNext) {
        // Kéo theo trục X (ngang) - snap node sau theo X
        const nextLocalNode = room.polygon[nextIndex];
        room.polygon[nextIndex] = { x: localX, y: nextLocalNode.y };
        console.log('[AUTO-SNAP] Next node snapped to X:', localX);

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
        // Kéo theo trục Y (dọc) - snap node sau theo Y
        const nextLocalNode = room.polygon[nextIndex];
        room.polygon[nextIndex] = { x: nextLocalNode.x, y: localY };
        console.log('[AUTO-SNAP] Next node snapped to Y:', localY);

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

    console.log('[DRAG COMPLETE]:', {
      updatedPolygon: room.polygon[nodeIndex],
      newCenter: room.center,
    });
  }
  /**
   * Hide snap indicator on drag end
   */
  private handleNodeDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    room: RoomData,
    nodeIndex: number,
    node: Konva.Circle
  ): void {
    console.log('[handleNodeDragEnd] Node drag ended');

    // Hide snap indicator
    this.hideSnapIndicator();

    const newPosition = node.position();

    // Convert from world (transformed) coordinates to local (untransformed) coordinates
    const transformData = MathUtils.extractTransformData(room.transform);

    // Reverse the transformation: remove translation first
    const translatedX = newPosition.x - transformData.posX;
    const translatedY = newPosition.y - transformData.posZ;

    // Then reverse rotation
    const radians = (transformData.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const localX = translatedX * cos + translatedY * sin;
    const localY = -translatedX * sin + translatedY * cos;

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

    // Emit event for room shape change
    const payload: RoomNodeDraggedPayload = {
      roomId: room.id,
      nodeIndex: nodeIndex,
      newPosition: newPosition,
      newPolygon: room.polygon,
      newCenter: room.center,
    };
    this.eventBus.emit('room-node-dragged', payload);

    // Emit room-resized event để đồng bộ với FloorPlan model
    const resizePayload: RoomResizedPayload = {
      roomId: room.id,
      newPolygon: room.polygon,
      newCenter: room.center,
      newTransform: room.transform,
    };
    this.eventBus.emit('room-resized', resizePayload);

    console.log('[handleNodeDragEnd] Complete', {
      finalLocalPosition: { x: localX, y: localY },
      updatedPolygon: room.polygon[nodeIndex],
      newCenter: room.center,
    });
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
    e.evt.preventDefault(); // Prevent the default browser context menu
    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const pointerPosition = stage.getPointerPosition();
    if (!pointerPosition) return;

    const payload: RoomContextMenuPayload = {
      roomId: roomData.id,
      top: pointerPosition.y,
      left: pointerPosition.x,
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
          const rotationTrack = child.findOne(
            '.rotation-track'
          ) as Konva.Circle;
          const rotationButton = child.findOne(
            '.rotation-button'
          ) as Konva.Circle;
          const centerDot = child.findOne('.center-dot') as Konva.Circle;

          if (rotationTrack) rotationTrack.visible(enabled);
          if (rotationButton) rotationButton.visible(enabled);
          if (centerDot) centerDot.visible(enabled);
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

  // Add 09/11/2025 - Draw Rotation Control
  // Vẽ rotation control với circular track
  public drawRotationControl(roomId: string): void {
    const room = this.data.find((r) => r.id === roomId);
    if (!room) {
      console.error(`Room with id ${roomId} not found`);
      return;
    }
    const trackRadius = 60 / this.scale; // Bán kính đường tròn
    const buttonRadius = 8 / this.scale; // Bán kính button

    // Tính khoảng cách từ center đến edge xa nhất của polygon
    const roomGroup = this.konvaGroup.findOne(`#${room.id}`) as Konva.Group;

    // Đặt track bên ngoài polygon với khoảng cách an toàn
    const trackDistance = trackRadius + 100 / this.scale; // Khoảng cách từ center room

    // Tạo rotation control group riêng biệt
    const rotationControlGroup = new Konva.Group({
      id: `rotation-control-${room.id}`,
      name: 'rotation-control-group',
    });

    // Vẽ track circle
    const rotationTrack = new Konva.Circle({
      x: roomGroup.position().x,
      y: roomGroup.position().y + trackDistance,
      radius: trackRadius,
      stroke: '#3b82f6',
      strokeWidth: 3 / this.scale,
      dash: [8, 4],
      listening: false,
      name: 'rotation-track',
      id: `track-${room.id}`,
      opacity: 0.7,
    });

    // Background track
    const backgroundTrack = new Konva.Circle({
      x: roomGroup.position().x,
      y: roomGroup.position().y + trackDistance,
      radius: trackRadius,
      stroke: '#e5e7eb',
      strokeWidth: 2 / this.scale,
      listening: false,
      name: 'background-track',
      id: `bg-track-${room.id}`,
      opacity: 0.3,
    });

    // Rotation button
    const rotationButton = new Konva.Group({
      x: roomGroup.position().x,
      y: roomGroup.position().y + trackRadius + trackDistance, // Vị trí ban đầu ở đỉnh
      listening: true,
      name: 'rotation-button',
      id: `button-${room.id}`,
      draggable: true,
    });

    // Background circle của button
    const buttonBg = new Konva.Circle({
      radius: buttonRadius,
      fill: '#3b82f6',
      stroke: '#ffffff',
      strokeWidth: 2 / this.scale,
      shadowColor: 'rgba(0,0,0,0.3)',
      shadowBlur: 6,
      shadowOffset: { x: 2, y: 2 },
    });

    // Icon xoay
    const rotationIcon = new Konva.Path({
      data: 'M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1zM3.5 6a.5.5 0 0 1 .5.5v1.5a.5.5 0 0 1-1 0V6.5a.5.5 0 0 1 .5-.5z',
      fill: '#ffffff',
      scale: { x: 0.8 / this.scale, y: 0.8 / this.scale },
      offsetX: 8,
      offsetY: 8,
    });

    rotationButton.add(buttonBg);
    rotationButton.add(rotationIcon);

    // Text hiển thị góc
    const angleText = new Konva.Text({
      x: roomGroup.position().x,
      y: roomGroup.position().y + trackDistance,
      text: '0°',
      fontSize: 12 / this.scale,
      fontFamily: 'Arial, sans-serif',
      fill: '#374151',
      align: 'center',
      listening: false,
      name: 'angle-text',
      id: `angle-${room.id}`,
      fontStyle: 'bold',
      scaleX: 1,
      scaleY: -1,
    });

    // Center dot circle
    const centerDot = new Konva.Circle({
      x: roomGroup.position().x,
      y: roomGroup.position().y + trackDistance,
      fill: '#3b82f6',
      listening: false,
      name: 'center-dot',
      id: `center-${room.id}`,
      shadowColor: 'rgba(59, 130, 246, 0.5)',
      shadowBlur: 4,
      shadowOffset: { x: 0, y: 0 },
    });

    // Hover effects cho rotation button
    rotationButton.on('mouseenter', () => {
      buttonBg.fill('#ff8c42');
      rotationButton.scale({ x: 1.2, y: 1.2 });
      centerDot.fill('#1d4ed8');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    rotationButton.on('mouseleave', () => {
      buttonBg.fill('#ff6b35');
      rotationButton.scale({ x: 1, y: 1 });
      centerDot.fill('#3b82f6');
      rotationControlGroup.getLayer()?.batchDraw();
    });

    // Drag start handler
    rotationButton.on('dragstart', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
      const trackCenter = { x: rotationTrack.x(), y: rotationTrack.y() };
      this.rotationTrackCenter = trackCenter;
      this.rotateStartAngle = this.calculateAngle(
        trackCenter,
        rotationButton.position()
      );

      const roomGroup = this.konvaGroup.findOne(`#${room.id}`) as Konva.Group;
      if (roomGroup) {
        roomGroup.offsetX(room.center.x);
        roomGroup.offsetY(room.center.y);
      }

      // Start display angle text
      angleText.visible(true);
      angleText.text('0°');

      // console.log('Rotation drag started:', {
      //   trackCenter,
      //   buttonPos: rotationButton.position(),
      //   startAngle: (this.rotateStartAngle * 180 / Math.PI).toFixed(2) + '°'
      // });
    });

    // Drag move handler
    rotationButton.on('dragmove', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
      const buttonPos = rotationButton.position();
      const trackCenter = { x: rotationTrack.x(), y: rotationTrack.y() };
      // Set the group's offset to the room center (so rotation happens around center)

      // Tính khoảng cách từ center đến button
      const dx = buttonPos.x - trackCenter.x;
      const dy = buttonPos.y - trackCenter.y;
      const distance = Math.sqrt(dx * dx + dy * dy);

      // Nếu button ở ngoài đường tròn, kéo nó về đường tròn
      if (distance > trackRadius) {
        const angle = Math.atan2(dy, dx);
        const newX = trackCenter.x + Math.cos(angle) * trackRadius;
        const newY = trackCenter.y + Math.sin(angle) * trackRadius;
        rotationButton.position({ x: newX, y: newY });
      }

      // Tính góc và xoay room
      const currentAngle = this.calculateAngle(
        trackCenter,
        rotationButton.position()
      );
      const angleInDegrees = Math.round(currentAngle * (180 / Math.PI));
      let deltaAngle = currentAngle - this.rotateStartAngle;

      // Cập nhật text hiển thị góc
      angleText.text(`${angleInDegrees}°`);

      // Thêm snap points (tự động dừng tại các góc đặc biệt)
      const snapAngles = [
        0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225,
        240, 255, 270, 285, 300, 315, 330, 345,
      ];
      const snapThreshold = 5; // Độ

      for (const snapAngle of snapAngles) {
        if (Math.abs(angleInDegrees - snapAngle) < snapThreshold) {
          // Snap to exact angle
          const snapRadians = (snapAngle * Math.PI) / 180;
          const snapX =
            trackCenter.x + Math.cos(snapRadians + Math.PI / 2) * trackRadius;
          const snapY =
            trackCenter.y + Math.sin(snapRadians + Math.PI / 2) * trackRadius;
          rotationButton.position({ x: snapX, y: snapY });
          angleText.text(`${snapAngle}°`);
          break;
        }
      }

      // Nếu delta angle > π, có nghĩa là đã xoay ngược chiều kim đồng hồ qua điểm 0°
      if (deltaAngle > Math.PI) {
        deltaAngle -= 2 * Math.PI;
      }
      // Nếu delta angle < -π, có nghĩa là đã xoay thuận chiều kim đồng hồ qua điểm 0°
      else if (deltaAngle < -Math.PI) {
        deltaAngle += 2 * Math.PI;
      }

      const roomGroup = this.konvaGroup.findOne(`#${room.id}`) as Konva.Group;
      if (roomGroup) {
        roomGroup.rotation(currentAngle * (180 / Math.PI));
        roomGroup.getLayer()?.batchDraw();
      }
    });

    // Drag end handler
    rotationButton.on('dragend', (e) => {
      e.cancelBubble = true;
      e.evt.stopPropagation();
      if (!this.rotationTrackCenter) return;

      const finalAngle = this.calculateAngle(
        this.rotationTrackCenter,
        rotationButton.position()
      );
      let totalRotation = finalAngle;

      // Xử lý việc chuyển đổi qua điểm 0°/360°
      if (totalRotation > Math.PI) {
        totalRotation -= 2 * Math.PI;
      } else if (totalRotation < -Math.PI) {
        totalRotation += 2 * Math.PI;
      }

      // Reset visual rotation
      const roomGroup = this.konvaGroup.findOne(`#${room.id}`) as Konva.Group;
      if (roomGroup) {
        roomGroup.rotation(0);
      }
      // Emit event
      if (Math.abs(totalRotation) > Math.PI / 180) {
        this.eventBus.emit('room-rotated', {
          roomId: room.id,
          angle: totalRotation,
          center: { x: room.center.x, y: room.center.y, z: 0 },
        });

        // console.log(`Room ${room.id} rotated by ${(totalRotation * 180 / Math.PI).toFixed(2)}°`);
      }

      // Reset state
      this.rotateStartAngle = 0;
      this.rotationTrackCenter = null;
      this.currentRotationAngle = 0;

      roomGroup?.getLayer()?.batchDraw();
    });
    // Thêm vào group
    rotationControlGroup.add(rotationTrack);
    rotationControlGroup.add(rotationButton);
    rotationControlGroup.add(centerDot);
    rotationControlGroup.add(backgroundTrack);
    rotationControlGroup.add(angleText);

    // Ban đầu ẩn angle text
    angleText.visible(false);

    // Ban đầu ẩn rotation control
    rotationTrack.visible(true);
    rotationButton.visible(true);
    centerDot.visible(true);

    // Thêm rotation control group vào main konva group
    this.konvaGroup.add(rotationControlGroup);
  }
  // End of Add 09/11/2025

  // Add 09/11/2025 - Calculate angle between two points
  private calculateAngle(
    center: { x: number; y: number },
    point: { x: number; y: number }
  ): number {
    // Tính vector từ center đến point
    const dx = point.x - center.x;
    const dy = point.y - center.y;

    // Tính góc với Math.atan2 (trả về [-π, π])
    let angle = Math.atan2(dy, dx);

    // Chuyển đổi từ [-π, π] sang [0, 2π] để dễ tính toán
    if (angle < 0) {
      angle += 2 * Math.PI;
    }

    // Điều chỉnh để bắt đầu từ đỉnh (12 giờ) thay vì bên phải (3 giờ)
    // Trừ đi π/2 để xoay hệ tọa độ
    angle = angle - Math.PI / 2;

    // Normalize lại về [0, 2π]
    if (angle < 0) {
      angle += 2 * Math.PI;
    }

    return angle;
  }
  // End of Add 09/11/2025

  // ============================================================================
  // SNAP METHODS - Tất cả các hàm liên quan đến snap logic
  // ============================================================================

  /**
   * Tính toán snap position cho node khi drag
   * Gọi SnapManager để xử lý toàn bộ logic snap
   */
  private calculateNodeSnapPosition(
    pos: { x: number; y: number },
    room: RoomData,
    nodeIndex: number
  ): { x: number; y: number } {
    // Lấy stage scale để điều chỉnh tolerance theo zoom level
    const stage = this.konvaGroup.getStage();
    const stageScale = stage ? stage.scaleX() : 1;

    // Gọi SnapManager để tính toán snap position
    return this.snapManager.calculateNodeSnapPosition(
      pos,
      room,
      nodeIndex,
      this.data,
      stageScale
    );
  }

  /**
   * Tính toán snap position cho transformer anchor khi drag
   * Gọi SnapManager để xử lý logic snap
   */
  private calculateTransformerAnchorSnapPosition(newAbsPos: {
    x: number;
    y: number;
  }): { x: number; y: number } {
    // Gọi SnapManager để tính toán snap position
    return this.snapManager.calculateTransformerAnchorSnapPosition(newAbsPos);
  }

  /**
   * Show snap indicator at snap point
   */
  private showSnapIndicator(position: Point, snapType: SnapType): void {
    // Log snap indicator position for debugging
    console.log('[SNAP INDICATOR] Showing at position:', {
      x: position.x.toFixed(2),
      y: position.y.toFixed(2),
      type: snapType,
      snapValue: this.currentSnapValue,
    });

    // Remove existing indicator
    this.hideSnapIndicator();

    // Get stage for coordinate conversion
    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    // Convert world position to screen position (unaffected by zoom/pan)
    const transform = this.konvaGroup.getAbsoluteTransform();
    const screenPos = transform.point(position);

    // Create new indicator group at screen coordinates (not affected by zoom/pan)
    this.snapIndicator = new Konva.Group({
      name: 'snap-indicator',
      listening: false,
      // Remove from room group transform by positioning at stage level
      x: screenPos.x,
      y: screenPos.y,
    });

    // Choose color based on snap type
    let color = '#00FF00'; // Green for object snap
    if (snapType === SnapType.GRID) {
      color = '#0080FF'; // Blue for grid snap
    }

    // Draw snap circle (fixed size regardless of zoom)
    const circle = new Konva.Circle({
      x: 0,
      y: 0,
      radius: 8,
      stroke: color,
      strokeWidth: 2,
      fill: 'transparent',
    });

    // Draw crosshair (fixed size regardless of zoom)
    const crosshair = new Konva.Line({
      points: [-12, 0, 12, 0, 0, 0, 0, -12, 0, 12],
      stroke: color,
      strokeWidth: 1.5,
    });

    // Add snap type label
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

    // Add to stage layer directly (not to konvaGroup) so it's not affected by zoom/pan
    const layer = this.konvaGroup.getLayer();
    if (layer) {
      layer.add(this.snapIndicator);
      this.snapIndicator.moveToTop();
      layer.batchDraw();
    }

    console.log('[SNAP INDICATOR] Shown at', position, 'Type:', snapType);
  }

  /**
   * Hide snap indicator
   */
  private hideSnapIndicator(): void {
    if (this.snapIndicator) {
      this.snapIndicator.destroy();
      this.snapIndicator = null;
      this.konvaGroup.getLayer()?.batchDraw();
    }
  }

  // ============================================================================
  // END OF SNAP METHODS
  // ============================================================================
}
