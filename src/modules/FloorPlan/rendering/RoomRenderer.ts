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
} from '../../../types'
import { multiplyMatrixAndVectors } from './temp'
const ROOM_COLOR_ACTIVE = '#e0f7fa'
const ROOM_COLOR_CANCELLED = '#ffcdd2'
const ROOM_BORDER_COLOR = '#00bcd4'
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b'
const ROOM_NAME = 'room-shape'

// Wall styling constants
const WALL_COLOR = '#333333';
const WALL_THICKNESS = 3;
const WALL_NODE_COLOR = '#ff6b6b';
const WALL_NODE_RADIUS = 4;


export class RoomRenderer {
  private roomsData: RoomData[]
  private roomGroup: Konva.Group
  private eventBus: EventBus
  private scale: number
  private selectedRoomIds: Set<string>
  private transformer: Konva.Transformer | null = null

  constructor(initialRoomsData: RoomData[], roomGroup: Konva.Group, eventBus: EventBus, scale: number) {
    this.roomsData = initialRoomsData
    this.roomGroup = roomGroup
    this.eventBus = eventBus || EventBus.getInstance()
    this.scale = scale
    this.selectedRoomIds = new Set()
  }

  updateRoomsData(newRoomsData: RoomData[]): void {
    this.roomsData = newRoomsData
  }

  /**
   * Update room data with floor transformation matrix
   * @param roomId - ID of the room to update
   * @param floorTransform - 4x4 transformation matrix from floors.transform
   */
  updateRoomFloorTransform(roomId: string, floorTransform: number[]): void {
    const room = this.roomsData.find(r => r.id === roomId)
    if (room) {
      room.transform = floorTransform
    }
  }

  /**
   * Set floor transform for all rooms
   * @param floorTransform - 4x4 transformation matrix from floors.transform
   */
  setFloorTransformForAllRooms(floorTransform: number[]): void {
    this.roomsData.forEach(room => {
      room.transform = floorTransform
    })
  }

  drawRooms(): void {
    this.roomGroup.destroyChildren()
    this.roomsData.forEach(room => {
      if (room.polygon && room.polygon.length > 0) {
        this.drawSingleRoom(room)
      }
    })
    this.selectedRoomIds.forEach(roomId => this._applyHighlight(roomId))
    this.roomGroup.getLayer()?.batchDraw()
  }

