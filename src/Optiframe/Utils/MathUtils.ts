import Konva from 'konva';
import * as THREE from 'three';

// --- Interfaces ---

export interface IPoint {}

export interface Point2D extends IPoint {
  x: number;
  y: number;
}

// Alias Point to Point2D for backward compatibility with File 1
export type Point = Point2D;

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
 * Merged version combining object-oriented Point2D logic and coordinate-based logic.
 */
export class MathUtils {
  // ==========================================
  // Basic Geometry & Distance
  // ==========================================

  /**
   * Calculate distance giữa hai points (Object oriented)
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
   * Tính khoảng cách giữa hai điểm (Coordinate based - from File 1)
   * Renamed to avoid signature conflict with calculateDistance(p1, p2)
   */
  static calculateDistanceCoords(
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
  }

  /**
   * Tính khoảng cách từ điểm đến đoạn thẳng và trả về điểm gần nhất trên đoạn thẳng
   * @returns Object chứa khoảng cách và điểm gần nhất trên đoạn thẳng
   */
  static pointToLineSegmentDistance(
    pointX: number,
    pointY: number,
    lineStartX: number,
    lineStartY: number,
    lineEndX: number,
    lineEndY: number
  ): { distance: number; point: Point2D } {
    const dx = lineEndX - lineStartX;
    const dy = lineEndY - lineStartY;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      // Đoạn thẳng là một điểm
      const distance = this.calculateDistanceCoords(
        pointX,
        pointY,
        lineStartX,
        lineStartY
      );
      return { distance, point: { x: lineStartX, y: lineStartY } };
    }

    // Tính tham số t để xác định vị trí trên đoạn thẳng
    const t = Math.max(
      0,
      Math.min(
        1,
        ((pointX - lineStartX) * dx + (pointY - lineStartY) * dy) /
          lengthSquared
      )
    );

    // Tính điểm gần nhất trên đoạn thẳng
    const closestX = lineStartX + t * dx;
    const closestY = lineStartY + t * dy;

    // Tính khoảng cách
    const distance = this.calculateDistanceCoords(
      pointX,
      pointY,
      closestX,
      closestY
    );

