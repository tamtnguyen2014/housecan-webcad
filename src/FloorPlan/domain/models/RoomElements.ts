// src/modules/FloorPlan/models/RoomElements.ts
import { ArchitecturalElement, ElementData } from './ArchitecturalElement';
import * as THREE from 'three';
import { MathUtils } from '../../utils/MathUtils';

export interface WallData extends ElementData {
  material?: string;
  centerPoint?: THREE.Vector2 | [number, number]; // Tâm của wall
  startPoint?: THREE.Vector2 | [number, number];   // Điểm đầu của wall
  endPoint?: THREE.Vector2 | [number, number];     // Điểm cuối của wall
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
  centerPoint?: THREE.Vector2;  // Tâm của wall
  startPoint?: THREE.Vector2;   // Điểm đầu của wall
  endPoint?: THREE.Vector2;     // Điểm cuối của wall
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
    
    // Khởi tạo centerPoint, startPoint, endPoint từ data
    if (data.centerPoint) {
      this.centerPoint = Array.isArray(data.centerPoint)
        ? new THREE.Vector2(data.centerPoint[0], data.centerPoint[1])
        : data.centerPoint;
    }
    
    if (data.startPoint) {
      this.startPoint = Array.isArray(data.startPoint)
        ? new THREE.Vector2(data.startPoint[0], data.startPoint[1])
        : data.startPoint;
    }
    
    if (data.endPoint) {
      this.endPoint = Array.isArray(data.endPoint)
        ? new THREE.Vector2(data.endPoint[0], data.endPoint[1])
        : data.endPoint;
    }
    
    // =====  Tính toán các điểm từ transform matrix nếu chưa có =====
    // Nếu các điểm chưa có trong data, tính toán từ transform matrix
    if (!this.centerPoint || !this.startPoint || !this.endPoint) {
      if (this.transform) {
        console.log('Calculate wall from transform: ', this.transform);
        // Chuyển transform về dạng array nếu là Matrix4
        const transformArray = Array.isArray(this.transform)
          ? this.transform
          : this.transform.toArray
            ? this.transform.toArray()
            : [];
        
        if (transformArray.length >= 16) {
          // Lấy tâm wall từ transform matrix (index 12 = x, index 14 = z)
          const centerX = transformArray[12];
          const centerZ = -transformArray[14]; // Đảo chiều Y
          
          // Trích xuất rotation từ matrix
          const rotation =
            (Math.atan2(transformArray[8], transformArray[10]) * 180) / Math.PI;
          
          // Tính toán startPoint và endPoint từ tâm và length/2
          const halfLength = this.length / 2;
          const radians = (rotation * Math.PI) / 180;
          
          // StartPoint = center - (length/2) theo hướng rotation
          const startPointX = centerX - halfLength * Math.cos(radians);
          const startPointY = centerZ - halfLength * Math.sin(radians);
          
          // EndPoint = center + (length/2) theo hướng rotation
          const endPointX = centerX + halfLength * Math.cos(radians);
          const endPointY = centerZ + halfLength * Math.sin(radians);
          
          // Gán các điểm nếu chưa có
          if (!this.centerPoint) {
            this.centerPoint = new THREE.Vector2(centerX, centerZ);
          }
          
          if (!this.startPoint) {
            this.startPoint = new THREE.Vector2(startPointX, startPointY);
          }
          
          if (!this.endPoint) {
            this.endPoint = new THREE.Vector2(endPointX, endPointY);
          }
          
          console.log('[Wall] Đã tính toán các điểm từ transform matrix:', {
            id: this.id,
            roomId: this.parentIdentifier || 'unknown', // ID của phòng mà wall thuộc về
            centerPoint: { x: this.centerPoint.x, y: this.centerPoint.y },
            startPoint: { x: this.startPoint.x, y: this.startPoint.y },
            endPoint: { x: this.endPoint.x, y: this.endPoint.y },
            length: this.length,
            rotation: rotation
          });
        }
      }
    }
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