  private drawSingleRoom(room: RoomData): void {
    
    let konvaPosition = { x: 0, y: 0 };
    
    if (room.transform && room.transform.length === 16) {
        const transform = room.transform;
        const positionX = transform[12];
        const positionZ = transform[14];
        konvaPosition = { x: positionX, y: positionZ };
    }
  
    const roomContainerGroup = new Konva.Group({
      id: room.id,
      x: konvaPosition.x,
      y: konvaPosition.y,
      draggable: true,
      //rotation: rotationDegrees,
    });
    let vectors: number[][] =[];
    room.polygon.forEach(p=>{
      vectors.push([p.x,p.y])
    })    
    console.log(vectors)
    const rotationMatrix=[[0,1],[-1,0]]
    const rotatedVectors = multiplyMatrixAndVectors(rotationMatrix, vectors);
    const roomShape = new Konva.Line({
       points: room.polygon.flatMap(p => [p.x, p.y]),
      //points: rotatedVectors.flatMap(p => [p[0], p[1]]),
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


    this.roomGroup.add(roomContainerGroup)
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

    this.selectedRoomIds.forEach(roomId => {
      if (roomId !== draggedGroupId) {
        const otherGroup = this.roomGroup.findOne(`#${roomId}`)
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
    const roomData = this.roomsData.find(r => r.id === roomId);

    if (!roomData) return;

    // Get the original position from the data model
    const originalPos = { x: roomData.transform[12], y: roomData.transform[14] };

    const delta = {
      x: finalPos.x - originalPos.x,
      y: finalPos.y - originalPos.y
    };

    if (delta.x === 0 && delta.y === 0) return; // No drag occurred

    // Reset the group's position in Konva. It will be redrawn in the correct place by drawRooms().
    draggedGroup.position(originalPos);

    this.selectedRoomIds.forEach(selectedRoomId => {
      this.updateRoomPosition(selectedRoomId, delta);
    });

    this.drawRooms();

    // Prepare a delta payload for the main data model.
    const deltaForModel: Point = { x: delta.x, y: -delta.y }; // y is inverted for some models
    const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(this.selectedRoomIds).map(id => ({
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
      if (this.selectedRoomIds.size !== 1 || !this.selectedRoomIds.has(id)) {
        this.clearSelection()
      }
    }
    
    if (this.selectedRoomIds.has(id)) {
      this.selectedRoomIds.delete(id)
      this._removeHighlight(id)
    } else {
      this.selectedRoomIds.add(id)
      this._applyHighlight(id)
    }
    this._updateTransformer()
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedRoomIds))
    this.roomGroup.getLayer()?.batchDraw()
  }
  
  private updateRoomPosition(roomId: string, delta: Point): void {
    const room = this.roomsData.find(r => r.id === roomId);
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
    if (this.selectedRoomIds.size > 0) {
      this.selectedRoomIds.forEach(roomId => this._removeHighlight(roomId))
      this.selectedRoomIds.clear()

      // Notify the application that the selection is now empty.
      this.eventBus.emit('room-selection-changed', [])

      this.roomGroup.getLayer()?.batchDraw()
    }
  }

  private handleRoomDragStart(e: Konva.KonvaEventObject<DragEvent>, roomData: RoomData): void {
    e.cancelBubble = true
    if (!this.selectedRoomIds.has(roomData.id)) {
      this.clearSelection()
      this.selectedRoomIds.add(roomData.id)
      this._applyHighlight(roomData.id)
      this.eventBus.emit('room-selection-changed', Array.from(this.selectedRoomIds))
    }
  }
  
  private _applyHighlight(roomId: string): void {
    const roomGroup = this.roomGroup.findOne(`#${roomId}`) as Konva.Group
    if (!roomGroup) return
    const roomShape = roomGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    if (roomShape) {
      roomShape.stroke(ROOM_HIGHLIGHT_COLOR)
      roomShape.strokeWidth(4 / this.scale)
      roomGroup.moveToTop()
    }
  }

  private _removeHighlight(roomId: string): void {
    const roomGroup = this.roomGroup.findOne(`#${roomId}`) as Konva.Group
    if (!roomGroup) return
    const roomShape = roomGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    const roomData = this.roomsData.find(r => r.id === roomId)
    if (roomShape && roomData) {
      roomShape.stroke(ROOM_BORDER_COLOR)
      roomShape.strokeWidth(2 / this.scale)
    }
  }

  private _updateTransformer(): void {
    this._destroyTransformer()
    // Only show transformer when exactly ONE room is selected.
    if (this.selectedRoomIds.size === 1) {
      const roomId = this.selectedRoomIds.values().next().value
      const roomGroup = this.roomGroup.findOne(`#${roomId}`)
      if (roomGroup) {
        this.transformer = new Konva.Transformer({
          nodes: [roomGroup],
          keepRatio: false, // Allow non-uniform scaling
          borderDash: [3, 3],
          rotateEnabled: false,
        })
        
        // Listen for the end of a transform event
        roomGroup.on('transformend', (e: Konva.KonvaEventObject<Event>) => this.handleRoomResizeEnd(e))
        
        this.roomGroup.getLayer()?.add(this.transformer)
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
    const roomData = this.roomsData.find(r => r.id === roomId);
    if (!roomData) return;

    const roomShape = resizedGroup.findOne(`.${ROOM_NAME}`) as Konva.Line;
    if (!roomShape) return;

    // The group's transform now holds the combined scale and position change.
    const groupTransform = resizedGroup.getTransform();

    // Apply this transform to the original polygon points to get the new shape.
    const newPolygon: Point[] = [];
    const originalPolygon = roomData.polygon; // Use original data for calculation
    for (let i = 0; i < originalPolygon.length; i++) {
        const transformedPoint = groupTransform.point({
            x: originalPolygon[i].x,
            y: originalPolygon[i].y,
        });
        newPolygon.push(transformedPoint);
    }

    // The new position of the room is the group's new absolute position.
    const newPosition = resizedGroup.absolutePosition();

    // IMPORTANT: Reset the Konva group's transform properties before redrawing.
    resizedGroup.position({ x: 0, y: 0 });
    resizedGroup.scale({ x: 1, y: 1 });
    resizedGroup.rotation(0);

    // Update the data model.
    // The polygon points are now relative to the new top-left corner.
    const bbox = this._getPolygonBbox(newPolygon);
    roomData.polygon = newPolygon.map(p => ({
        x: p.x - bbox.x,
        y: p.y - bbox.y,
    }));
    
    // Update the room's main position in the transform matrix.
    roomData.transform[12] = bbox.x;
    roomData.transform[14] = bbox.y;

    // Recalculate center based on the new polygon and position.
    roomData.center = {
        x: (bbox.width / 2),
        y: (bbox.height / 2),
    };

    // Redraw everything from the updated data source.
    this.drawRooms();
    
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
    this.drawRooms()
    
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

  private updateConnectedWalls(room: RoomData, nodeIndex: number, roomGroup: Konva.Group): void {
    const polygon = room.polygon
    const currentPoint = polygon[nodeIndex]
    
    // Update the wall that starts at this node
    const currentWallIndex = nodeIndex
    const currentWall = roomGroup.findOne(`#${room.id}-wall-${currentWallIndex}`) as Konva.Line
    if (currentWall) {
      const nextPoint = polygon[(nodeIndex + 1) % polygon.length]
      currentWall.points([currentPoint.x, currentPoint.y, nextPoint.x, nextPoint.y])
    }
    
    // Update the wall that ends at this node
    const prevWallIndex = (nodeIndex - 1 + polygon.length) % polygon.length
    const prevWall = roomGroup.findOne(`#${room.id}-wall-${prevWallIndex}`) as Konva.Line
    if (prevWall) {
      const prevPoint = polygon[prevWallIndex]
      prevWall.points([prevPoint.x, prevPoint.y, currentPoint.x, currentPoint.y])
    }
    
    // Update room shape
    const roomShape = roomGroup.findOne(`.${ROOM_NAME}`) as Konva.Line
    if (roomShape) {
      roomShape.points(polygon.flatMap(p => [p.x, p.y]))
    }
    
    roomGroup.getLayer()?.batchDraw()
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
    const stage = this.roomGroup.getStage();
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
}