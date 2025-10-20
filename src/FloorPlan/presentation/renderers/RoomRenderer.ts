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


export class RoomRenderer extends BaseRenderer<RoomData> {
  private isSnapActive: boolean = false; // Thêm snap state
  private currentSnapValue: string = '1'; // Thêm snap value
  private floorPlan: FloorPlan | null = null;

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

  private drawSingleRoom(room: RoomData): void {
    const roomContainerGroup = new Konva.Group({
      id: room.id,
      draggable: true,
    });

    const transformPoints=this._applyTransform(room.polygon,room.transform)

    const roomShape = new Konva.Line({
       points: transformPoints.flatMap(p => [p.x, p.y]),
      fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : ROOM_COLOR_ACTIVE,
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
    } else {
      this.selectedIds.add(id)
      this._applyHighlight(id)
    }
    this._updateTransformer()
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds))
    this.konvaGroup.getLayer()?.batchDraw()
  }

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

  private handleRoomResizeEnd(e: Konva.KonvaEventObject<Event>): void {

    // check event snap is active
    if (this.isSnapActive) {

      console.log('Snap is active during resize')
      console.log('Feature Snap')

      console.log('isSnapActive:', this.isSnapActive)
      console.log(`Snap value changed to: ${this.currentSnapValue}`)

      // Implement snap logic here
      const konvaGroup = e.target as Konva.Group;
      const roomId = konvaGroup.id();
      const roomData = this.data.find(r => r.id === roomId);
      if (!roomData) return;

      // Lưu polygon cũ trước khi resize
      const oldPolygon = roomData.polygon.map(p => ({ x: p.x, y: p.y }));
      const oldCenter = { x: roomData.center.x, y: roomData.center.y };
      const oldTransform = [...roomData.transform];

      const scaleX = konvaGroup.scaleX();
      const scaleY = konvaGroup.scaleY();
      const groupPos = konvaGroup.position();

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

      // Detect resize direction based on scale changes
      const resizeDirection = this.detectResizeDirection(originalWorldPoints, newWorldPoints);
      console.log(`🎯 Resize direction detected: ${resizeDirection}`);

      // Apply smart snap based on resize direction
      const snapValue = parseFloat(this.currentSnapValue);
      if (!isNaN(snapValue) && snapValue > 0) {
        console.log(`🎯 Applying smart snap value ${snapValue} for direction: ${resizeDirection}`);
        console.log('📍 Points before snap:', newWorldPoints);

        this.applySmartSnap(newWorldPoints, resizeDirection, snapValue);

        console.log('📍 Points after smart snap:', newWorldPoints);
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
        this.floorPlan.updateRoomGeometry(roomData.id, roomData.polygon, roomData.center, roomData.transform);
        console.log('✅ FloorPlan model đã được cập nhật với polygon mới');
      } else {
        console.warn('❌ FloorPlan model không có sẵn để cập nhật!');
      }

      // Cập nhật polygon của object sau khi resize với snap
      console.log('🎉 === KẾT QUẢ SMART SNAP HOÀN THÀNH ===');
      console.log(`Room ID: ${roomData.id}`);
      console.log(`Room Name: ${roomData.name}`);
      console.log(`Snap Value Applied: ${this.currentSnapValue}`);
      console.log(`Resize Direction: ${resizeDirection}`);
      console.log('--- POLYGON CŨ ---');
      console.log('Old Polygon:', oldPolygon);
      console.log('--- POLYGON MỚI (ĐÃ SMART SNAP) ---');
      console.log('New Polygon (with smart snap):', roomData.polygon);
      console.log('New Center:', roomData.center);
      console.log('==================================================');
      return;
    }
    else{
      const konvaGroup = e.target as Konva.Group;
      const roomId = konvaGroup.id();
      const roomData = this.data.find(r => r.id === roomId);

      if (!roomData) return;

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

  // --- Wall and Node Interaction Handlers ---

  private handleWallClick(e: Konva.KonvaEventObject<MouseEvent>, room: RoomData, wallIndex: number, wallId: string): void {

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

  // ========== SMART SNAP METHODS ==========

  /**
   * Detect resize direction based on polygon changes
   */
  private detectResizeDirection(originalPoints: Point[], newPoints: Point[]): string {
    if (originalPoints.length !== newPoints.length) return 'unknown';

    // Calculate bounding boxes
    const originalBbox = this._getPolygonBbox(originalPoints);
    const newBbox = this._getPolygonBbox(newPoints);

    // Calculate size changes
    const widthChange = newBbox.width - originalBbox.width;
    const heightChange = newBbox.height - originalBbox.height;

    // Calculate position changes
    const xChange = newBbox.x - originalBbox.x;
    const yChange = newBbox.y - originalBbox.y;

    console.log(`📊 Size changes: width=${widthChange.toFixed(2)}, height=${heightChange.toFixed(2)}`);
    console.log(`📊 Position changes: x=${xChange.toFixed(2)}, y=${yChange.toFixed(2)}`);

    // Determine primary resize direction
    if (Math.abs(widthChange) > Math.abs(heightChange)) {
      if (xChange < 0) return 'left';    // Expanding left
      if (xChange > 0) return 'right';   // Expanding right
      return widthChange > 0 ? 'right' : 'left';
    } else {
      if (yChange < 0) return 'top';     // Expanding up
      if (yChange > 0) return 'bottom';  // Expanding down
      return heightChange > 0 ? 'bottom' : 'top';
    }
  }

  /**
   * Apply smart snap based on resize direction
   * - Kéo lên: Chỉ snap các điểm phía trên, giữ nguyên điểm phía dưới
   * - Kéo xuống: Chỉ snap các điểm phía dưới, giữ nguyên điểm phía trên
   * - Kéo sang trái: Chỉ snap các điểm bên trái, giữ nguyên điểm bên phải
   * - Kéo sang phải: Chỉ snap các điểm bên phải, giữ nguyên điểm bên trái
   */
  private applySmartSnap(points: Point[], direction: string, snapValue: number): void {
    if (points.length === 0) return;

    // Calculate bounding box to determine boundaries
    const bbox = this._getPolygonBbox(points);
    const centerX = bbox.x + bbox.width / 2;
    const centerY = bbox.y + bbox.height / 2;

    console.log(`🎯 Smart snap for direction: ${direction}`);
    console.log(`📐 Bbox: x=${bbox.x.toFixed(2)}, y=${bbox.y.toFixed(2)}, w=${bbox.width.toFixed(2)}, h=${bbox.height.toFixed(2)}`);
    console.log(`📐 Center: x=${centerX.toFixed(2)}, y=${centerY.toFixed(2)}`);

    points.forEach((point, index) => {
      const oldX = point.x;
      const oldY = point.y;
      let shouldSnapX = false;
      let shouldSnapY = false;

      // Determine which coordinates to snap based on direction
      switch (direction) {
        case 'top':
          // Kéo lên: snap các điểm phía trên (y < centerY)
          shouldSnapY = point.y < centerY;
          shouldSnapX = true; // Snap X for all points
          break;
        case 'bottom':
          // Kéo xuống: snap các điểm phía dưới (y > centerY)
          shouldSnapY = point.y > centerY;
          shouldSnapX = true; // Snap X for all points
          break;
        case 'left':
          // Kéo sang trái: snap các điểm bên trái (x < centerX)
          shouldSnapX = point.x < centerX;
          shouldSnapY = true; // Snap Y for all points
          break;
        case 'right':
          // Kéo sang phải: snap các điểm bên phải (x > centerX)
          shouldSnapX = point.x > centerX;
          shouldSnapY = true; // Snap Y for all points
          break;
        default:
          // Fallback: snap all points
          shouldSnapX = true;
          shouldSnapY = true;
      }

      // Apply snap function
      if (shouldSnapX) {
        point.x = Math.round(point.x / snapValue) * snapValue;
      }
      if (shouldSnapY) {
        point.y = Math.round(point.y / snapValue) * snapValue;
      }

      console.log(`Point ${index}: (${oldX.toFixed(3)}, ${oldY.toFixed(3)}) → (${point.x.toFixed(3)}, ${point.y.toFixed(3)}) [snapX:${shouldSnapX}, snapY:${shouldSnapY}]`);
    });
  }
}
