import Konva from 'konva'
import { EventBus } from '../../core/EventBus'
import {
  RoomData,
  Point,
  BoundingBox,
  RoomDraggedPayload,
  RoomResizedPayload,
  RoomNodeDraggedPayload,
  WallClickedPayload,
  RoomContextMenuPayload,
} from '../../../types'
import { MathUtils } from '../../utils/MathUtils'
import { BaseRenderer } from './BaseRenderer'
import { ViewerConfig } from '../../constants/ViewerConfig'
import { FloorPlan } from '../../domain/models/FloorPlan'
const ROOM_COLOR_ACTIVE = '#e0f7fa'
const ROOM_COLOR_CANCELLED = '#ffcdd2'
const ROOM_BORDER_COLOR = '#00bcd4'
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b'
const ROOM_NAME = 'room-shape'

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
  private floorPlan: FloorPlan | null = null;
   private isRotateMode: boolean = false;
  private rotateStartAngle: number = 0;
  private roomCenterOnRotateStart: { x: number, y: number } | null = null;
  private currentRotationAngle: number = 0; // Thêm để track góc hiện tại
  private rotationTrackCenter: { x: number, y: number } | null = null;
  constructor(initialRoomsData: RoomData[], konvaGroup: Konva.Group, eventBus: EventBus, scale: number, floorPlan?: FloorPlan) {
    super(initialRoomsData,konvaGroup,eventBus,scale);

    this.floorPlan = floorPlan || null;

    // Listen for snap state changes
    this.eventBus.on('snap-state-changed', (isActive: boolean) => {
      this.isSnapActive = isActive;
    });

    // Listen for snap value changes
    this.eventBus.on('snap-value-changed', (snapValue: string) => {
      this.currentSnapValue = snapValue;
    });
  }
  protected getType(): string { return 'room'; }

  updateRoomsData(newRoomsData: RoomData[]): void {
    this.data = newRoomsData
  }

  updateRoomFloorTransform(roomId: string, floorTransform: number[]): void {
    const room = this.data.find(r => r.id === roomId)
    if (room) {
      room.transform = floorTransform
    }
  }

  setFloorTransformForAllRooms(floorTransform: number[]): void {
    this.data.forEach(room => {
      room.transform = floorTransform
    })
  }

  drawAll(): void {
    this.konvaGroup.destroyChildren()
    this.data.forEach(room => {
      if (room.polygon && room.polygon.length > 0) {
        this.drawSingleRoom(room)
      }
    })
    this.selectedIds.forEach(roomId => this._applyHighlight(roomId))
    this.konvaGroup.getLayer()?.batchDraw()
  }

  /**
   * Get room color based on room name/type
   */
  private getRoomColor(roomName: string): string | null {
    const roomColors: Record<string, string> = {
      'Bedroom': '#e3f2fd',                    // Light Blue - Phòng ngủ
      'Living Room': '#f3e5f5',               // Light Purple - Phòng khách
      'Kitchen': '#fff3e0',                   // Light Orange - Bếp
      'Bathroom': '#e8f5e8',                  // Light Green - Phòng tắm
      'Office': '#f1f8e9',                    // Light Lime - Văn phòng
      'Storage': '#fafafa',                  // Light Gray - Kho chứa đồ
      'Dining Room': '#fff8e1',              // Light Yellow - Phòng ăn
      'Western Style Room': '#fce4ec',       // Light Pink - Phòng kiểu Tây
      'Japanese Style Room (Tatami)': '#e8f5e8', // Light Green - Phòng kiểu Nhật
      'Entrance Hall / Main Entrance': '#e1f5fe', // Light Cyan - Sảnh vào
      'Porch / Front Awning': '#f3e5f5',     // Light Purple - Hiên/Mái che
      'Garage / Car Storage': '#efebe9',      // Light Brown - Garage
      'Living & Dining Room': '#f1f8e9',      // Light Lime - Phòng khách + ăn
      'Living + Dining + Kitchen': '#fff3e0', // Light Orange - Phòng khách + ăn + bếp
      'Toilet': '#e8f5e8',                    // Light Green - Nhà vệ sinh
      'Washroom / Lavatory': '#e0f2f1',      // Light Teal - Phòng rửa mặt
      'Corridor / Hallway': '#f5f5f5',       // Light Gray - Hành lang
      'Balcony': '#e3f2fd',                  // Light Blue - Ban công
      'Decorative Alcove (Tokonoma)': '#fff8e1', // Light Yellow - Hốc trang trí
      'External Corridor (Engawa)': '#f3e5f5', // Light Purple - Hành lang ngoài
      'Loft / Open Space': '#fce4ec',         // Light Pink - Gác thông tầng
      'Earth Floor / Sunken Area': '#efebe9', // Light Brown - Sàn đất
      'Other': '#f5f5f5'                      // Light Gray - Khác
    }

    return roomColors[roomName] || null
  }

  private drawSingleRoom(room: RoomData): void {
    const roomContainerGroup = new Konva.Group({
      id: room.id,
      draggable: true,
    });

    const transformPoints=this._applyTransform(room.polygon,room.transform)

    // Determine room color based on room name/type
    const roomFillColor = this.getRoomColor(room.name) || ROOM_COLOR_ACTIVE

    const roomShape = new Konva.Line({
       points: transformPoints.flatMap(p => [p.x, p.y]),
      fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : roomFillColor,
      stroke: ROOM_BORDER_COLOR,
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: true,
      name: ROOM_NAME,
    })
    roomContainerGroup.add(roomShape)

    this.drawRoomWalls(room, roomContainerGroup);

    const center: Point[]=[{x:room.center.x, y: room.center.y}]
      const centerTransform=this._applyTransform(center,room.transform)
    const label = new Konva.Text({
        x: centerTransform[0].x,
        y: centerTransform[0].y,
        text: room.name || 'Room',
      fontSize: 14 / this.scale,
      fontFamily: 'Arial',
      fill: '#333',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      scaleY: -1,
        offsetX: (room.name || 'Room').length * (14 / 4) / this.scale,
      offsetY: 7 / this.scale,
    })
    roomContainerGroup.add(label)
    roomContainerGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => this.handleRoomClick(e, room))
    roomContainerGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => this.handleRoomDragStart(e, room))
    roomContainerGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => this.handleRoomDragMove(e))
    roomContainerGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => this.handleRoomDragEnd(e))
    roomContainerGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => this.handleRoomContextMenu(e, room))


    this.konvaGroup.add(roomContainerGroup)
  }
  drawRoomWalls(room: RoomData, roomContainerGroup: Konva.Group) {
    if (!room.polygon || room.polygon.length < 3) return;

    const wallThickness = WALL_THICKNESS / this.scale;
    const wallColor = WALL_COLOR;

    const transformPoints=this._applyTransform(room.polygon,room.transform)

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
          console.log(`Skipping deleted wall ${wall.id} for polygon edge ${i}`);

          // Optionally render a dashed line or different style for deleted walls
          const deletedWallLine = new Konva.Line({
            points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
            stroke: '#cccccc',
            strokeWidth: wallThickness / 3,
            lineCap: 'round',
            lineJoin: 'round',
            dash: [10, 10], // Dashed line to show where wall was
            listening: false,
            name: 'deleted-wall',
            opacity: 0.3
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
            id: wallId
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
            draggable: true
        });

        // Node click event
        node.on('click', (e) => {
            e.cancelBubble = true;
            e.evt.stopPropagation();
            console.log(`Node ${i} of room ${room.id} clicked`);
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

        roomContainerGroup.add(node);
      }
    }
    _applyTransform(points: Point[], transform: number[]) {
    if (!transform) {
      console.log('Không có transform matrix, sử dụng điểm gốc')
      return points
    }

    // Trích xuất dữ liệu transform
    const transformData = MathUtils.extractTransformData(transform)
    console.log('Transform data: ', transformData)

    // Áp dụng transform lên từng điểm
    return points.map((point) => {
      // Áp dụng rotation và translation
      const radians = (transformData.rotation * Math.PI) / 180
      const cos = Math.cos(radians)
      const sin = Math.sin(radians)

      // Rotate point around origin
      const rotatedX = point.x * cos - point.y * sin
      const rotatedY = point.x * sin + point.y * cos

      // Apply translation
      return {
        x: rotatedX + transformData.posX,
        y: rotatedY + transformData.posZ,
      }
    })
  }
  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target
    const draggedGroupPos = draggedGroup.position()
    const draggedGroupId = draggedGroup.id()

    // Áp dụng soft snap preview nếu snap đang active
    if (this.isSnapActive) {
      const step = this.getSnapStep();
      const scale = this.getCurrentScale();
      const snappedPos = this.calculateSnapPoint(draggedGroupPos, step, scale);

      if (this.shouldApplySoftSnap(draggedGroupPos, snappedPos)) {
        // Áp dụng soft snap preview cho group được kéo
        draggedGroup.position(snappedPos);

        // Áp dụng cùng vị trí cho các room khác được chọn
        this.selectedIds.forEach(roomId => {
          if (roomId !== draggedGroupId) {
            const otherGroup = this.konvaGroup.findOne(roomId)
            if (otherGroup) {
              otherGroup.position(snappedPos)
            }
          }
        });

        draggedGroup.getLayer()?.batchDraw();
        return;
      }
    }

    // Logic gốc: đồng bộ vị trí cho các room được chọn
    this.selectedIds.forEach(roomId => {
      if (roomId !== draggedGroupId) {

        const otherGroup = this.konvaGroup.findOne(roomId)
        if (otherGroup) {
          otherGroup.position(draggedGroupPos)
        }
      }
    })
  }

  private handleRoomDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target as Konva.Group;
    let finalPos = draggedGroup.position();
    const roomId = draggedGroup.id();
    const roomData = this.data.find(r => r.id === roomId);

    if (!roomData) return;

    // Áp dụng hard snap nếu snap đang active
    if (this.isSnapActive) {
      const step = this.getSnapStep();
      const scale = this.getCurrentScale();
      const snappedPos = this.calculateSnapPoint(finalPos, step, scale);

      // Áp dụng hard snap cho group được kéo
      draggedGroup.position(snappedPos);

      // Áp dụng cùng vị trí cho các room khác được chọn
      this.selectedIds.forEach(selectedRoomId => {
        if (selectedRoomId !== roomId) {
          const otherGroup = this.konvaGroup.findOne(selectedRoomId);
          if (otherGroup) {
            otherGroup.position(snappedPos);
          }
        }
      });

      finalPos = snappedPos;
      draggedGroup.getLayer()?.batchDraw();

      console.log('Hard snap applied:', {
        isSnapActive: this.isSnapActive,
        currentSnapValue: this.currentSnapValue,
        originalPos: finalPos,
        snappedPos: snappedPos
      });
    }

    const delta = {
      x: finalPos.x,
      y: -finalPos.y
    };

    if (delta.x === 0 && delta.y === 0) return; // No drag occurred

    const transformData = MathUtils.extractTransformData(roomData.transform);
    const radians = (transformData.rotation * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);

    const deltaForModel: Point = {
      x: delta.x * cos - delta.y * sin,
      y: delta.x * sin + delta.y * cos
    };

    this.selectedIds.forEach(selectedRoomId => {
      this.updateRoomPosition(selectedRoomId, deltaForModel);
    });

    this.drawAll();

    const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(this.selectedIds).map(id => ({
      roomId: id,
      delta: deltaForModel,
    }));

    // Notify the main model of the change.
    this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
  }

  private handleRoomClick(e: Konva.KonvaEventObject<MouseEvent>, roomData: RoomData): void {
    e.cancelBubble = true
    const { id } = roomData
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection()
      }
    }

    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id)
      this._removeHighlight(id)
      console.log('=== ROOM DESELECTED ===');
      console.log(`Room "${roomData.name}" (ID: ${id}) đã được hủy chọn`);
    } else {
      this.selectedIds.add(id)
      this._applyHighlight(id)

      // Console log dữ liệu room khi được chọn
      // console.log('=== ROOM SELECTED - HIỂN THỊ LƯỚI BAO QUANH ===');
      // console.log('Room details:', {
      //   id: roomData.id,
      //   name: roomData.name,
      //   status: roomData.status,
      //   center: roomData.center,
      //   polygon: roomData.polygon,
      //   transform: roomData.transform,
      //   zIndex: roomData.zIndex || 0,
      //   wallsCount: roomData.walls?.length || 0,
      //   polygonPoints: roomData.polygon?.length || 0,
      //   area: this._calculateArea(roomData.polygon)
      // });

      // Thêm thông tin chi tiết về lưới bao quanh
      if (roomData.polygon && roomData.polygon.length > 0) {
        console.log('=== THÔNG TIN LƯỚI BAO QUANH ===');
        console.log('Polygon points:', roomData.polygon.map((p, index) => `Point ${index + 1}: (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`));
        console.log('Center position:', `(${roomData.center.x.toFixed(2)}, ${roomData.center.y.toFixed(2)})`);

        // Tính kích thước bounding box
        const bounds = this._getRoomBounds(roomData.polygon);
        console.log('Bounding box:', bounds);
      }
    }
    this._updateTransformer()
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds))
    this.konvaGroup.getLayer()?.batchDraw()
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

  // Helper method để tính bounding box
  private _getRoomBounds(polygon: Point[]): { minX: number, minY: number, maxX: number, maxY: number, width: number, height: number } {
    if (polygon.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    const xs = polygon.map(p => p.x);
    const ys = polygon.map(p => p.y);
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
      height: Number((maxY - minY).toFixed(2))
    };
  }

  private updateRoomPosition(roomId: string, delta: Point): void {
    const room = this.data.find(r => r.id === roomId);
    if (!room) return;

    // Update the transform which stores the room's position
    if (room.transform && room.transform.length === 16) {
      room.transform[12] += delta.x;
      room.transform[14] += delta.y;
    } else {
      // Fallback if transform doesn't exist, though it should
      room.center.x += delta.x;
      room.center.y += delta.y;
      room.polygon = room.polygon.map(p => ({ x: p.x + delta.x, y: p.y + delta.y }));
    }
  }

  clearSelection(): void {
    // Only proceed if there are rooms currently selected.
    if (this.selectedIds.size > 0) {
      this.selectedIds.forEach(roomId => this._removeHighlight(roomId))
      this.selectedIds.clear()

      // Notify the application that the selection is now empty.
      this.eventBus.emit('room-selection-changed', [])

      this.konvaGroup.getLayer()?.batchDraw()
    }
  }

  private handleRoomDragStart(e: Konva.KonvaEventObject<DragEvent>, roomData: RoomData): void {
    e.cancelBubble = true
    if (!this.selectedIds.has(roomData.id)) {
      this.clearSelection()
      this.selectedIds.add(roomData.id)
      this._applyHighlight(roomData.id)
      this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds))
    }
  }

  private _applyHighlight(roomId: string): void {
    const konvaGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group
    if (!konvaGroup) return
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    if (roomShape) {
      roomShape.stroke(ROOM_HIGHLIGHT_COLOR)
      roomShape.strokeWidth(4 / this.scale)
    }
  }

  private _removeHighlight(roomId: string): void {
    const konvaGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group
    if (!konvaGroup) return
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    const roomData = this.data.find(r => r.id === roomId)
    if (roomShape && roomData) {
      roomShape.stroke(ROOM_BORDER_COLOR)
      roomShape.strokeWidth(2 / this.scale)
    }
  }

  private _updateTransformer(): void {
    this._destroyTransformer()
    // Only show transformer when exactly ONE room is selected.
    if (this.selectedIds.size === 1) {
      const roomId = this.selectedIds.values().next().value
      const konvaGroup = this.konvaGroup.findOne(`#${roomId}`)
      if (konvaGroup) {
        this.transformer = new Konva.Transformer({
          nodes: [konvaGroup],
          keepRatio: false, // Allow non-uniform scaling
          borderDash: [3, 3],
          rotateEnabled: false,
          centeredScaling: false, // Scale from edges/corners, not center
        })

        // Listen for the end of a transform event
        konvaGroup.on('transformend', (e: Konva.KonvaEventObject<Event>) => this.handleRoomResizeEnd(e))

        this.konvaGroup.getLayer()?.add(this.transformer)
      }
    }
  }

  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy()
      this.transformer = null
    }
  }

  private handleDragMoveSnap(e: Konva.KonvaEventObject<DragEvent>): void {
    // Kiểm tra điều kiện snap
    if (!this.isSnapActive) return;

    const konvaGroup = e.target as Konva.Group;
    const roomId = konvaGroup.id();
    const roomData = this.data.find(r => r.id === roomId);
    if (!roomData) return;

    const step = this.getSnapStep();
    const scale = this.getCurrentScale();
    const currentPos = konvaGroup.position();

    // Tính toán snapped position
    const snappedPos = this.calculateSnapPoint(currentPos, step, scale);

    // Kiểm tra xem có nên áp dụng soft snap preview không
    if (this.shouldApplySoftSnap(currentPos, snappedPos)) {
      // Áp dụng soft snap preview
      konvaGroup.position(snappedPos);
      konvaGroup.getLayer()?.batchDraw();
    }
  }

  private handleRoomResizeEnd(e: Konva.KonvaEventObject<Event>): void {
    const konvaGroup = e.target as Konva.Group;
    const roomId = konvaGroup.id();
    const roomData = this.data.find(r => r.id === roomId);

    if (!roomData) return;

    // check event snap is active
    // ========== SMART SNAP METHODS ==========
    if (this.isSnapActive) {
      console.log('Snap is active during resize');
      console.log('isSnapActive:', this.isSnapActive);
      console.log(`Snap value: ${this.currentSnapValue}`);

      // Áp dụng snap cho resize
      const step = this.getSnapStep();
      const scale = this.getCurrentScale();

      // Lấy vị trí hiện tại và áp dụng snap
      const currentPos = konvaGroup.position();
      const snappedPos = this.calculateSnapPoint(currentPos, step, scale);

      // Áp dụng snapped position
      konvaGroup.position(snappedPos);

      // Lấy scale hiện tại và áp dụng snap cho scale
      const currentScaleX = konvaGroup.scaleX();
      const currentScaleY = konvaGroup.scaleY();

      // Snap scale về các giá trị hợp lý (ví dụ: 0.5, 1, 1.5, 2, etc.)
      const snappedScaleX = this.snapValue(currentScaleX, 0.25);
      const snappedScaleY = this.snapValue(currentScaleY, 0.25);

      konvaGroup.scaleX(snappedScaleX);
      konvaGroup.scaleY(snappedScaleY);

      console.log('Snap applied during resize:', {
        originalPos: currentPos,
        snappedPos: snappedPos,
        originalScale: { x: currentScaleX, y: currentScaleY },
        snappedScale: { x: snappedScaleX, y: snappedScaleY }
      });

      konvaGroup.getLayer()?.batchDraw();
    }
    else {
      // Logic resize bình thường khi snap không active

      // Lưu polygon cũ trước khi resize
      const oldPolygon = roomData.polygon.map(p => ({ x: p.x, y: p.y }));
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
      const originalWorldPoints = this._applyTransform(roomData.polygon, roomData.transform);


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
        y: originalWorldBbox.y + originalWorldBbox.height / 2
      };

      const newWorldBbox = this._getPolygonBbox(newWorldPoints);
      const newWorldCenter = {
        x: newWorldBbox.x + newWorldBbox.width / 2,
        y: newWorldBbox.y + newWorldBbox.height / 2
      };

      const worldCenterDelta = {
        x: newWorldCenter.x - originalWorldCenter.x,
        y: newWorldCenter.y - originalWorldCenter.y
      };

      // Now convert new world points back to local space
      const radians = (transformData.rotation * Math.PI) / 180;
      const cos = Math.cos(radians);
      const sin = Math.sin(radians);

      // Calculate the new transform position
      const newTransformPosX = transformData.posX + worldCenterDelta.x;
      const newTransformPosZ = transformData.posZ + worldCenterDelta.y;

      const newLocalPolygon: Point[] = newWorldPoints.map(point => {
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
        y: newLocalBbox.y + newLocalBbox.height / 2
      };


      // Update transform matrix
      const newTransform = [...roomData.transform];
      newTransform[12] = newTransformPosX;
      newTransform[14] = -newTransformPosZ; // Remember: transform[14] = -posZ

      // Update room data
      roomData.polygon = newLocalPolygon;
      roomData.center = newLocalCenter;
      roomData.transform = newTransform;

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
        newTransform: roomData.transform
      };

      this.eventBus.emit('room-resized', payload);

      // Cập nhật FloorPlan model với polygon mới
      if (this.floorPlan) {
        // console.log('🔄 Updating FloorPlan model with new polygon...');
        // console.log('Room ID:', roomData.id);
        // console.log('New polygon:', roomData.polygon);
        // console.log('New center:', roomData.center);
        // console.log('New transform:', roomData.transform);
        this.floorPlan.updateRoomGeometry(roomData.id, roomData.polygon, roomData.center, roomData.transform);
        // console.log('✅ FloorPlan model đã được cập nhật với polygon mới');
      } else {
        console.warn('❌ FloorPlan model không có sẵn để cập nhật!');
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

  }

  /**
   * Simple snap function: Math.round(value / step) * step
   * This is the core snap logic used throughout the application
   *
   * Examples:
   * - snapValue(3.7, 0.5) → 3.5
   * - snapValue(5.8, 0.25) → 5.75
   * - snapValue(2.2, 1) → 2
   */
  private snapValue(value: number, step: number): number {
    return Math.round(value / step) * step;
  }

  /**
   * Tính toán snap position cho một điểm với step và scale hiện tại
   * @param pos Position hiện tại (pixel)
   * @param step Snap step (unit)
   * @param scale Scale hiện tại của stage
   * @returns Snapped position (pixel)
   */
  private calculateSnapPosition(pos: number, step: number, scale: number): number {
    const stepPx = step * UNIT_TO_PX * scale;
    return this.snapValue(pos, stepPx);
  }

  /**
   * Tính toán snap cho một Point với step và scale hiện tại
   * @param point Point hiện tại
   * @param step Snap step (unit)
   * @param scale Scale hiện tại của stage
   * @returns Snapped point
   */
  private calculateSnapPoint(point: Point, step: number, scale: number): Point {
    return {
      x: this.calculateSnapPosition(point.x, step, scale),
      y: this.calculateSnapPosition(point.y, step, scale)
    };
  }

  /**
   * Kiểm tra xem có nên áp dụng soft snap preview không
   * @param currentPos Vị trí hiện tại
   * @param snappedPos Vị trí đã snap
   * @returns true nếu khoảng cách <= threshold
   */
  private shouldApplySoftSnap(currentPos: Point, snappedPos: Point): boolean {
    const distance = Math.sqrt(
      Math.pow(snappedPos.x - currentPos.x, 2) +
      Math.pow(snappedPos.y - currentPos.y, 2)
    );
    return distance <= SNAP_THRESHOLD_PX;
  }

  /**
   * Lấy snap step từ currentSnapValue string
   * @returns Snap step dưới dạng number
   */
  private getSnapStep(): number {
    return parseFloat(this.currentSnapValue) || 1;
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


  private handleWallClick(e: Konva.KonvaEventObject<MouseEvent>, room: RoomData, wallIndex: number, wallId: string): void {
    console.log(`Wall ${wallIndex} of room ${room.id} clicked`)
    // Emit event for wall selection/editing
    const payload: WallClickedPayload = {
      roomId: room.id,
      wallIndex: wallIndex,
      wallId: wallId,
      room: room
    }
    this.eventBus.emit('wall-clicked', payload)
  }

  private handleNodeDrag(e: Konva.KonvaEventObject<DragEvent>, room: RoomData, nodeIndex: number, node: Konva.Circle): void {
    const newPosition = node.position()

    // IMPORTANT: node.position() is in world (transformed) coordinates
    // We need to convert it back to local (untransformed) coordinates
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

    // Update the room polygon point with local coordinates
    room.polygon[nodeIndex] = { x: localX, y: localY };

    // Update connected walls in real-time
    this.updateConnectedWalls(room, nodeIndex, node.getParent() as Konva.Group)

    // Recalculate room center in local coordinates
    const newBbox = this._getPolygonBbox(room.polygon)
    room.center = { x: newBbox.x + newBbox.width / 2, y: newBbox.y + newBbox.height / 2 }

    // Update label position (label uses transformed coordinates)
    const centerTransformed = this._applyTransform([room.center], room.transform)[0];
    const label = node.getParent()?.findOne('Text') as Konva.Text
    if (label) {
      label.position({ x: centerTransformed.x, y: centerTransformed.y })
    }
  }

  private handleNodeDragEnd(e: Konva.KonvaEventObject<DragEvent>, room: RoomData, nodeIndex: number, node: Konva.Circle): void {
    const newPosition = node.position()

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

    // Recalculate room center in local coordinates
    const newBbox = this._getPolygonBbox(room.polygon)
    room.center = { x: newBbox.x + newBbox.width / 2, y: newBbox.y + newBbox.height / 2 }

    // Redraw the entire room to ensure consistency
    this.drawAll()

    // Emit event for room shape change
    const payload: RoomNodeDraggedPayload = {
      roomId: room.id,
      nodeIndex: nodeIndex,
      newPosition: newPosition,
      newPolygon: room.polygon,
      newCenter: room.center
    }
    this.eventBus.emit('room-node-dragged', payload)
  }

  private updateConnectedWalls(room: RoomData, nodeIndex: number, konvaGroup: Konva.Group): void {
    // IMPORTANT: Walls are rendered in world (transformed) coordinates
    // So we need to transform the local polygon before updating wall positions
    const transformedPolygon = this._applyTransform(room.polygon, room.transform);
    const currentPoint = transformedPolygon[nodeIndex]

    // Update the wall that starts at this node
    const currentWallIndex = nodeIndex
    const currentWall = konvaGroup.findOne(`#${room.id}-wall-${currentWallIndex}`) as Konva.Line
    if (currentWall) {
      const nextPoint = transformedPolygon[(nodeIndex + 1) % transformedPolygon.length]
      currentWall.points([currentPoint.x, currentPoint.y, nextPoint.x, nextPoint.y])
    }

    // Update the wall that ends at this node
    const prevWallIndex = (nodeIndex - 1 + transformedPolygon.length) % transformedPolygon.length
    const prevWall = konvaGroup.findOne(`#${room.id}-wall-${prevWallIndex}`) as Konva.Line
    if (prevWall) {
      const prevPoint = transformedPolygon[prevWallIndex]
      prevWall.points([prevPoint.x, prevPoint.y, currentPoint.x, currentPoint.y])
    }

    // Update room shape (also needs transformed coordinates)
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    if (roomShape) {
      roomShape.points(transformedPolygon.flatMap(p => [p.x, p.y]))
    }

    konvaGroup.getLayer()?.batchDraw()
  }




  private _getPolygonBbox(polygon: Point[]): BoundingBox {
    if (!polygon || polygon.length === 0) return { x: 0, y: 0, width: 0, height: 0 }
    let minX = polygon[0].x, maxX = polygon[0].x
    let minY = polygon[0].y, maxY = polygon[0].y
    for (let i = 1; i < polygon.length; i++) {
      minX = Math.min(minX, polygon[i].x)
      maxX = Math.max(maxX, polygon[i].x)
      minY = Math.min(minY, polygon[i].y)
      maxY = Math.max(maxY, polygon[i].y)
    }
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
  }
  private handleRoomContextMenu(e: Konva.KonvaEventObject<PointerEvent>, roomData: RoomData): void {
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
    this.konvaGroup.getChildren().forEach(child => {
      if (child instanceof Konva.Group) {
        if (child.name() === 'rotation-control-group') {

          // Show/hide rotation controls
          const rotationTrack = child.findOne('.rotation-track') as Konva.Circle;
          const rotationButton = child.findOne('.rotation-button') as Konva.Circle;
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
    this.konvaGroup.getChildren().forEach(child => {
      if (child instanceof Konva.Group && child.name() === 'rotation-control-group') {
        child.destroy();
      }
    });
  }
  // End of Add by Long

  // Add by Long - Draw Rotation Control
  // Vẽ rotation control với circular track
  public drawRotationControl(roomId: string): void {
    const room = this.data.find(r => r.id === roomId)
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
      name: 'rotation-control-group'
    });


    // Vẽ track circle
    const rotationTrack = new Konva.Circle({
      x: roomGroup.position().x ,
      y: roomGroup.position().y + trackDistance,
      radius: trackRadius,
      stroke: '#3b82f6',
      strokeWidth: 3 / this.scale,
      dash: [8, 4],
      listening: false,
      name: 'rotation-track',
      id: `track-${room.id}`,
      opacity: 0.7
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
      opacity: 0.3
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
      shadowOffset: { x: 2, y: 2 }
    });

     // Icon xoay
    const rotationIcon = new Konva.Path({
      data: 'M8 3a5 5 0 1 0 4.546 2.914.5.5 0 0 1 .908-.417A6 6 0 1 1 8 2v1zM3.5 6a.5.5 0 0 1 .5.5v1.5a.5.5 0 0 1-1 0V6.5a.5.5 0 0 1 .5-.5z',
      fill: '#ffffff',
      scale: { x: 0.8 / this.scale, y: 0.8 / this.scale },
      offsetX: 8,
      offsetY: 8
    });

    rotationButton.add(buttonBg);
    rotationButton.add(rotationIcon);

    // Text hiển thị góc
    const angleText = new Konva.Text({
      x: roomGroup.position().x ,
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
      shadowOffset: { x: 0, y: 0 }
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
    this.rotateStartAngle = this.calculateAngle(trackCenter, rotationButton.position());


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
    const currentAngle = this.calculateAngle(trackCenter, rotationButton.position());
    const angleInDegrees = Math.round(currentAngle * (180 / Math.PI));
    let deltaAngle = currentAngle - this.rotateStartAngle;

    // Cập nhật text hiển thị góc
    angleText.text(`${angleInDegrees}°`);

    // Thêm snap points (tự động dừng tại các góc đặc biệt)
    const snapAngles = [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240, 255, 270, 285, 300, 315, 330, 345];
    const snapThreshold = 5; // Độ

    for (const snapAngle of snapAngles) {
      if (Math.abs(angleInDegrees - snapAngle) < snapThreshold) {
        // Snap to exact angle
        const snapRadians = (snapAngle * Math.PI) / 180;
        const snapX = trackCenter.x + Math.cos(snapRadians + Math.PI / 2) * trackRadius;
        const snapY = trackCenter.y + Math.sin(snapRadians + Math.PI / 2) * trackRadius;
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

    const finalAngle = this.calculateAngle(this.rotationTrackCenter, rotationButton.position());
    let totalRotation = finalAngle ;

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
        center: { x: room.center.x, y: room.center.y, z: 0 }
      });

      console.log(`Room ${room.id} rotated by ${(totalRotation * 180 / Math.PI).toFixed(2)}°`);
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
  // End of Add by Long

  // Add by Long - Calculate angle between two points
  private calculateAngle(center: { x: number, y: number }, point: { x: number, y: number }): number {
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
  // End of Add by Long
}
