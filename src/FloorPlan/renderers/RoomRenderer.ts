import Konva from 'konva'
import { EventBus } from '../core/EventBus'
import {
  RoomData,
  Point,
  BoundingBox,
  RoomDraggedPayload,
  RoomResizedPayload,
  RoomNodeDraggedPayload,
  WallClickedPayload,
  RoomContextMenuPayload,
} from '../../types'
import { MathUtils } from '../utils/MathUtils'
import { BaseRenderer } from './BaseRenderer'
import { ViewerConfig } from '../constants/ViewerConfig'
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


export class RoomRenderer extends BaseRenderer<RoomData> {

  constructor(initialRoomsData: RoomData[], konvaGroup: Konva.Group, eventBus: EventBus, scale: number) {
    super(initialRoomsData,konvaGroup,eventBus,scale);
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

  private drawSingleRoom(room: RoomData): void {

    let konvaPosition = { x: 0, y: 0 };

    if (room.transform && room.transform.length === 16) {
        const transform = room.transform;
        const positionX = transform[12];
        const positionZ = transform[14];
        konvaPosition = { x: positionX, y: positionZ };
    }
    console.log('room.transform:', room.transform)
    console.log('konvaPosition:', konvaPosition)
     const rotationMatrix=[[0,1],[-1,0]]
    let vectors: number[][] =[[konvaPosition.x,konvaPosition.y]];
    const rotatedVectors = MathUtils.multiplyMatrixAndVectors(rotationMatrix, vectors);
    console.log('rotatedVectors:', rotatedVectors)
    const roomContainerGroup = new Konva.Group({
      id: room.id,
      x: rotatedVectors[0][0],
      y: rotatedVectors[0][1],
      // x: 50,
      // y: 50,
      draggable: true,
      //rotation: rotationDegrees,
    });
    const roomShape = new Konva.Line({
       points: room.polygon.flatMap(p => [p.x, p.y]),
      fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : ROOM_COLOR_ACTIVE,
      stroke: ROOM_BORDER_COLOR,
      strokeWidth: 2 / this.scale,
      closed: true,
      listening: true,
      name: ROOM_NAME,
    })
    roomContainerGroup.add(roomShape)

    this.drawRoomWalls(room, roomContainerGroup);

    const label = new Konva.Text({
      x: room.center.x,
      y: room.center.y,
      text: room.name,
      fontSize: 14 / this.scale,
      fontFamily: 'Arial',
      fill: '#333',
      align: 'center',
      verticalAlign: 'middle',
      listening: false,
      scaleY: -1,
      offsetX: room.name.length * (14 / 4) / this.scale,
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

    // Create walls for each edge of the polygon
    for (let i = 0; i < room.polygon.length; i++) {
        const startPoint = room.polygon[i];
        const endPoint = room.polygon[(i + 1) % room.polygon.length];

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

  private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    const draggedGroup = e.target
    const draggedGroupPos = draggedGroup.position()
    const draggedGroupId = draggedGroup.id()
    console.log(this.konvaGroup)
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
    const finalPos = draggedGroup.position();
    const roomId = draggedGroup.id();
    const roomData = this.data.find(r => r.id === roomId);

    if (!roomData) return;

    const transform = roomData.transform;
    const originalKonvaPos = { x: transform[12], y: transform[14] };
    
    // Apply rotation to get the rotated original position
    const rotationMatrix = [[0, 1], [-1, 0]];
    const originalRotatedVectors = MathUtils.multiplyMatrixAndVectors(rotationMatrix, [[originalKonvaPos.x, originalKonvaPos.y]]);
    const originalPos = { x: originalRotatedVectors[0][0], y: originalRotatedVectors[0][1] };

    const delta = {
      x: finalPos.x - originalPos.x,
      y: finalPos.y - originalPos.y
    };

    if (delta.x === 0 && delta.y === 0) return; // No drag occurred

    // Invert the rotation to get the delta in the original coordinate system
    const inverseRotationMatrix = [[0, -1], [1, 0]]; // Inverse of [[0,1],[-1,0]]
    const unrotatedDelta = MathUtils.multiplyMatrixAndVectors(inverseRotationMatrix, [[delta.x, delta.y]]);
    const deltaForTransform = { x: unrotatedDelta[0][0], y: unrotatedDelta[0][1] };

    // Reset the group's position
    draggedGroup.position(originalPos);

    this.selectedIds.forEach(selectedRoomId => {
      this.updateRoomPosition(selectedRoomId, deltaForTransform);
    });

    this.drawAll();

    // Prepare a delta payload for the main data model.
    const deltaForModel: Point = { x: delta.x, y: -delta.y }; // y is inverted for some models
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
      konvaGroup.moveToTop()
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

  private handleRoomResizeEnd(e: Konva.KonvaEventObject<Event>): void {
    const resizedGroup = e.target as Konva.Group;
    const roomId = resizedGroup.id();
    const roomData = this.data.find(r => r.id === roomId);
    if (!roomData) return;

    const roomShape = resizedGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return;

    // Get the transform that includes scale and position changes
    const groupTransform = resizedGroup.getTransform();
    const newPolygon: Point[] = [];
    const originalPolygon = roomData.polygon;
    
    // Transform all polygon points to absolute coordinates
    for (let i = 0; i < originalPolygon.length; i++) {
        const transformedPoint = groupTransform.point({
            x: originalPolygon[i].x,
            y: originalPolygon[i].y,
        });
        newPolygon.push(transformedPoint);
    }

    // Calculate bounding box of the transformed polygon (in absolute/stage coordinates)
    const bbox = this._getPolygonBbox(newPolygon);

    // The top-left corner of the bounding box is now the new position
    // This is already in rotated (Konva) coordinates
    const newRotatedPosition = {
      x: bbox.x,
      y: bbox.y
    };

    // Invert rotation to get position in original coordinate system
    const inverseRotationMatrix = [[0, -1], [1, 0]];
    const unrotatedPosition = MathUtils.multiplyMatrixAndVectors(
      inverseRotationMatrix, 
      [[newRotatedPosition.x, newRotatedPosition.y]]
    );

    // Update the data model - normalize polygon to start at (0,0)
    roomData.polygon = newPolygon.map(p => ({
      x: p.x - bbox.x,
      y: p.y - bbox.y,
    }));

    // Update position in transform matrix (unrotated coordinates)
    roomData.transform[12] = unrotatedPosition[0][0];
    roomData.transform[14] = unrotatedPosition[0][1];

    // Recalculate center (relative to the normalized polygon)
    roomData.center = {
      x: bbox.width / 2,
      y: bbox.height / 2,
    };

    // IMPORTANT: Reset the Konva group's transform properties
    resizedGroup.position({ x: 0, y: 0 });
    resizedGroup.scale({ x: 1, y: 1 });
    resizedGroup.rotation(0);

    // Redraw everything from the updated data source.
    this.drawAll();

    // Emit an event with the final data for the main model.
    const payload: RoomResizedPayload = {
        roomId: roomId,
        newPolygon: roomData.polygon,
        newCenter: roomData.center,
        newTransform: roomData.transform,
    };
    this.eventBus.emit('room-resized', payload);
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

    // Update the room polygon point
    room.polygon[nodeIndex] = { x: newPosition.x, y: newPosition.y }

    // Update connected walls in real-time
    this.updateConnectedWalls(room, nodeIndex, node.getParent() as Konva.Group)

    // Recalculate room center
    const newBbox = this._getPolygonBbox(room.polygon)
    room.center = { x: newBbox.x + newBbox.width / 2, y: newBbox.y + newBbox.height / 2 }

    // Update label position
    const label = node.getParent()?.findOne('Text') as Konva.Text
    if (label) {
      label.position({ x: room.center.x, y: room.center.y })
    }
  }

  private handleNodeDragEnd(e: Konva.KonvaEventObject<DragEvent>, room: RoomData, nodeIndex: number, node: Konva.Circle): void {
    const newPosition = node.position()

    // Final update to room polygon
    room.polygon[nodeIndex] = { x: newPosition.x, y: newPosition.y }

    // Recalculate room center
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
    const polygon = room.polygon
    const currentPoint = polygon[nodeIndex]

    // Update the wall that starts at this node
    const currentWallIndex = nodeIndex
    const currentWall = konvaGroup.findOne(`#${room.id}-wall-${currentWallIndex}`) as Konva.Line
    if (currentWall) {
      const nextPoint = polygon[(nodeIndex + 1) % polygon.length]
      currentWall.points([currentPoint.x, currentPoint.y, nextPoint.x, nextPoint.y])
    }

    // Update the wall that ends at this node
    const prevWallIndex = (nodeIndex - 1 + polygon.length) % polygon.length
    const prevWall = konvaGroup.findOne(`#${room.id}-wall-${prevWallIndex}`) as Konva.Line
    if (prevWall) {
      const prevPoint = polygon[prevWallIndex]
      prevWall.points([prevPoint.x, prevPoint.y, currentPoint.x, currentPoint.y])
    }

    // Update room shape
    const roomShape = konvaGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    if (roomShape) {
      roomShape.points(polygon.flatMap(p => [p.x, p.y]))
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
}
