// src/models/floorplan/RoomElements.js
import { ArchitecturalElement } from './ArchitecturalElement';
import * as THREE from 'three';

class Wall extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.length = this._rawDimensions.d1;
        this.thickness = this._rawDimensions.d2;
        this.height = this._rawDimensions.d3;
        this.material = data.material || 'drywall'; // Example of an extensible property
    }
}

class Door extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.width = this._rawDimensions.d1;
        this.height = this._rawDimensions.d3;
        this.thickness = this._rawDimensions.d2;
        this.isOpen = data.category.door?.isOpen || false;
    }
}

class Window extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.width = this._rawDimensions.d1;
        this.height = this._rawDimensions.d3;
        this.thickness = this._rawDimensions.d2;
    }
}

class Opening extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.width = this._rawDimensions.d1;
        this.height = this._rawDimensions.d3;
        this.thickness = this._rawDimensions.d2;
    }
}

class Furniture extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.width = this._rawDimensions.d1;
        this.depth = this._rawDimensions.d2;
        this.height = this._rawDimensions.d3;
        this.attributes = data.attributes || {};
    }
}

class Floor extends ArchitecturalElement {
    constructor(data) {
        super(data);
        this.polygonCorners = data.polygonCorners || []; // Raw array of [x,y,z]
    }
    
    /**
     * Get the 2D polygon points for drawing.
     * @returns {THREE.Vector2[]} An array of 2D vectors (x, y).
     */
    get2DPolygon() {
        return this.polygonCorners.map(p => new THREE.Vector2(p[0], p[1]));
    }
}

export { Wall, Door, Window, Opening, Furniture, Floor };