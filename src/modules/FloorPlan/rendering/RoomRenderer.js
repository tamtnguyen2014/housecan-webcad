// ==========OLD JS CODE==========
// // src/modules/FloorPlan/rendering/RoomRenderer.js
// import Konva from 'konva';
// import { EventBus } from '../core/EventBus'; // Assuming EventBus path

// const ROOM_COLOR_ACTIVE = '#e0f7fa';
// const ROOM_COLOR_CANCELLED = '#ffcdd2';
// const ROOM_BORDER_COLOR = '#00bcd4';
// const ROOM_HIGHLIGHT_COLOR = '#ffeb3b';
// const ROOM_NAME = 'room-shape';

// /**
//  * Renders prepared room data onto a Konva.js stage.
//  * Handles drawing, single and multi-selection (with Ctrl+Click), 
//  * and drag-and-drop repositioning for all selected rooms.
//  */
// class RoomRenderer {
//     constructor(initialRoomsData, roomGroup, eventBus, scale) {
//         this.roomsData = initialRoomsData;
//         this.roomGroup = roomGroup;
//         this.eventBus = eventBus || EventBus.getInstance();
//         this.scale = scale;
//         this.selectedRoomIds = new Set();
//     }

//     updateRoomsData(newRoomsData) {
//         this.roomsData = newRoomsData;
//     }

//     drawRooms() {
//         this.roomGroup.destroyChildren();
//         this.roomsData.forEach(room => {
//             if (room.polygon && room.polygon.length > 0) {
//                 this.drawSingleRoom(room);
//             }
//         });
//         this.selectedRoomIds.forEach(roomId => this._applyHighlight(roomId));
//         this.roomGroup.getLayer()?.batchDraw();
//     }

//     drawSingleRoom(room) {
//         const roomContainerGroup = new Konva.Group({
//             id: room.id,
//             draggable: true,
//         });

//         const roomShape = new Konva.Line({
//             points: room.polygon.flatMap(p => [p.x, p.y]),
//             fill: room.status === 'cancelled' ? ROOM_COLOR_CANCELLED : ROOM_COLOR_ACTIVE,
//             stroke: ROOM_BORDER_COLOR,
//             strokeWidth: 2 / this.scale,
//             closed: true,
//             listening: true,
//             name: ROOM_NAME,
//         });
//         roomContainerGroup.add(roomShape);

//         const label = new Konva.Text({
//             x: room.center.x,
//             y: room.center.y,
//             text: room.name,
//             fontSize: 14 / this.scale,
//             fontFamily: 'Arial',
//             fill: '#333',
//             align: 'center',
//             verticalAlign: 'middle',
//             listening: false,
//             scaleY: -1,
//             offsetX: room.name.length * (14 / 4) / this.scale,
//             offsetY: 7 / this.scale,
//         });
//         roomContainerGroup.add(label);

//         roomContainerGroup.on('click', (e) => this.handleRoomClick(e, room));
//         roomContainerGroup.on('dragstart', (e) => this.handleRoomDragStart(e, room));
//         // *** ADDED: Listen for the dragmove event ***
//         roomContainerGroup.on('dragmove', (e) => this.handleRoomDragMove(e));
//         roomContainerGroup.on('dragend', (e) => this.handleRoomDragEnd(e));

//         this.roomGroup.add(roomContainerGroup);
//     }

//     /**
//      * Handles the real-time movement of a drag operation.
//      * This provides the visual feedback of all selected rooms moving together.
//      * @param {Konva.KonvaEventObject<DragEvent>} e
//      */
//     handleRoomDragMove(e) {
//         const draggedGroup = e.target;
//         const draggedGroupPos = draggedGroup.position();
//         const draggedGroupId = draggedGroup.id();

