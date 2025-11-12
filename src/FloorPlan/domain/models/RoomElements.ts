// src/modules/FloorPlan/models/RoomElements.ts
import { ArchitecturalElement, ElementData } from './ArchitecturalElement';
import * as THREE from 'three';

export interface WallData extends ElementData {
  material?: string;
  [key: string]: unknown;
  isVisible: boolean;
  isDeleted: boolean;
}

export interface DoorData extends ElementData {
  doorCategory?: {
    door?: {
      isOpen?: boolean;
    };
  };
  [key: string]: unknown;
}

export interface FurnitureData extends ElementData {
  attributes?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface FloorData extends ElementData {
  polygonCorners?: [number, number, number][];
  [key: string]: unknown;
}

export class Wall extends ArchitecturalElement {
  length: number;
  thickness: number;
  height: number;
  material: string;
  public isVisible: boolean = true;
  public isDeleted: boolean = false;

  constructor(data: WallData) {
    super(data);
    this.length = this._rawDimensions.d1;
    this.thickness = this._rawDimensions.d2;
    this.height = this._rawDimensions.d3;
    this.material = data.material || 'drywall';
    this.isVisible = data.isVisible !== undefined ? data.isVisible : true;
    this.isDeleted = data.isDeleted !== undefined ? data.isDeleted : false;
  }
}

export class Door extends ArchitecturalElement {
  width: number;
  height: number;
  thickness: number;
  isOpen: boolean;

  constructor(data: DoorData) {
    super(data);
    this.width = this._rawDimensions.d1;
    this.height = this._rawDimensions.d3;
    this.thickness = this._rawDimensions.d2;
    this.isOpen = data.doorCategory?.door?.isOpen || false;
  }
}

export class Window extends ArchitecturalElement {
  width: number;
  height: number;
  thickness: number;

  constructor(data: ElementData) {
    super(data);
    this.width = this._rawDimensions.d1;
    this.height = this._rawDimensions.d3;
    this.thickness = this._rawDimensions.d2;
  }
}

export class Opening extends ArchitecturalElement {
  width: number;
  height: number;
  thickness: number;
  x?: number;
  y?: number;
  doorType?: 'single' | 'double';
  constructor(data: ElementData) {
    super(data);
    this.width = this._rawDimensions.d1;
    this.height = this._rawDimensions.d3;
    this.thickness = this._rawDimensions.d2;
    this.x = data.x;
    this.y = data.y;
    this.doorType = (data as any).doorType;
  }
}

export class Furniture extends ArchitecturalElement {
  width: number;
  depth: number;
  height: number;
  attributes: Record<string, unknown>;

  constructor(data: FurnitureData) {
    super(data);
    this.width = this._rawDimensions.d1;
    this.depth = this._rawDimensions.d2;
    this.height = this._rawDimensions.d3;
    this.attributes = data.attributes || {};
  }
}

export class Floor extends ArchitecturalElement {
  polygonCorners: [number, number, number][];

  constructor(data: FloorData) {
    super(data);
    this.polygonCorners = data.polygonCorners || [];
    if (data.transform) {
      if (
        Array.isArray(data.transform) ||
        data.transform instanceof Float32Array
      ) {
        this.transform = new THREE.Matrix4().fromArray(data.transform);
      } else {
        this.transform = data.transform;
      }
    } else {
      this.transform = new THREE.Matrix4(); // Identity matrix
    }
  }

  get2DPolygon(): THREE.Vector2[] {
    return this.polygonCorners.map((p) => new THREE.Vector2(p[0], p[1]));
  }
}
