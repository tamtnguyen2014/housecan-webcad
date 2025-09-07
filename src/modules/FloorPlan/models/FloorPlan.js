// src/models/floorplan/FloorPlan.js
import { Room } from './Room';
import * as THREE from 'three'; // For Vector3

class FloorPlan {
    constructor() {
        this.rooms = []; // Array of Room objects
        this.version = null; // From top-level JSON
    }

    static fromJson(jsonData) {
        const plan = new FloorPlan();
        plan.version = jsonData.version;
        plan.rooms = jsonData.rooms ? jsonData.rooms.map(roomData => new Room(roomData)) : [];
        return plan;
    }

    getRoomById(roomId) {
        return this.rooms.find(r => r.id === roomId);
    }

    /**
     * Merges two adjacent rooms into a new one.
     * This is a complex geometric operation simplified for the example.
     * @param {string} roomAId
     * @param {string} roomBId
     * @returns {Room | null} The newly created merged room, or null if merge fails.
     */
    mergeRooms(roomAId, roomBId, newRoomName = "Merged Room") {
        const roomA = this.getRoomById(roomAId);
        const roomB = this.getRoomById(roomBId);

        if (!roomA || !roomB || roomA.status === 'cancelled' || roomB.status === 'cancelled') {
            console.error("Cannot merge: One or both rooms not found or already cancelled.");
            return null;
        }

        // Geometric check for adjacency would go here.
        // For now, we assume they are adjacent.

        // 1. Mark old rooms as cancelled
        roomA.status = 'cancelled';
        roomB.status = 'cancelled';

        // 2. Combine elements from both rooms
        const combinedElementsData = {
            walls: [...roomA.walls, ...roomB.walls].map(e => ({ ...e, transform: e.transform.toArray() })),
            doors: [...roomA.doors, ...roomB.doors].map(e => ({ ...e, transform: e.transform.toArray() })),
            windows: [...roomA.windows, ...roomB.windows].map(e => ({ ...e, transform: e.transform.toArray() })),
            openings: [...roomA.openings, ...roomB.openings].map(e => ({ ...e, transform: e.transform.toArray() })),
            objects: [...roomA.furniture, ...roomB.furniture].map(e => ({ ...e, transform: e.transform.toArray() })),
            floors: [ // This part is highly problematic for actual geometry.
                      // A real solution needs a robust polygon union algorithm.
                      // For display purposes, we'll just concatenate points, which is visually incorrect for a merged polygon.
                      { polygonCorners: [
                          ...roomA.displayPolygon.map(p => [p.x, p.y, 0]),
                          ...roomB.displayPolygon.map(p => [p.x, p.y, 0])
                      ] }
                  ],
            sections: [{ label: newRoomName }], // Set the new room name
            story: roomA.story // Assume same story
        };
        
        // This is a simplified data object for the new Room constructor.
        // The transform array conversion is needed because the Room constructor expects raw data similar to JSON.
        const newRoom = new Room(combinedElementsData);
        newRoom.status = 'active'; // The merged room is active
        this.rooms.push(newRoom);

        console.log(`Merged room "${roomA.name}" and "${roomB.name}" into "${newRoom.name}" (ID: ${newRoom.id})`);
        console.log(`Old rooms "${roomA.name}" (ID: ${roomA.id}) and "${roomB.name}" (ID: ${roomB.id}) marked as cancelled.`);
        
        return newRoom;
    }

    /**
     * Moves a room and all its contained elements.
     * @param {string} roomId
     * @param {{x: number, y: number, z?: number}} delta
     */
    moveRoom(roomId, delta) {
        const room = this.getRoomById(roomId);
        if (!room) {
            console.error(`Room with ID ${roomId} not found.`);
            return;
        }
        
        const deltaVector = new THREE.Vector3(delta.x, delta.y, delta.z || 0);
        room.move(deltaVector);
        console.log(`Room "${room.name}" (ID: ${roomId}) moved by (${delta.x}, ${delta.y})`);
    }

    /**
     * Gets a flattened list of all active elements from all active rooms.
     * This is the format your FloorPlanViewer expects.
     * @returns {object} { walls: [], doors: [], windows: [], openings: [], objects: [] }
     */
    getFlattenedActiveElementsForViewer() {
        const flattenedData = {
            walls: [],
            doors: [],
            windows: [],
            openings: [],
            objects: [], // FloorPlanViewer uses 'objects' for furniture
            rooms: []    // To pass room polygons to the new RoomRenderer
        };

        this.rooms.forEach(room => {
            if (room.status === 'active' || room.status === 'cancelled') { // Include cancelled for drawing them red
                room.walls.forEach(w => flattenedData.walls.push({ ...w, transform: w.transform.toArray(), id: w.id }));
                room.doors.forEach(d => flattenedData.doors.push({ ...d, transform: d.transform.toArray(), id: d.id }));
                room.windows.forEach(w => flattenedData.windows.push({ ...w, transform: w.transform.toArray(), id: w.id }));
                room.openings.forEach(o => flattenedData.openings.push({ ...o, transform: o.transform.toArray(), id: o.id }));
                room.furniture.forEach(f => flattenedData.objects.push({ ...f, transform: f.transform.toArray(), id: f.id }));
                
                // Add room itself for drawing its polygon and label
                flattenedData.rooms.push({
                    id: room.id,
                    name: room.name,
                    status: room.status,
                    polygon: room.displayPolygon.map(p => ({ x: p.x, y: p.y })), // Convert Vector2 to {x,y} for Konva
                    center: room.getCenter() // Convert Vector2 to {x,y}
                });
            }
        });
        
        // Ensure unique IDs for the Konva elements if there's overlap in identifiers after merging
        // Or, better, ensure your Room creation logic creates truly unique element IDs.
        // For simplicity, we assume `id: w.id` which comes from `data.identifier` is unique enough *within its original room*.
        // When merging, if identifiers are not globally unique, this would cause issues.
        // For this example, we'll keep `w.id` as is, which means they might conflict if two rooms had elements with same 'identifier'.
        // A more robust solution for merge would assign new unique IDs to all elements in the merged room.
        return flattenedData;
    }
}

export { FloorPlan };