//         // Iterate through all selected rooms...
//         this.selectedRoomIds.forEach(roomId => {
//             // ...except for the one actually being dragged by the mouse...
//             if (roomId !== draggedGroupId) {
//                 const otherGroup = this.roomGroup.findOne(`#${roomId}`);
//                 if (otherGroup) {
//                     // ...and manually move their groups to follow the dragged one.
//                     otherGroup.position(draggedGroupPos);
//                 }
//             }
//         });
//     }

//     /**
//      * Handles the end of a drag operation, moving all selected rooms' data.
//      * @param {Konva.KonvaEventObject<DragEvent>} e
//      */
//     handleRoomDragEnd(e) {
//         // The delta is the final position of the dragged group.
//         const deltaKonva = e.target.position();
//         if (deltaKonva.x === 0 && deltaKonva.y === 0) return; // No drag occurred

//         // Apply this same delta to the DATA of all selected rooms.
//         this.selectedRoomIds.forEach(roomId => {
//             this.updateRoomPosition(roomId, deltaKonva);
//         });

//         // Redraw everything from the updated data. This also resets all group
//         // positions to {x:0, y:0} because the new positions are now "baked in"
//         // to the polygon and label coordinates.
//         this.drawRooms();

//         // Prepare a delta payload for the main data model.
//         const deltaForModel = { x: deltaKonva.x, y: -deltaKonva.y };
//         const roomsDraggedPayload = Array.from(this.selectedRoomIds).map(roomId => ({
//             roomId,
//             delta: deltaForModel,
//         }));
        
//         // Notify the main model of the change.
//         this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
//     }
    
//     // --- The rest of the file remains unchanged ---

//     handleRoomClick(e, roomData) {
//         e.cancelBubble = true;
//         const { id } = roomData;
//         const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

//         if (!isCtrlPressed) {
//             if (this.selectedRoomIds.size !== 1 || !this.selectedRoomIds.has(id)) {
//                 this.clearSelection();
//             }
//         }
        
//         if (this.selectedRoomIds.has(id)) {
//             this.selectedRoomIds.delete(id);
//             this._removeHighlight(id);
//         } else {
//             this.selectedRoomIds.add(id);
//             this._applyHighlight(id);
//         }
//         this._updateTransformer();
//         this.eventBus.emit('room-selection-changed', Array.from(this.selectedRoomIds));
//         this.roomGroup.getLayer()?.batchDraw();
//     }
    
//     updateRoomPosition(roomId, delta) {
//         const room = this.roomsData.find(r => r.id === roomId);
//         if (!room) return;
//         room.center.x += delta.x;
//         room.center.y += delta.y;
//         room.polygon = room.polygon.map(p => ({ x: p.x + delta.x, y: p.y + delta.y }));
//     }

//     clearSelection() {
//         // Only proceed if there are rooms currently selected.
//         if (this.selectedRoomIds.size > 0) {
//             this.selectedRoomIds.forEach(roomId => this._removeHighlight(roomId));
//             this.selectedRoomIds.clear();

//             // Notify the application that the selection is now empty.
//             this.eventBus.emit('room-selection-changed', []);

//             this.roomGroup.getLayer()?.batchDraw();
//         }
//     }

//     handleRoomDragStart(e, roomData) {
//         e.cancelBubble = true;
//         if (!this.selectedRoomIds.has(roomData.id)) {
//             this.clearSelection();
//             this.selectedRoomIds.add(roomData.id);
//             this._applyHighlight(roomData.id);
//             this.eventBus.emit('room-selection-changed', Array.from(this.selectedRoomIds));
//         }
//     }
    
//     _applyHighlight(roomId) {
//         const roomGroup = this.roomGroup.findOne(`#${roomId}`);
//         if (!roomGroup) return;
//         const roomShape = roomGroup.findOne(`.${ROOM_NAME}`);
//         if (roomShape) {
//             roomShape.stroke(ROOM_HIGHLIGHT_COLOR);
//             roomShape.strokeWidth(4 / this.scale);
//             roomGroup.moveToTop();
//         }
//     }