    return { distance, point: { x: closestX, y: closestY } };
  }

  // ==========================================
  // Polygon Operations
  // ==========================================

  /**
   * Calculate center point từ polygon
   * @param polygon - Array of Point2D
   * @returns Center point
   */
  static calculateCenter(polygon: Point2D[]): Point2D {
    if (polygon.length === 0) {
      return { x: 0, y: 0 };
    }

    let minX = Infinity,
      minY = Infinity;
    let maxX = -Infinity,
      maxY = -Infinity;

    polygon.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });

    return {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
    };
  }

  /**
   * Tính tâm hình học của đa giác (Flat array input - from File 1)
   * @param points - Mảng tọa độ đỉnh đa giác [x1, y1, x2, y2...]
   * @returns Tọa độ tâm
   */
  static calculatePolygonCenterFromFlatArray(points: number[]): Point2D {
    let x = 0,
      y = 0,
      count = 0;
    for (let i = 0; i < points.length; i += 2) {
      x += points[i];
      y += points[i + 1];
      count++;
    }
    return { x: x / count, y: y / count };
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
   * Tính diện tích đa giác bằng công thức Shoelace (Flat array input - from File 1)
   * @param points - Mảng tọa độ [x1, y1, x2, y2, ...]
   * @returns Diện tích đa giác (pixel²)
   */
  static calculatePolygonAreaFromFlatArray(points: number[]): number {
    let area = 0;
    for (let i = 0; i < points.length - 2; i += 2) {
      const x1 = points[i];
      const y1 = points[i + 1];
      const x2 = points[i + 2] || points[0];
      const y2 = points[i + 3] || points[1];
      area += x1 * y2 - x2 * y1;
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
   * Check if point is inside polygon (Point2D version)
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
   * Kiểm tra điểm có nằm trong đa giác không (Flat array version - from File 1)
   * @param x - Tọa độ x điểm kiểm tra
   * @param y - Tọa độ y điểm kiểm tra
   * @param polygon - Mảng tọa độ đỉnh đa giác [x1, y1, x2, y2...]
   */
  static isPointInPolygonFlat(x: number, y: number, polygon: number[]): boolean {
    let inside = false;
    for (let i = 0, j = polygon.length - 2; i < polygon.length; j = i, i += 2) {
      const xi = polygon[i],
        yi = polygon[i + 1];
      const xj = polygon[j],
        yj = polygon[j + 1];

      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
        inside = !inside;
      }
    }
    return inside;
  }

  // ==========================================
  // Intersection & Angles
  // ==========================================

  /**
   * Calculate angle giữa hai points (in radians)
   */
  static calculateAngle(p1: Point2D, p2: Point2D): number {
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  /**
   * Kiểm tra xem 2 đoạn thẳng có cắt nhau hay không
   */
  static lineIntersectsLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number
  ): boolean {
    const denominator = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);

    if (denominator === 0) {
      return false; // Song song hoặc trùng nhau
    }

    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denominator;
    const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denominator;

    return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1;
  }

  // ==========================================
  // Transforms (Matrices & Vectors)
  // ==========================================

  /**
   * Create identity transform matrix tại origin
   */
  static createIdentityTransform(): THREE.Matrix4 {
    const transform = new THREE.Matrix4();
    transform.setPosition(0, 0, 0);
    return transform;
  }

  /**
   * Extract transform từ JSON data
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
   * (Unified version supporting Arrays and Matrix4)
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
      throw new Error(
        'Invalid transform matrix: must have at least 16 elements'
      );
    }

    return {
      posX: transformArray[12], // Vị trí X
      posY: transformArray[13], // Vị trí Y
      posZ: -transformArray[14], // Vị trí Z (đảo chiều Y)
      rotation:
        (Math.atan2(transformArray[8], transformArray[10]) * 180) / Math.PI, // Góc xoay (degrees)
    };
  }

  /**
   * Apply transform lên polygon points
   */
  static applyTransform(
    polygon: Point2D[],
    transform: THREE.Matrix4
  ): Point2D[] {
    const transformArray = transform.toArray();

    return polygon.map((point) => {
      // Apply rotation và translation
      const x =
        point.x * transformArray[0] +
        point.y * transformArray[4] +
        transformArray[12];
      const y =
        -(point.x * transformArray[2] +
        point.y * transformArray[6] +
        transformArray[14]);
      
      return { x, y };
    });
  }

  /**
   * Rotate point around center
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
      y: center.y + dx * sin + dy * cos,
    };
  }

  /**
   * Rotate a Matrix array (From File 1)
   */
  static rotateMatrix(matrixArray: number[], rotation: number): number[] {
    const originalMatrix = new THREE.Matrix4().fromArray(matrixArray);
    const rotationMatrix = new THREE.Matrix4();
    const angleInRadians = THREE.MathUtils.degToRad(rotation);
    rotationMatrix.makeRotationY(angleInRadians);

    const newMatrix = new THREE.Matrix4();
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix);
    return newMatrix.toArray();
  }

  /**
   * Trích xuất góc xoay từ ma trận biến đổi (From File 1)
   */
  static getRotationFromMatrix(matrix:number[]): number;
  static getRotationFromMatrix(matrix: THREE.Matrix4): number;
  static getRotationFromMatrix(matrix: number[] | THREE.Matrix4): number {
    const elements = (matrix instanceof THREE.Matrix4) ? matrix.elements : matrix;
    const m00 = elements[0];
    const m10 = elements[4]; 
    const rad = Math.atan2(m10, m00);
    return rad * (180 / Math.PI);
  }
  

  static multiplyMatrixAndVectors(matrix: number[][], vectors: number[][]) {
    return vectors.map((vector) => {
      const [x, y] = vector;
      const newX = matrix[0][0] * x + matrix[0][1] * y;
      const newY = matrix[1][0] * x + matrix[1][1] * y;

      return [newX, newY];
    });
  }

  /**
   * Tính vị trí mới cho một điểm dựa trên transformArray (From File 1)
   */
  static calculateNewPosition(
    transformArray: number[] | Float32Array,
    point: Point2D
  ): Point2D {
    const x = point.x;
    const y = point.y;

    const transformedX =
      transformArray[0] * x + transformArray[4] * y + transformArray[12];

    const transformedY = -(
      transformArray[2] * x +
      transformArray[6] * y +
      transformArray[14]
    );

    return {
      x: transformedX,
      y: transformedY,
    };
  }

  // ==========================================
  // Konva & UI Helpers
  // ==========================================

  /**
   * Tính thứ tự ưu tiên từ trên xuống dựa trên vị trí Y
   */
  static getTopDownPriority(transform: number[] | Float32Array): number {
    const worldY = transform[13]; // vị trí theo trục Y (dòng thứ 2, cột 4)
    return -worldY; // càng thấp thì càng gần camera nhìn từ trên
  }

  /**
   * Lấy vị trí con trỏ theo local trong group
   */
  static getPointerPositionRelativeToGroup(
    stage: Konva.Stage,
    group: Konva.Group
  ): Point2D | null {
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return null;

    const transform = group.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointerPos);

    return localPos;
  }

  /**
   * Lấy vị trí con trỏ ở stage
   */
  static getPointerPositionRelativeToStage(stage: Konva.Stage): Point2D | null {
    const pointerPosition = stage.getPointerPosition();
    if (!pointerPosition) return null;
    return pointerPosition;
  }

  // ==========================================
  // Unit Conversions
  // ==========================================

  static radiansToDegrees(radians: number): number {
    return radians * (180 / Math.PI);
  }

  static degreesToRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
  }
  static calculateWallPoint(transform: number[]):{center:Point2D; startPoint:Point2D, endPoint: Point2D}{
    const centerX = transform[12];
    const centerZ = -transform[14]; 

    const rotation =
      (Math.atan2(transform[8], transform[10]) * 180) / Math.PI;

    const halfLength = this.length / 2;
    const radians = (rotation * Math.PI) / 180;

    const startPointX = centerX - halfLength * Math.cos(radians);
    const startPointY = centerZ - halfLength * Math.sin(radians);

    const endPointX = centerX + halfLength * Math.cos(radians);
    const endPointY = centerZ + halfLength * Math.sin(radians);
    return {
      center: {x:centerX, y: centerZ},
      startPoint: {x:startPointX, y: startPointY},
      endPoint: {x:endPointX, y: endPointY},
    }
  }
}