import Konva from 'konva';
import * as THREE from 'three';
// @ts-ignore
import * as ClipperLib from 'clipper-lib';
// @ts-ignore
import convexHull from 'convex-hull';

// --- Interfaces ---

export interface IPoint { }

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

export interface VertexInfo {
  index: number;
  point: Point2D;
  angleDegrees: number;
  type: 'convex' | 'concave'; // Convex <= 180, Concave > 180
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
   * Calculate center point từ polygon (Simple Bounding Box Center)
   * KEEPING THIS ORIGINAL LOGIC TO AVOID REGRESSIONS
   * @param polygon - Array of Point2D
   * @returns Center point
   */
  static calculateCenter(polygon: Point2D[]): Point2D {
    if (polygon.length === 0) return { x: 0, y: 0 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    polygon.forEach(p => {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    });
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  }

  /**
   * Calculate "Visual Center" using Pole of Inaccessibility algorithm.
   * Ensures the point is strictly inside the polygon and farthest from edges.
   * Useful for placing labels in irregular shapes (L-shape, etc).
   */
  static calculateVisualCenter(polygon: Point2D[]): Point2D {
    if (polygon.length === 0) return { x: 0, y: 0 };
    if (polygon.length < 3) return this.calculateCenter(polygon);

    // Helper: Squared distance from point to segment
    const getSegDistSq = (px: number, py: number, a: Point2D, b: Point2D) => {
      let x = a.x, y = a.y, dx = b.x - x, dy = b.y - y;
      if (dx !== 0 || dy !== 0) {
        const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) { x = b.x; y = b.y; }
        else if (t > 0) { x += dx * t; y += dy * t; }
      }
      dx = px - x; dy = py - y;
      return dx * dx + dy * dy;
    };

    // Helper: Min distance from point P to polygon boundary
    const pointToPolygonDist = (x: number, y: number, poly: Point2D[]) => {
      let inside = false;
      let minDistSq = Infinity;

      for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
        const a = poly[k], b = poly[j];
        if ((a.y > y) !== (b.y > y) &&
          (x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x)) inside = !inside;
        const d = getSegDistSq(x, y, a, b);
        if (d < minDistSq) minDistSq = d;
      }
      return inside ? Math.sqrt(minDistSq) : -Math.sqrt(minDistSq);
    };

    // POLE OF INACCESSIBILITY ALGORITHM (Visual Center)
    // 1. Get Bounding Box
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    polygon.forEach(p => {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    });
    const width = maxX - minX;
    const height = maxY - minY;

    // Grid Size setup
    const defaultCellSize = Math.min(width, height) / 20 || 1.0;
    let bestCell = { x: 0, y: 0, d: -Infinity };

    // 2. Check BBox Center (Geometric Center) first
    // ideally for rectangles, this is the best point
    const bboxCenter = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    const bboxDist = pointToPolygonDist(bboxCenter.x, bboxCenter.y, polygon);
    if (bboxDist > 0) {
      bestCell = { x: bboxCenter.x, y: bboxCenter.y, d: bboxDist };
    }