//     _removeHighlight(roomId) {
//         const roomGroup = this.roomGroup.findOne(`#${roomId}`);
//         if (!roomGroup) return;
//         const roomShape = roomGroup.findOne(`.${ROOM_NAME}`);
//         const roomData = this.roomsData.find(r => r.id === roomId);
//         if (roomShape && roomData) {
//             roomShape.stroke(ROOM_BORDER_COLOR);
//             roomShape.strokeWidth(2 / this.scale);
//         }
//     }
//     _updateTransformer() {
//         this._destroyTransformer();
//         // Only show transformer when exactly ONE room is selected.
//         if (this.selectedRoomIds.size === 1) {
//             const roomId = this.selectedRoomIds.values().next().value;
//             const roomGroup = this.roomGroup.findOne(`#${roomId}`);
//             if (roomGroup) {
//                 this.transformer = new Konva.Transformer({
//                     nodes: [roomGroup],
//                     keepRatio: false, // Allow non-uniform scaling
//                     borderDash: [3, 3],
//                     rotateEnabled: false,
//                 });
                
//                 // Listen for the end of a transform event
//                 roomGroup.on('transformend', (e) => this.handleRoomResizeEnd(e));
                
//                 this.roomGroup.getLayer().add(this.transformer);
//             }
//         }
//     }
    
//     _destroyTransformer() {
//         if (this.transformer) {
//             this.transformer.destroy();
//             this.transformer = null;
//         }
//     }
//      handleRoomResizeEnd(e) {
//         const resizedGroup = e.target;
//         const roomId = resizedGroup.id();
//         const roomData = this.roomsData.find(r => r.id === roomId);
//         if (!roomData) return;

//         const roomShape = resizedGroup.findOne(`.${ROOM_NAME}`);
//         if (!roomShape) return;

//         // The shape's points are still the original local points.
//         const localPoints = roomShape.points(); // This gives [x1, y1, x2, y2, ...]
//         const newPolygon = [];

//         // The group has been transformed. Get its final transformation matrix
//         // and apply it to each of the shape's local points to get their new
//         // world-space coordinates. This is the correct way to "bake" the transform.
//         const transform = resizedGroup.getTransform();
//         for (let i = 0; i < localPoints.length; i += 2) {
//             const transformedPoint = transform.point({
//                 x: localPoints[i],
//                 y: localPoints[i + 1],
//             });
//             newPolygon.push(transformedPoint);
//         }

//         // IMPORTANT: Reset the group's transform attributes before the redraw.
//         // We have now "baked" the transform into the polygon's points.
//         resizedGroup.position({ x: 0, y: 0 });
//         resizedGroup.scale({ x: 1, y: 1 });
//         resizedGroup.rotation(0);

//         // Update the local data with the new, correct world-space polygon
//         roomData.polygon = newPolygon;
        
//         // Recalculate center for the label
//         const newBbox = this._getPolygonBbox(newPolygon);
//         roomData.center = { x: newBbox.x + newBbox.width / 2, y: newBbox.y + newBbox.height / 2 };

//         // Redraw everything from the updated data source.
//         // The room will now appear exactly where it was at the end of the transform.
//         this.drawRooms();
        
//         // Emit an event with the final data for the main model
//         this.eventBus.emit('room-resized', {
//             roomId: roomId,
//             newPolygon: roomData.polygon,
//             newCenter: roomData.center
//         });
//     }

//     // --- Helper and Private Methods ---

//     _getPolygonBbox(polygon) {
//         if (!polygon || polygon.length === 0) return { x: 0, y: 0, width: 0, height: 0 };
//         let minX = polygon[0].x, maxX = polygon[0].x;
//         let minY = polygon[0].y, maxY = polygon[0].y;
//         for (let i = 1; i < polygon.length; i++) {
//             minX = Math.min(minX, polygon[i].x);
//             maxX = Math.max(maxX, polygon[i].x);
//             minY = Math.min(minY, polygon[i].y);
//             maxY = Math.max(maxY, polygon[i].y);
//         }
//         return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
//     }
// }

// export { RoomRenderer };