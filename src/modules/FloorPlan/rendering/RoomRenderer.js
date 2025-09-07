// src/modules/FloorPlan/rendering/RoomRenderer.js
import Konva from 'konva';
import { EventBus } from '../core/EventBus'; // Assuming EventBus path

const ROOM_COLOR_ACTIVE = '#e0f7fa'; // Light blue
const ROOM_COLOR_CANCELLED = '#ffcdd2'; // Light red
const ROOM_BORDER_COLOR = '#00bcd4'; // Cyan
const ROOM_HIGHLIGHT_COLOR = '#ffeb3b'; // Yellow for focused

class RoomRenderer {
    constructor(roomsData, roomGroup, eventBus,scale) {
        this.roomsData = roomsData; // Flattened room data from FloorPlan.getFlattenedActiveElementsForViewer()
        this.roomGroup = roomGroup;
        this.eventBus = eventBus || EventBus.getInstance();
        this.selectedRoomId = null; // Store the ID of the currently selected room
        this.scale = scale;
    }

    drawRooms() {
        console.log('Drawing rooms:', this.roomsData);
        console.log('Room group:', this.roomGroup);
        console.log('Event bus:', this.eventBus);
        console.log('Selected room ID:', this.selectedRoomId);
        this.roomGroup.destroyChildren(); // Clear existing rooms

        this.roomsData.forEach(room => {
            if (room.polygon && room.polygon.length > 0) {
                // Konva expects an array of numbers like [x1, y1, x2, y2, ...]
                const points = room.polygon.flatMap(p => [p.x, p.y]);

                const roomShape = new Konva.Line({
                    points: points,
                    fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : ROOM_COLOR_ACTIVE,
                    stroke: ROOM_BORDER_COLOR,
                    strokeWidth: 2 / this.scale,
                    closed: true,
                    listening: true, // Make rooms clickable
                    id: room.id, // Use the room's ID
                    name: `room-shape-${room.id}`, // A unique Konva name
                    // Custom properties for interaction
                    _isRoom: true,
                    _roomId: room.id
                });

                this.roomGroup.add(roomShape);

                // Add label in the center
                // const label = new Konva.Text({
                //     x: room.center.x,
                //     y: room.center.y,
                //     text: room.name,
                //     fontSize: 14,
                //     fontFamily: 'Arial',
                //     fill: '#333',
                //     align: 'center',
                //     verticalAlign: 'middle',
                //     listening: false, // Label itself shouldn't be draggable
                //     id: `room-label-${room.id}`,
                //     // Center the text relative to its calculated x,y
                //     offsetX: room.name.length * (14 / 4), // Rough centering based on font size
                //     offsetY: 7
                // });
                // this.roomGroup.add(label);

                // Add event listeners for interaction
                roomShape.on('click', (e) => this.handleRoomClick(e, room));
                roomShape.on('mousedown', (e) => this.handleRoomDragStart(e, room));
                roomShape.on('mousemove', (e) => {
                    if (roomShape.isDragging()) {
                        this.handleRoomDrag(e, room);
                    }
                });
                roomShape.on('mouseup', (e) => this.handleRoomDragEnd(e, room));
                roomShape.on('dragend', (e) => this.handleRoomDragEnd(e, room)); // Konva's dragend
            }
        });
        this.roomGroup.getLayer().batchDraw(); // Update the layer
    }

    /**
     * Handles clicking on a room to select/focus it.
     * @param {Konva.KonvaEventObject<MouseEvent>} e
     * @param {object} roomData
     */
    handleRoomClick(e, roomData) {
        e.cancelBubble = true; // Prevent stage drag when clicking a room
        this.selectRoom(roomData.id);
        this.eventBus.emit('room-selected', roomData.id);
        console.log(`Room clicked: ${roomData.name} (ID: ${roomData.id})`);
    }

    /**
     * Selects and highlights a room.
     * @param {string} roomId
     */
    selectRoom(roomId) {
        if (this.selectedRoomId === roomId) {
            // Deselect if already selected
            this.clearSelection();
            this.eventBus.emit('room-deselected', roomId);
            return;
        }
        
        this.clearSelection(); // Clear previous selection

        const roomShape = this.roomGroup.findOne(`#${roomId}`);
        if (roomShape) {
            roomShape.stroke(ROOM_HIGHLIGHT_COLOR);
            roomShape.strokeWidth(4 / this.scale); // Thicker border for highlight
            roomShape.moveToTop(); // Bring selected room to front
            this.selectedRoomId = roomId;
            this.roomGroup.getLayer().batchDraw();
        }
    }

    /**
     * Clears any active room selection.
     */
    clearSelection() {
        if (this.selectedRoomId) {
            const oldRoomShape = this.roomGroup.findOne(`#${this.selectedRoomId}`);
            if (oldRoomShape) {
                const roomData = this.roomsData.find(r => r.id === this.selectedRoomId);
                oldRoomShape.stroke(ROOM_BORDER_COLOR);
                oldRoomShape.strokeWidth(2 / this.scale);
                // Move it back if it was moved to top, or handle layer order carefully
                oldRoomShape.moveToBottom(); // Example: move back to preserve drawing order
                if (roomData && roomData.status === 'cancelled') {
                    oldRoomShape.fill(ROOM_COLOR_CANCELLED);
                } else {
                    oldRoomShape.fill(ROOM_COLOR_ACTIVE);
                }
            }
            this.selectedRoomId = null;
            this.roomGroup.getLayer().batchDraw();
        }
    }

    /**
     * Handles the start of a drag operation on a room.
     * @param {Konva.KonvaEventObject<MouseEvent>} e
     * @param {object} roomData
     */
    handleRoomDragStart(e, roomData) {
        e.cancelBubble = true; // Prevent stage drag
        this.selectRoom(roomData.id); // Focus the room when dragging starts
        const roomShape = e.target;
        roomShape.setAttrs({
            draggable: true, // Make it draggable
            originalPos: { x: roomShape.x(), y: roomShape.y() } // Store initial position
        });
        this.eventBus.emit('room-drag-start', roomData.id);
    }

    /**
     * Handles the drag movement of a room.
     * @param {Konva.KonvaEventObject<MouseEvent>} e
     * @param {object} roomData
     */
    handleRoomDrag(e, roomData) {
        // Konva handles the shape's visual position. We don't need to manually update during drag.
        // The important part is to get the final delta on dragend.
    }

    /**
     * Handles the end of a drag operation on a room.
     * @param {Konva.KonvaEventObject<MouseEvent>} e
     * @param {object} roomData
     */
    handleRoomDragEnd(e, roomData) {
        const roomShape = e.target;
        const originalPos = roomShape.getAttr('originalPos');
        const newPos = { x: roomShape.x(), y: roomShape.y() };

        // Calculate delta in raw Konva coordinates (Y-down)
        const deltaKonva = {
            x: newPos.x - originalPos.x,
            y: newPos.y - originalPos.y
        };
        
        // Since floorPlanGroup has scaleY: -1, we need to invert the Y delta
        const deltaWorld = {
            x: deltaKonva.x,
            y: -deltaKonva.y // Invert Y to match FloorPlan OOP model's Y-up
        };

        // Reset roomShape's position to (0,0) as its child elements will be moved by the OOP model
        roomShape.x(0);
        roomShape.y(0);
        roomShape.draggable(false); // Disable dragging until next mousedown

        // Emit the drag end event with the room ID and the delta
        this.eventBus.emit('room-dragged', roomData.id, deltaWorld);

        this.roomGroup.getLayer().batchDraw();
    }
}

export { RoomRenderer };