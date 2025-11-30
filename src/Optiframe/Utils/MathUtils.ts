// src/Optiframe/Utils/MathUtils.ts
import * as THREE from 'three';

export interface IPoint {}

export interface Point2D extends IPoint {
  x: number;
  y: number;
}

export interface Point3D extends IPoint {
  x: number;
  y: number;
  z: number;
}

export interface TransformData {
  posX: number;
  posY: number;
  posZ: number;
  rotation: number;
}

/**
 * Math utility class với các static methods cho geometry calculations
 */
export class MathUtils {
  /**
   * Calculate center point từ polygon
   * @param polygon - Array of Point2D
   * @returns Center point
   */
  static calculateCenter(polygon: Point2D[]): Point2D {
    if (polygon.length === 0) {
      return { x: 0, y: 0 };
    }

    let minX = Infinity, minY = Infinity;
    let maxX = -Infinity, maxY = -Infinity;

    polygon.forEach(p => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });

    return {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2
    };
  }

  /**
   * Calculate area từ polygon (Shoelace formula)
   * @param polygon - Array of Point2D
   * @returns Area in square units
   */
  static calculateArea(polygon: Point2D[]): number {
    if (polygon.length < 3) return 0;

    let area = 0;
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      area += polygon[i].x * polygon[j].y;
      area -= polygon[j].x * polygon[i].y;
    }

    return Math.abs(area) / 2;
  }

  /**
   * Calculate area từ polygon và convert sang square meters
   * Polygon points đã là meters (từ getCanvasPosition với floorPlanGroup có scale 100)
   * Nên không cần chia cho 1_000_000
   * @param polygon - Array of Point2D (đã là meters)
   * @returns Area in square meters
   */
  static calculateAreaInSquareMeters(polygon: Point2D[]): number {
    const area = this.calculateArea(polygon);
    // Polygon points đã là meters, không cần chia cho 1_000_000
    return area;
  }

  /**
   * Create identity transform matrix tại origin
   * @returns THREE.Matrix4 identity matrix
   */
  static createIdentityTransform(): THREE.Matrix4 {
    const transform = new THREE.Matrix4();
    transform.setPosition(0, 0, 0);
    return transform;
  }

  /**
   * Extract transform từ JSON data
   * @param jsonData - JSON data với transform
   * @returns THREE.Matrix4 transform matrix
   */
  static extractTransform(jsonData: any): THREE.Matrix4 {
    const transform = new THREE.Matrix4();
    
    if (jsonData.transform) {
      if (Array.isArray(jsonData.transform)) {
        transform.fromArray(jsonData.transform);
      } else if (jsonData.transform.toArray) {
        transform.fromArray(jsonData.transform.toArray());
      }
    }
    
    return transform;
  }

  /**
   * Trích xuất dữ liệu biến đổi từ ma trận transform
   * @param transform - Ma trận biến đổi (number[] | Float32Array | THREE.Matrix4)
   * @returns Đối tượng chứa vị trí và góc xoay
   */
  static extractTransformData(
    transform: number[] | Float32Array | THREE.Matrix4
  ): TransformData {
    let transformArray: number[] | Float32Array;
    
    // Convert THREE.Matrix4 to array if needed
    if (transform instanceof THREE.Matrix4) {
      transformArray = transform.toArray();
    } else {
      transformArray = transform;
    }
    
    // Validate array length
    if (!transformArray || transformArray.length < 16) {
      throw new Error('Invalid transform matrix: must have at least 16 elements');
    }
    
    return {
      posX: transformArray[12], // Vị trí X
      posY: transformArray[13], // Vị trí Y
      posZ: -transformArray[14], // Vị trí Z (đảo chiều Y)
      rotation: (Math.atan2(transformArray[8], transformArray[10]) * 180) / Math.PI, // Góc xoay (degrees)
    };
  }

  /**
   * Apply transform lên polygon points
   * @param polygon - Array of Point2D
   * @param transform - THREE.Matrix4 transform matrix
   * @returns Transformed polygon points
   */
  static applyTransform(
    polygon: Point2D[],
    transform: THREE.Matrix4
  ): Point2D[] {
    const transformArray = transform.toArray();
    
    return polygon.map(point => {
      // Apply rotation và translation
      const x = point.x * transformArray[0] + point.y * transformArray[4] + transformArray[12];
      const y = point.x * transformArray[1] + point.y * transformArray[5] + transformArray[13];
      
      return { x, y };
    });
  }

  /**
   * Calculate distance giữa hai points
   * @param p1 - Point 1
   * @param p2 - Point 2
   * @returns Distance
   */
  static calculateDistance(p1: Point2D, p2: Point2D): number {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Calculate angle giữa hai points (in radians)
   * @param p1 - Point 1
   * @param p2 - Point 2
   * @returns Angle in radians
   */
  static calculateAngle(p1: Point2D, p2: Point2D): number {
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  /**
   * Rotate point around center
   * @param point - Point to rotate
   * @param center - Center point
   * @param angle - Angle in radians
   * @returns Rotated point
   */
  static rotatePoint(
    point: Point2D,
    center: Point2D,
    angle: number
  ): Point2D {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    
    const dx = point.x - center.x;
    const dy = point.y - center.y;
    
    return {
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos
    };
  }

  /**
   * Check if point is inside polygon
   * @param point - Point to check
   * @param polygon - Polygon points
   * @returns true if point is inside polygon
   */
  static isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
    if (polygon.length < 3) return false;

    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x;
      const yi = polygon[i].y;
      const xj = polygon[j].x;
      const yj = polygon[j].y;

      const intersect =
        yi > point.y !== yj > point.y &&
        point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;

      if (intersect) inside = !inside;
    }

    return inside;
  }

  /**
   * Convert radians to degrees
   */
  static radiansToDegrees(radians: number): number {
    return radians * (180 / Math.PI);
  }

  /**
   * Convert degrees to radians
   */
  static degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
}