    // 3. Centroid Check
    const centroid = { x: 0, y: 0 };
    let signedArea = 0;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[i], b = polygon[j];
      const s = a.x * b.y - b.x * a.y;
      signedArea += s;
      centroid.x += (a.x + b.x) * s;
      centroid.y += (a.y + b.y) * s;
    }
    if (signedArea !== 0) {
      centroid.x /= (3 * signedArea);
      centroid.y /= (3 * signedArea);
      const d = pointToPolygonDist(centroid.x, centroid.y, polygon);
      if (d > bestCell.d) bestCell = { x: centroid.x, y: centroid.y, d };
    }

    // 4. Coarse Grid Search
    for (let x = minX; x <= maxX; x += defaultCellSize) {
      for (let y = minY; y <= maxY; y += defaultCellSize) {
        const d = pointToPolygonDist(x, y, polygon);
        if (d > bestCell.d) {
          bestCell = { x, y, d };
        }
      }
    }

    // 5. Refinement: Search around best candidate with finer grid
    // This fixes "off-center" issues due to coarse grid
    const refinementRadius = defaultCellSize;
    const fineCellSize = defaultCellSize / 10; // 10x precision

    const startX = Math.max(minX, bestCell.x - refinementRadius);
    const endX = Math.min(maxX, bestCell.x + refinementRadius);
    const startY = Math.max(minY, bestCell.y - refinementRadius);
    const endY = Math.min(maxY, bestCell.y + refinementRadius);

    for (let x = startX; x <= endX; x += fineCellSize) {
      for (let y = startY; y <= endY; y += fineCellSize) {
        const d = pointToPolygonDist(x, y, polygon);
        if (d > bestCell.d) {
          bestCell = { x, y, d };
        }
      }
    }

    // Final check: If BBox Center was "good enough" (95% of best max dist), prefer it
    // because it aligns better with human expectation of "center" for regular shapes.
    // If BBox Center was outside or in a thin part, bboxDist would be small/negative, so this check fails.
    if (bboxDist > 0 && bboxDist >= bestCell.d * 0.95) {
      return bboxCenter;
    }

    // Return simplest center if completely failed
    if (bestCell.d === -Infinity) return bboxCenter;

    return { x: bestCell.x, y: bestCell.y };
  }

  /**
   * Calculate exact bounding box center (Old calculateCenter)
   */
  static calculateBoundingBoxCenter(polygon: Point2D[]): Point2D {
    if (polygon.length === 0) return { x: 0, y: 0 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    polygon.forEach(p => {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    });
    return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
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
   * Tính chu vi tường = tổng chiều dài các tường
   * @param walls - Mảng các tường với property length
   * @returns Chu vi tường (tổng chiều dài tường) tính bằng meters
   */
  static calculateWallPerimeter(walls: Array<{ length?: number }>): number {
    if (!walls || walls.length === 0) {
      return 0;
    }

    return walls.reduce((sum, wall) => {
      return sum + (wall.length || 0);
    }, 0);
  }

  /**
   * Tính chu vi sàn = tổng chiều dài các cạnh của polygon
   * @param polygon - Array of Point2D (local coordinates)
   * @param transform - Transform matrix để convert sang world coordinates (optional)
   * @returns Chu vi sàn tính bằng meters
   */
  static calculateFloorPerimeter(
    polygon: Point2D[],
    transform?: THREE.Matrix4 | number[] | null
  ): number {
    if (!polygon || polygon.length < 3) {
      return 0;
    }

    // Apply transform để có world coordinates nếu có
    let worldPolygon: Point2D[];
    if (transform) {
      // Convert transform về THREE.Matrix4 nếu cần
      const matrix = Array.isArray(transform)
        ? new THREE.Matrix4().fromArray(transform)
        : transform;
      worldPolygon = this.applyTransform(polygon, matrix);
    } else {
      worldPolygon = polygon;
    }

    // Tính tổng chiều dài các cạnh của polygon
    let perimeter = 0;
    for (let i = 0; i < worldPolygon.length; i++) {
      const point1 = worldPolygon[i];
      const point2 = worldPolygon[(i + 1) % worldPolygon.length];
      perimeter += this.calculateDistance(point1, point2);
    }

    return perimeter;
  }

  /**
   * Tính chiều dài các cạnh của polygon
   * @param polygon - Array of Point2D (local coordinates)
   * @param transform - Transform matrix để convert sang world coordinates (optional)
   * @returns Mảng các cạnh với format: [{polygon1, polygon2, length}, ...]
   */
  static calculatePolygonEdgeLengths(
    polygon: Point2D[],
    transform?: THREE.Matrix4 | number[] | null
  ): Array<{ polygon1: Point2D; polygon2: Point2D; length: number }> {
    if (!polygon || polygon.length < 2) {
      return [];
    }

    const edgeLengths: Array<{ polygon1: Point2D; polygon2: Point2D; length: number }> = [];

    // Apply transform để có world coordinates nếu có
    let worldPolygon: Point2D[];
    if (transform) {
      // Convert transform về THREE.Matrix4 nếu cần
      const matrix = Array.isArray(transform)
        ? new THREE.Matrix4().fromArray(transform)
        : transform;
      worldPolygon = this.applyTransform(polygon, matrix);
    } else {
      worldPolygon = polygon;
    }

    for (let i = 0; i < worldPolygon.length; i++) {
      const polygon1 = worldPolygon[i];
      const polygon2 = worldPolygon[(i + 1) % worldPolygon.length];
      const length = this.calculateDistance(polygon1, polygon2);

      edgeLengths.push({
        polygon1: { x: polygon1.x, y: polygon1.y },
        polygon2: { x: polygon2.x, y: polygon2.y },
        length: length
      });
    }

    return edgeLengths;
  }

  /**
   * Tính bounding box (hình chữ nhật bao phủ) từ một list points
   * Tìm min/max của tất cả các điểm
   * 
   * @param points - Array of Point2D
   * @returns Bounding box với minX, minY, maxX, maxY, width, height
   */
  static calculateBoundingBoxFromPoints(points: Point2D[]): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  } {
    if (points.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    // Tìm min/max từ các điểm
    let minX = points[0].x;
    let minY = points[0].y;
    let maxX = points[0].x;
    let maxY = points[0].y;

    for (const p of points) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }

    return {
      minX: Number(minX.toFixed(2)),
      minY: Number(minY.toFixed(2)),
      maxX: Number(maxX.toFixed(2)),
      maxY: Number(maxY.toFixed(2)),
      width: Number((maxX - minX).toFixed(2)),
      height: Number((maxY - minY).toFixed(2)),
    };
  }

  /**
   * Tính bounding box (hình chữ nhật bao phủ) từ polygon đã được transform
   * Transform tất cả các điểm của polygon sang world coordinates, sau đó tìm min/max
   * 
   * @param polygon - Array of Point2D (local coordinates)
   * @param transform - Transform matrix (THREE.Matrix4, number[] hoặc null)
   * @returns Bounding box với minX, minY, maxX, maxY, width, height
   */
  static calculateBoundingBoxFromTransformedPolygon(
    polygon: Point2D[],
    transform: THREE.Matrix4 | number[] | null = null
  ): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  } {
    if (polygon.length === 0) {
      return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
    }

    let transformedPoints: Point2D[];

    if (transform) {
      // Convert transform về THREE.Matrix4 nếu cần
      const matrix = Array.isArray(transform)
        ? new THREE.Matrix4().fromArray(transform)
        : transform;

      // Transform tất cả các điểm sang world coordinates
      transformedPoints = polygon.map((point) => {
        // Tạo vector 3D từ point 2D (y -> z trong 3D space)
        const vector = new THREE.Vector3(point.x, 0, point.y);
        // Áp dụng transform matrix
        vector.applyMatrix4(matrix);
        // Convert về 2D và invert Y để match với coordinate system
        return { x: vector.x, y: -vector.z };
      });
    } else {
      // Không có transform, dùng polygon gốc
      transformedPoints = polygon;
    }

    // Sử dụng hàm calculateBoundingBoxFromPoints để tính
    return this.calculateBoundingBoxFromPoints(transformedPoints);
  }

  /**
   * Check if point is inside polygon (Point2D version)
   * @param point - Point to check
   * @param polygon - Polygon points
   * @returns true if point is inside polygon
   */
  static isPointInPolygon(point: Point2D, polygon: Point2D[], threshold: number = 0.08): boolean {
    if (polygon.length < 3) return false;

    // Step 1: Standard Ray-Casting for strict inside check
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;

        const intersect =
            yi > point.y !== yj > point.y &&
            point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;

        if (intersect) inside = !inside;
    }

    if (inside) return true;

    // Step 2: Distance-to-segment check for points right on/near the border
    const sqThreshold = threshold * threshold; // Square it to avoid expensive Math.sqrt calls

    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;

        // Calculate the squared length of the current edge
        const edgeLengthSq = (xj - xi) * (xj - xi) + (yj - yi) * (yj - yi);
        
        if (edgeLengthSq === 0) {
            // Edge case: the segment is actually just a single point
            if ((point.x - xi) ** 2 + (point.y - yi) ** 2 <= sqThreshold) return true;
            continue;
        }

        // Project the point onto the line to find the closest spot (t represents the position on the segment from 0 to 1)
        let t = ((point.x - xi) * (xj - xi) + (point.y - yi) * (yj - yi)) / edgeLengthSq;
        t = Math.max(0, Math.min(1, t)); // Clamp strictly to the line segment limits

        // Find the exact X/Y of that closest projected point
        const projX = xi + t * (xj - xi);
        const projY = yi + t * (yj - yi);

        // Check if the distance between our point and the projected point is within our threshold
        const distSq = (point.x - projX) ** 2 + (point.y - projY) ** 2;

        if (distSq <= sqThreshold) {
            return true;
        }
    }

    return false;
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

      // Check if point is on the edge
      const edge = this.pointToLineSegmentDistance(x, y, xi, yi, xj, yj);
      if (edge.distance < 0.001) return true;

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
    const arr = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const transform = new THREE.Matrix4();
    return transform.fromArray(arr);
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
    // UPDATE CODE

    const transformArray = transform.toArray();
    // END UPDATE CODE
    return polygon.map((point) => {
      // Apply rotation và translation
      const x =
        point.x * transformArray[0] +
        point.y * transformArray[4] +
        transformArray[12];
      const y =
        (point.x * transformArray[2] +
          point.y * transformArray[6] +
          transformArray[14]);

      return { x, y };
    });
  }

  /**
   * Apply inverse transform: World -> Local coordinates
   * Match với applyTransform (không đảo Y)
   * @param point - World coordinates point
   * @param transform - Transform matrix
   * @returns Local coordinates point
   */
  static applyInverseTransform(
    point: Point2D,
    transform: THREE.Matrix4
  ): Point2D {
    const m = transform.toArray();

    // From applyTransform:
    // Wx = m[0]*Lx + m[4]*Ly + m[12]
    // Wy = m[2]*Lx + m[6]*Ly + m[14]  (không đảo Y)

    const A = m[0];
    const B = m[4];
    const C = m[2];
    const D = m[6];

    const dX = point.x - m[12];
    const dY = point.y - m[14]; // Không đảo Y vì applyTransform không đảo Y

    const det = A * D - B * C;

    if (Math.abs(det) < 1e-9) {
      console.warn('[MathUtils] Singular matrix, cannot invert transform');
      return point; // Fallback
    }

    const localX = (dX * D - dY * B) / det;
    const localY = (A * dY - C * dX) / det;

    return { x: localX, y: localY };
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
  static getRotationFromMatrix(matrix: number[]): number;
  static getRotationFromMatrix(matrix: THREE.Matrix4): number;
  static getRotationFromMatrix(matrix: number[] | THREE.Matrix4): number {
    const elements = (matrix instanceof THREE.Matrix4) ? matrix.elements : matrix;
    const m00 = elements[0];
    const m10 = elements[4];
    const rad = Math.atan2(m10, m00);
    return rad * (180 / Math.PI);
  }

  /**
   * Revert rotation của transform về format JSON gốc
   * 
   * Flow khi load từ JSON:
   * 1. Transform gốc từ JSON
   * 2. Rotate thêm: transform = rotateMatrix(transform, rotation) (nhân rotationMatrix với originalMatrix)
   * 
   * Flow khi save về JSON (revert):
   * 1. Revert rotation: nhân với inverse rotation matrix
   * 2. Kết quả là transform đã revert rotation (mirror cần được revert riêng ở ngoài)
   * 
   * @param transform - THREE.Matrix4 đã được transform (sau khi load)
   * @param rotation - Rotation angle đã được extract khi load từ transform gốc (nếu có)
   * @returns Transform array đã revert rotation
   */
  static revertTransformToJsonFormat(
    transform: THREE.Matrix4,
    rotation?: number | null
  ): number[] {
    // Clone transform để không modify original
    const revertedTransform = transform.clone();
    console.log('revertedTransform:', revertedTransform.toArray());
    console.log('rotation:', rotation);
    // Revert rotation nếu có
    // Khi load: newMatrix = rotationMatrix * originalMatrix
    // Khi revert: originalMatrix = inverseRotationMatrix * newMatrix
    // Sử dụng premultiply vì: inverseRotationMatrix * (rotationMatrix * originalMatrix) = originalMatrix
    // if(originalRotation !== null && originalRotation !== undefined && Math.abs(originalRotation) > 0.01) {
    //   const position = new THREE.Vector3();
    //   const quaternion = new THREE.Quaternion();
    //   const scale = new THREE.Vector3();
    //   revertedTransform.decompose(position, quaternion, scale);

    //   // Lưu position gốc trước khi revert rotation
    //   const originalPosition = position.clone();

    //   if (rotation !== null && rotation !== undefined && Math.abs(rotation) > 0.01) {
    //     // Rotation hiện tại = originalRotation + roomRotation
    //     // Cần revert chỉ roomRotation, giữ lại originalRotation
    //     let rotationToRevert = rotation - originalRotation;

    //     // Normalize rotation về khoảng -180 đến 180
    //     while (rotationToRevert > 180) rotationToRevert -= 360;
    //     while (rotationToRevert < -180) rotationToRevert += 360;

    //     if (Math.abs(rotationToRevert) > 0.01) {
    //       // Tạo inverse rotation matrix để revert room rotation
    //       const inverseRotationMatrix = new THREE.Matrix4();
    //       const angleInRadians = THREE.MathUtils.degToRad(-rotationToRevert);
    //       inverseRotationMatrix.makeRotationY(angleInRadians);

    //       // Revert rotation của quaternion
    //       const inverseQuaternion = new THREE.Quaternion();
    //       inverseQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angleInRadians);
    //       quaternion.premultiply(inverseQuaternion);

    //       // Revert position bằng cách rotate ngược lại room rotation
    //       originalPosition.applyQuaternion(inverseQuaternion);
    //     }
    //   }

    //   const resultTransform = new THREE.Matrix4();
    //   // Sử dụng originalPosition đã được revert room rotation
    //   resultTransform.compose(originalPosition, quaternion, scale);

    //   // Đảo dấu y (elements[14]) trước khi return
    //   const resultArray = resultTransform.toArray();
    //   resultArray[14] = -resultArray[14];

    //   return resultArray;
    // }

    if (rotation !== null && rotation !== undefined && Math.abs(rotation) > 0.01) {
      // Tạo inverse rotation matrix (negative rotation để revert)
      const inverseRotationMatrix = new THREE.Matrix4();
      const angleInRadians = THREE.MathUtils.degToRad(-rotation);
      inverseRotationMatrix.makeRotationY(angleInRadians);

      // Premultiply với inverse rotation để revert
      // inverseRotationMatrix * revertedTransform = originalTransform
      revertedTransform.premultiply(inverseRotationMatrix);
    }

    return revertedTransform.toArray();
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

    const transformedY = (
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

  // ==========================================
  // Polygon Adjacency Check (using clipper-lib)
  // ==========================================

  /**
   * Kiểm tra 2 polygon có liền kề nhau trong khoảng threshold bằng clipper-lib
   * Logic: Tạo buffer (offset) cho mỗi polygon với threshold, sau đó kiểm tra intersection
   * @param poly1 Polygon thứ nhất (list Point2D)
   * @param poly2 Polygon thứ hai (list Point2D)
   * @param threshold Khoảng cách tối đa để coi là liền kề (meters)
   * @returns true nếu 2 polygon liền kề trong khoảng threshold, false nếu không
   */
  static arePolygonsAdjacent(poly1: Point2D[], poly2: Point2D[], threshold: number): boolean {
    // Kiểm tra input hợp lệ
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) {
      return false;
    }

    if (threshold <= 0) {
      return false;
    }

    // Clipper sử dụng integer coordinates, scale lên để có độ chính xác cao
    const CLIPPER_SCALE = 1000000; // 1m = 1,000,000 units
    const thresholdScaled = Math.round(threshold * CLIPPER_SCALE);

    // Convert Point2D[] sang format clipper (IntPoint[])
    const clipperPoly1 = poly1.map(p => ({
      X: Math.round(p.x * CLIPPER_SCALE),
      Y: Math.round(p.y * CLIPPER_SCALE)
    }));

    const clipperPoly2 = poly2.map(p => ({
      X: Math.round(p.x * CLIPPER_SCALE),
      Y: Math.round(p.y * CLIPPER_SCALE)
    }));

    // Tạo buffer (offset) cho mỗi polygon với threshold
    // Buffer sẽ mở rộng polygon ra ngoài một khoảng threshold
    const offset1: { X: number; Y: number }[][] = [];
    const offset2: { X: number; Y: number }[][] = [];

    try {
      const clipperOffset1 = new ClipperLib.ClipperOffset();
      clipperOffset1.AddPath(clipperPoly1, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
      clipperOffset1.Execute(offset1, thresholdScaled);

      const clipperOffset2 = new ClipperLib.ClipperOffset();
      clipperOffset2.AddPath(clipperPoly2, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
      clipperOffset2.Execute(offset2, thresholdScaled);

      if (offset1.length === 0 || offset2.length === 0) {
        return false;
      }

      // Kiểm tra intersection giữa 2 buffer polygons
      // Nếu có intersection thì 2 polygon liền kề (trong khoảng threshold)
      const clipper = new ClipperLib.Clipper();

      // Thêm tất cả paths từ offset1
      offset1.forEach(path => {
        clipper.AddPath(path, ClipperLib.PolyType.ptSubject, true);
      });

      // Thêm tất cả paths từ offset2
      offset2.forEach(path => {
        clipper.AddPath(path, ClipperLib.PolyType.ptClip, true);
      });

      const intersection: { X: number; Y: number }[][] = [];
      const hasIntersection = clipper.Execute(
        ClipperLib.ClipType.ctIntersection,
        intersection,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      return hasIntersection && intersection.length > 0;
    } catch (error) {
      console.error('[MathUtils] Error checking polygon adjacency with clipper-lib:', error);
      return false;
    }
  }

  /**
   * Merge 2 polygon bằng Clipper Union với xử lý đặc biệt để đảm bảo merge đúng
   * 
   * VẤN ĐỀ: Clipper Union có thể không merge được khi:
   * - Polygons có orientation sai (clockwise vs counterclockwise)
   * - Polygons chỉ chạm nhau (adjacent) mà không overlap
   * - Polygons có duplicate points hoặc self-intersections
   * 
   * GIẢI PHÁP:
   * 1. Đảm bảo orientation đúng (outer polygon phải cùng hướng)
   * 2. Normalize polygon (loại bỏ duplicate points)
   * 3. Tạo buffer nhỏ để đảm bảo overlap
   * 4. Kiểm tra kết quả và fallback nếu cần
   * 
   * @param poly1 Polygon thứ nhất (list Point2D)
   * @param poly2 Polygon thứ hai (list Point2D)
   * @param threshold Khoảng cách tối đa để merge 2 polygon (meters) - dùng để tạo buffer
   * @returns Polygon đã merge (Point2D[]) - union result hoặc fallback
   */
  static mergePolygons(poly1: Point2D[], poly2: Point2D[], threshold: number): Point2D[] {
    // Kiểm tra input hợp lệ
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) {
      return [];
    }

    if (threshold < 0) {
      return [];
    }

    const CLIPPER_SCALE = 1000000; // 1m = 1,000,000 units
    const thresholdScaled = Math.round(threshold * CLIPPER_SCALE);

    try {
      // Helper: Tính diện tích polygon (dùng để xác định orientation)
      const calculateArea = (points: Point2D[]): number => {
        if (points.length < 3) return 0;
        let area = 0;
        for (let i = 0; i < points.length; i++) {
          const j = (i + 1) % points.length;
          area += points[i].x * points[j].y;
          area -= points[j].x * points[i].y;
        }
        return area / 2; // Không abs để biết direction
      };

      // Helper: Đảo ngược polygon nếu cần (đảm bảo cùng orientation)
      const normalizeOrientation = (points: Point2D[], targetClockwise: boolean): Point2D[] => {
        const area = calculateArea(points);
        const isClockwise = area < 0;
        if (isClockwise !== targetClockwise) {
          return [...points].reverse();
        }
        return [...points];
      };

      // Helper: Loại bỏ duplicate points
      const removeDuplicates = (points: Point2D[], tolerance: number = 0.01): Point2D[] => {
        const result: Point2D[] = [];
        for (let i = 0; i < points.length; i++) {
          const current = points[i];
          const next = points[(i + 1) % points.length];
          const dx = Math.abs(current.x - next.x);
          const dy = Math.abs(current.y - next.y);

          // Chỉ thêm điểm nếu không trùng với điểm tiếp theo
          if (dx > tolerance || dy > tolerance || i === points.length - 1) {
            result.push({ x: current.x, y: current.y });
          }
        }
        return result.length >= 3 ? result : points;
      };

      // Normalize polygons: đảm bảo cùng orientation (counterclockwise cho outer)
      const normalizedPoly1 = removeDuplicates(normalizeOrientation(poly1, false));
      const normalizedPoly2 = removeDuplicates(normalizeOrientation(poly2, false));

      // Convert sang Clipper format
      const clipperPoly1 = normalizedPoly1.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      const clipperPoly2 = normalizedPoly2.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      // Tạo buffer nhỏ để đảm bảo overlap (ngay cả khi chỉ chạm nhau)
      // Dùng buffer rất nhỏ (threshold/10) để không làm thay đổi hình dạng nhiều
      const bufferAmount = Math.max(1, Math.round(thresholdScaled / 4)); // Tối thiểu 1 unit

      const offset1: { X: number; Y: number }[][] = [];
      const clipperOffset1 = new ClipperLib.ClipperOffset();
      clipperOffset1.AddPath(clipperPoly1, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
      clipperOffset1.Execute(offset1, bufferAmount);

      const offset2: { X: number; Y: number }[][] = [];
      const clipperOffset2 = new ClipperLib.ClipperOffset();
      clipperOffset2.AddPath(clipperPoly2, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
      clipperOffset2.Execute(offset2, bufferAmount);

      if (offset1.length === 0 || offset2.length === 0) {
        console.warn('[MathUtils] mergePolygons: Buffer failed, using original polygons');
        // Fallback: dùng original polygons
        const clipper = new ClipperLib.Clipper();
        clipper.AddPath(clipperPoly1, ClipperLib.PolyType.ptSubject, true);
        clipper.AddPath(clipperPoly2, ClipperLib.PolyType.ptSubject, true);

        const unionResult: { X: number; Y: number }[][] = [];
        const hasUnion = clipper.Execute(
          ClipperLib.ClipType.ctUnion,
          unionResult,
          ClipperLib.PolyFillType.pftNonZero,
          ClipperLib.PolyFillType.pftNonZero
        );

        if (hasUnion && unionResult.length === 1) {
          return this._convertClipperResult(unionResult[0], CLIPPER_SCALE);
        }
      } else {
        // Union các buffered polygons
        const clipper = new ClipperLib.Clipper();
        offset1.forEach(path => {
          clipper.AddPath(path, ClipperLib.PolyType.ptSubject, true);
        });
        offset2.forEach(path => {
          clipper.AddPath(path, ClipperLib.PolyType.ptSubject, true);
        });

        const unionResult: { X: number; Y: number }[][] = [];
        const hasUnion = clipper.Execute(
          ClipperLib.ClipType.ctUnion,
          unionResult,
          ClipperLib.PolyFillType.pftNonZero,
          ClipperLib.PolyFillType.pftNonZero
        );

        if (hasUnion && unionResult.length > 0) {
          // Tìm polygon lớn nhất (outer boundary)
          const calculateClipperArea = (poly: { X: number; Y: number }[]): number => {
            if (poly.length < 3) return 0;
            let area = 0;
            for (let i = 0; i < poly.length; i++) {
              const j = (i + 1) % poly.length;
              area += poly[i].X * poly[j].Y;
              area -= poly[j].X * poly[i].Y;
            }
            return Math.abs(area) / 2;
          };

          let largestPolygon = unionResult[0];
          let maxArea = calculateClipperArea(largestPolygon);

          for (let i = 1; i < unionResult.length; i++) {
            const area = calculateClipperArea(unionResult[i]);
            if (area > maxArea) {
              maxArea = area;
              largestPolygon = unionResult[i];
            }
          }

          const result = this._convertClipperResult(largestPolygon, CLIPPER_SCALE);

          // Kiểm tra xem kết quả có hợp lý không (diện tích không nhỏ hơn quá nhiều)
          const originalArea1 = Math.abs(calculateArea(normalizedPoly1));
          const originalArea2 = Math.abs(calculateArea(normalizedPoly2));
          const mergedArea = Math.abs(calculateArea(result));
          const expectedMinArea = Math.max(originalArea1, originalArea2) * 0.9; // Cho phép sai lệch 10%

          if (mergedArea >= expectedMinArea) {
            console.log('[MathUtils] mergePolygons: Successfully merged using Union with buffer', {
              poly1Area: originalArea1,
              poly2Area: originalArea2,
              mergedArea: mergedArea
            });
            return result;
          } else {
            console.warn('[MathUtils] mergePolygons: Merged area too small, might not be merged correctly', {
              mergedArea,
              expectedMinArea
            });
          }
        }
      }

      // Fallback cuối cùng: Nếu Union không thành công, dùng Convex Hull
      // (mặc dù làm mất hình dạng nhưng đảm bảo có kết quả)
      console.warn('[MathUtils] mergePolygons: Union failed, using Convex Hull fallback (will lose concave shape)');
      const allPoints: Point2D[] = [...normalizedPoly1, ...normalizedPoly2];
      const mergedPolygon = this.calculateConvexHull(allPoints);
      return mergedPolygon.length >= 3 ? mergedPolygon : [];
    } catch (error) {
      console.error('[MathUtils] Error merging polygons:', error);
      // Fallback: Convex Hull
      const allPoints: Point2D[] = [...poly1, ...poly2];
      const mergedPolygon = this.calculateConvexHull(allPoints);
      return mergedPolygon.length >= 3 ? mergedPolygon : [];
    }
  }

  /**
   * Split 2 polygon dựa trên phần giao nhau bằng Clipper Intersection + Difference
   * 
   * Trả về 3 phần:
   * - intersection: Phần giao nhau giữa 2 polygon
   * - difference1: Phần riêng của poly1 (poly1 - poly2)
   * - difference2: Phần riêng của poly2 (poly2 - poly1)
   * 
   * 3 trường hợp:
   * 1. 2 phòng chồng 1 phần → intersection + difference1 + difference2 đều có
   * 2. Phòng to đè phòng nhỏ → intersection = poly nhỏ, difference1 hoặc difference2 = phần còn lại
   * 3. 2 phòng trùng nhau → intersection = toàn bộ, difference1 = difference2 = rỗng
   * 
   * @param poly1 Polygon thứ nhất (list Point2D)
   * @param poly2 Polygon thứ hai (list Point2D)
   * @param threshold Khoảng cách buffer (meters) - tương tự mergePolygons
   * @returns Object chứa intersection, difference1, difference2
   */
  static splitPolygons(poly1: Point2D[], poly2: Point2D[], threshold: number): {
    intersection: Point2D[];
    difference1: Point2D[];
    difference2: Point2D[];
  } {
    const emptyResult = { intersection: [], difference1: [], difference2: [] };

    // Kiểm tra input hợp lệ
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) {
      return emptyResult;
    }

    if (threshold < 0) {
      return emptyResult;
    }

    const CLIPPER_SCALE = 1000000; // 1m = 1,000,000 units

    try {
      // Helper: Tính diện tích polygon (dùng để xác định orientation)
      const calculateArea = (points: Point2D[]): number => {
        if (points.length < 3) return 0;
        let area = 0;
        for (let i = 0; i < points.length; i++) {
          const j = (i + 1) % points.length;
          area += points[i].x * points[j].y;
          area -= points[j].x * points[i].y;
        }
        return area / 2;
      };

      // Helper: Đảo ngược polygon nếu cần
      const normalizeOrientation = (points: Point2D[], targetClockwise: boolean): Point2D[] => {
        const area = calculateArea(points);
        const isClockwise = area < 0;
        if (isClockwise !== targetClockwise) {
          return [...points].reverse();
        }
        return [...points];
      };

      // Helper: Loại bỏ duplicate points
      const removeDuplicates = (points: Point2D[], tolerance: number = 0.01): Point2D[] => {
        const result: Point2D[] = [];
        for (let i = 0; i < points.length; i++) {
          const current = points[i];
          const next = points[(i + 1) % points.length];
          const dx = Math.abs(current.x - next.x);
          const dy = Math.abs(current.y - next.y);
          if (dx > tolerance || dy > tolerance || i === points.length - 1) {
            result.push({ x: current.x, y: current.y });
          }
        }
        return result.length >= 3 ? result : points;
      };

      // Normalize polygons: đảm bảo cùng orientation (counterclockwise cho outer)
      const normalizedPoly1 = removeDuplicates(normalizeOrientation(poly1, false));
      const normalizedPoly2 = removeDuplicates(normalizeOrientation(poly2, false));

      // Convert sang Clipper format
      const clipperPoly1 = normalizedPoly1.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      const clipperPoly2 = normalizedPoly2.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      // 1. Tính Intersection (phần giao nhau)
      const clipperIntersection = new ClipperLib.Clipper();
      clipperIntersection.AddPath(clipperPoly1, ClipperLib.PolyType.ptSubject, true);
      clipperIntersection.AddPath(clipperPoly2, ClipperLib.PolyType.ptClip, true);

      const intersectionResult: { X: number; Y: number }[][] = [];
      clipperIntersection.Execute(
        ClipperLib.ClipType.ctIntersection,
        intersectionResult,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      // Nếu không có intersection → 2 polygon không chồng nhau
      if (intersectionResult.length === 0) {
        console.warn('[MathUtils] splitPolygons: No intersection found, polygons do not overlap');
        return emptyResult;
      }



      // 2. Tính Difference1 (poly1 - poly2)
      const clipperDiff1 = new ClipperLib.Clipper();
      clipperDiff1.AddPath(clipperPoly1, ClipperLib.PolyType.ptSubject, true);
      clipperDiff1.AddPath(clipperPoly2, ClipperLib.PolyType.ptClip, true);

      const diff1Result: { X: number; Y: number }[][] = [];
      clipperDiff1.Execute(
        ClipperLib.ClipType.ctDifference,
        diff1Result,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      // 3. Tính Difference2 (poly2 - poly1)
      const clipperDiff2 = new ClipperLib.Clipper();
      clipperDiff2.AddPath(clipperPoly2, ClipperLib.PolyType.ptSubject, true);
      clipperDiff2.AddPath(clipperPoly1, ClipperLib.PolyType.ptClip, true);

      const diff2Result: { X: number; Y: number }[][] = [];
      clipperDiff2.Execute(
        ClipperLib.ClipType.ctDifference,
        diff2Result,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      // Convert kết quả về Point2D[] (intersection usually doesn't need stitching unless multiple parts, but to be safe)
      const intersection = this._getStitchedPolygon(intersectionResult, CLIPPER_SCALE);
      const difference1 = this._getStitchedPolygon(diff1Result, CLIPPER_SCALE);
      const difference2 = this._getStitchedPolygon(diff2Result, CLIPPER_SCALE);

      console.log('[MathUtils] splitPolygons: Successfully split polygons', {
        intersectionPoints: intersection.length,
        difference1Points: difference1.length,
        difference2Points: difference2.length,
        intersectionArea: intersection.length >= 3 ? Math.abs(calculateArea(intersection)) : 0,
        difference1Area: difference1.length >= 3 ? Math.abs(calculateArea(difference1)) : 0,
        difference2Area: difference2.length >= 3 ? Math.abs(calculateArea(difference2)) : 0,
      });

      return { intersection, difference1, difference2 };
    } catch (error) {
      console.error('[MathUtils] Error splitting polygons:', error);
      return emptyResult;
    }
  }

  /**
   * Helper: Takes all Clipper output polygons and stitches them (outer and holes) into a SINGLE continuous Point2D array.
   */
  private static _getStitchedPolygon(
    clipperResults: { X: number; Y: number }[][],
    scale: number
  ): Point2D[] {
    if (!clipperResults || clipperResults.length === 0) return [];

    // Convert and get areas
    const polys = clipperResults.map(poly => ({
      points: this._convertClipperResult(poly, scale),
      area: ClipperLib.Clipper.Area(poly)
    })).filter(p => p.points.length >= 3);

    if (polys.length === 0) return [];

    // Sort by absolute area descending. Largest is the main outer boundary.
    polys.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));

    let result = polys[0].points;

    // Stitch the rest into `result` (handles holes and even disconnected parts using seams)
    for (let k = 1; k < polys.length; k++) {
      const other = polys[k].points;

      // Find closest points between result and other
      let minDistSq = Infinity;
      let idx1 = 0;
      let idx2 = 0;
      for (let i = 0; i < result.length; i++) {
        for (let j = 0; j < other.length; j++) {
          const dSq = Math.pow(result[i].x - other[j].x, 2) + Math.pow(result[i].y - other[j].y, 2);
          if (dSq < minDistSq) {
            minDistSq = dSq;
            idx1 = i;
            idx2 = j;
          }
        }
      }

      // Stitch path by connecting with a zero-thickness 'seam'
      const newPath: Point2D[] = [];
      for (let i = 0; i <= idx1; i++) newPath.push(result[i]);
      for (let i = idx2; i < other.length; i++) newPath.push(other[i]);
      for (let i = 0; i <= idx2; i++) newPath.push(other[i]);
      newPath.push(result[idx1]);
      for (let i = idx1 + 1; i < result.length; i++) newPath.push(result[i]);

      result = newPath;
    }

    return result;
  }

  /**
   * Helper: Convert Clipper result về Point2D[]
   */
  private static _convertClipperResult(
    clipperPoly: { X: number; Y: number }[],
    scale: number
  ): Point2D[] {
    let result: Point2D[] = clipperPoly.map(p => ({
      x: p.X / scale,
      y: p.Y / scale
    }));

    // Loại bỏ điểm cuối duplicate
    if (result.length > 0) {
      const first = result[0];
      const last = result[result.length - 1];
      const tolerance = 0.01;
      const dx = Math.abs(last.x - first.x);
      const dy = Math.abs(last.y - first.y);
      if (dx < tolerance && dy < tolerance && result.length > 1) {
        result = result.slice(0, -1);
      }
    }

    return result.length >= 3 ? result : [];
  }

  /**
   * Tính convex hull của một tập điểm
   * Sử dụng thư viện convex-hull để đảm bảo tính chính xác
   * @param points Mảng các điểm
   * @returns Convex hull polygon (các điểm theo thứ tự)
   */
  static calculateConvexHull(points: Point2D[]): Point2D[] {
    if (points.length < 3) return [...points]; // Copy để không mutate

    try {
      // Convert Point2D[] sang format [[x, y], ...] cho thư viện
      const pointsArray = points.map(p => [p.x, p.y]);

      // Tính convex hull - trả về mảng các edges [[a, b], [b, c], ...] là index của 2 điểm tạo thành edge
      const hullEdges = convexHull(pointsArray);

      if (hullEdges.length === 0) {
        return this._calculateConvexHullManual(points);
      }

      // Xây dựng polygon từ các edges
      // Edges có dạng [[a, b], [b, c], [c, d], ...] - các edges liên kết với nhau
      const hullPoints: Point2D[] = [];
      const visited = new Set<number>();

      // Bắt đầu từ edge đầu tiên
      let currentEdge = hullEdges[0];
      let currentIndex = currentEdge[0];

      // Đi theo các edges để xây dựng polygon
      while (hullPoints.length < hullEdges.length) {
        if (!visited.has(currentIndex)) {
          hullPoints.push(points[currentIndex]);
          visited.add(currentIndex);
        }

        // Tìm edge tiếp theo có điểm đầu là điểm cuối của edge hiện tại
        const nextEdge = hullEdges.find((edge: number[]) =>
          edge[0] === currentEdge[1] && !visited.has(edge[1])
        );

        if (nextEdge) {
          currentEdge = nextEdge;
          currentIndex = currentEdge[1];
        } else {
          // Nếu không tìm thấy, thử tìm edge có điểm cuối là điểm đầu
          const reverseEdge = hullEdges.find((edge: number[]) =>
            edge[1] === currentEdge[1] && !visited.has(edge[0])
          );
          if (reverseEdge) {
            currentEdge = reverseEdge;
            currentIndex = currentEdge[0];
          } else {
            break;
          }
        }
      }

      // Nếu không xây dựng được polygon từ edges, fallback về manual
      if (hullPoints.length < 3) {
        return this._calculateConvexHullManual(points);
      }

      return hullPoints;
    } catch (error) {
      console.error('[MathUtils] Error using convex-hull library, falling back to manual calculation:', error);
      // Fallback về implementation thủ công nếu thư viện lỗi
      return this._calculateConvexHullManual(points);
    }
  }

  /**
   * Tính convex hull thủ công (Graham scan algorithm) - fallback method
   * @param points Mảng các điểm (sẽ không bị mutate)
   * @returns Convex hull polygon
   */
  private static _calculateConvexHullManual(points: Point2D[]): Point2D[] {
    if (points.length < 3) return [...points]; // Copy để không mutate

    // Copy mảng để không mutate input
    const pointsCopy = points.map(p => ({ x: p.x, y: p.y }));

    // Tìm điểm dưới cùng (và trái nhất nếu có nhiều điểm cùng y)
    let bottomPoint = pointsCopy[0];
    let bottomIndex = 0;
    for (let i = 1; i < pointsCopy.length; i++) {
      if (pointsCopy[i].y < bottomPoint.y ||
        (pointsCopy[i].y === bottomPoint.y && pointsCopy[i].x < bottomPoint.x)) {
        bottomPoint = pointsCopy[i];
        bottomIndex = i;
      }
    }

    // Swap điểm đầu với điểm bottom trong copy
    [pointsCopy[0], pointsCopy[bottomIndex]] = [pointsCopy[bottomIndex], pointsCopy[0]];

    // Sắp xếp các điểm còn lại theo góc (polar angle)
    const sortedPoints = pointsCopy.slice(1).sort((a, b) => {
      const angleA = Math.atan2(a.y - bottomPoint.y, a.x - bottomPoint.x);
      const angleB = Math.atan2(b.y - bottomPoint.y, b.x - bottomPoint.x);
      if (angleA !== angleB) return angleA - angleB;
      // Nếu cùng góc, sắp xếp theo khoảng cách
      const distA = this.calculateDistance(a, bottomPoint);
      const distB = this.calculateDistance(b, bottomPoint);
      return distA - distB;
    });

    // Graham scan để tìm convex hull
    const hull: Point2D[] = [{ x: bottomPoint.x, y: bottomPoint.y }];

    for (const point of sortedPoints) {
      while (hull.length > 1) {
        const p1 = hull[hull.length - 2];
        const p2 = hull[hull.length - 1];
        // Cross product để kiểm tra turn direction
        const cross = (p2.x - p1.x) * (point.y - p1.y) - (p2.y - p1.y) * (point.x - p1.x);
        if (cross <= 0) {
          // Right turn hoặc collinear, remove p2
          hull.pop();
        } else {
          // Left turn, keep p2
          break;
        }
      }
      hull.push({ x: point.x, y: point.y });
    }

    return hull;
  }
  public static getCenter(transform: THREE.Matrix4): Point2D {
    return {
      x: 100 * transform.elements[12],
      y: 100 * transform.elements[14],
    };
  }
  public static getCenterRevertY(transform: THREE.Matrix4): Point2D {
    return {
      x: 100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };
  }
  public static getCenterRevert(transform: THREE.Matrix4): Point2D {
    return {
      x: -100 * transform.elements[12],
      y: -100 * transform.elements[14],
    };
  }

}