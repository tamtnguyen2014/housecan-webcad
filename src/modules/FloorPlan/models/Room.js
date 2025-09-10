// src/models/floorplan/Room.js
import { Wall, Door, Window, Opening, Furniture, Floor } from './RoomElements';
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three'; // For Vector3 calculations

class Room {
    constructor(data) {
        this.id = uuidv4();
        this.name = data.sections?.[0]?.label || 'Unnamed Room';
        this.story = data.story;
        this.status = 'active'; // 'active', 'cancelled', 'merged'

        this.walls = data.walls ? data.walls.map(w => new Wall(w)) : [];
        this.doors = data.doors ? data.doors.map(d => new Door(d)) : [];
        this.windows = data.windows ? data.windows.map(w => new Window(w)) : [];
        this.openings = data.openings ? data.openings.map(o => new Opening(o)) : [];
        this.furniture = data.objects ? data.objects.map(o => new Furniture(o)) : [];
        
        // A room can have multiple floor segments, but often just one defines the main boundary.
        this.floors = data.floors ? data.floors.map(f => new Floor(f)) : [];
        
        // This is a simplified approach; in reality, you might need to combine polygons
        // from multiple floor segments to get the definitive room outline.
        // For drawing, we'll primarily use the first floor's polygon.
        this.displayPolygon = this.floors.length > 0 ? this.floors[0].get2DPolygon() : [];
    }

    /**
     * Get a flattened list of all architectural elements within this room.
     * @returns {ArchitecturalElement[]}
     */
    getAllElements() {
        return [
            ...this.walls,
            ...this.doors,
            ...this.windows,
            ...this.openings,
            ...this.furniture
        ];
    }

    /**
     * Applies a translation delta to the room and all its elements.
     * @param {THREE.Vector3} delta
     */
    move(delta) {
        this.getAllElements().forEach(element => element.move(delta));
        // Also move the display polygon points
        this.displayPolygon.forEach(p => p.add(delta));
    }

    /**
     * Calculates the approximate center of the room's display polygon for label placement.
     * @returns {THREE.Vector2}
     */
    getCenter() {
        
        if (this.displayPolygon.length === 0) return new THREE.Vector2(0, 0);

        let minX = Infinity, minY = Infinity;
        let maxX = -Infinity, maxY = -Infinity;

        this.displayPolygon.forEach(p => {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
        });
        return new THREE.Vector2((minX + maxX) / 2, (minY + maxY) / 2);
    }
}

export { Room };