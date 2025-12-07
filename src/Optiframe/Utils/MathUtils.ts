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
    const arr = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const transform = new THREE.Matrix4();
    return  transform.fromArray(arr);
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
        (point.x * transformArray[2] +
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

    // Import clipper-lib
    const ClipperLib = require('clipper-lib');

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
   * Merge 2 polygon bằng Polygon Union (sử dụng clipper-lib)
   * Logic: Sử dụng clipper-lib để thực hiện union của 2 polygon, giữ nguyên hình dạng (kể cả concave)
   * Nếu 2 polygon có khoảng cách trong threshold, sẽ tạo buffer để merge chúng
   * @param poly1 Polygon thứ nhất (list Point2D)
   * @param poly2 Polygon thứ hai (list Point2D)
   * @param threshold Khoảng cách tối đa để merge 2 polygon (meters) - dùng để tạo buffer nếu cần
   * @returns Polygon đã merge (Point2D[]) - outer boundary của union polygon
   */
  static mergePolygons(poly1: Point2D[], poly2: Point2D[], threshold: number): Point2D[] {
    // Kiểm tra input hợp lệ
    if (!poly1 || !poly2 || poly1.length < 3 || poly2.length < 3) {
      return [];
    }

    if (threshold < 0) {
      return [];
    }
    console.log('mergePolygons', poly1, poly2, threshold);
    // Import clipper-lib
    const ClipperLib = require('clipper-lib');

    // Clipper sử dụng integer coordinates, scale lên để có độ chính xác cao
    const CLIPPER_SCALE = 1000000; // 1m = 1,000,000 units
    const thresholdScaled = Math.round(threshold * CLIPPER_SCALE);

    try {
      // Convert Point2D[] sang format clipper (IntPoint[])
      const clipperPoly1 = poly1.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      const clipperPoly2 = poly2.map(p => ({
        X: Math.round(p.x * CLIPPER_SCALE),
        Y: Math.round(p.y * CLIPPER_SCALE)
      }));

      // Kiểm tra xem 2 polygon có overlap trực tiếp không
      const clipperCheck = new ClipperLib.Clipper();
      clipperCheck.AddPath(clipperPoly1, ClipperLib.PolyType.ptSubject, true);
      clipperCheck.AddPath(clipperPoly2, ClipperLib.PolyType.ptClip, true);
      
      const intersectionCheck: { X: number; Y: number }[][] = [];
      const hasDirectIntersection = clipperCheck.Execute(
        ClipperLib.ClipType.ctIntersection,
        intersectionCheck,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      let pathsToUnion: { X: number; Y: number }[][] = [];
      
      if (hasDirectIntersection && intersectionCheck.length > 0) {
        // Nếu 2 polygon đã overlap: union trực tiếp (không cần buffer)
        pathsToUnion = [clipperPoly1, clipperPoly2];
      } else if (threshold > 0) {
        // Nếu không overlap nhưng trong threshold: tạo buffer nhỏ để merge
        // Dùng buffer nhỏ hơn (threshold/4) để giảm độ phình to
        const bufferAmount = Math.round(thresholdScaled / 4);
        
        const offset1: { X: number; Y: number }[][] = [];
        const clipperOffset1 = new ClipperLib.ClipperOffset();
        clipperOffset1.AddPath(clipperPoly1, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
        clipperOffset1.Execute(offset1, bufferAmount);
        
        const offset2: { X: number; Y: number }[][] = [];
        const clipperOffset2 = new ClipperLib.ClipperOffset();
        clipperOffset2.AddPath(clipperPoly2, ClipperLib.JoinType.jtMiter, ClipperLib.EndType.etClosedPolygon);
        clipperOffset2.Execute(offset2, bufferAmount);
        
        pathsToUnion = [...offset1, ...offset2];
      } else {
        // Không có threshold và không overlap: union trực tiếp
        pathsToUnion = [clipperPoly1, clipperPoly2];
      }

      // Thực hiện union của tất cả paths
      const clipper = new ClipperLib.Clipper();
      pathsToUnion.forEach(path => {
        clipper.AddPath(path, ClipperLib.PolyType.ptSubject, true);
      });

      const unionResult: { X: number; Y: number }[][] = [];
      const hasUnion = clipper.Execute(
        ClipperLib.ClipType.ctUnion,
        unionResult,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero
      );

      if (!hasUnion || unionResult.length === 0) {
        console.warn('[MathUtils] mergePolygons: Union failed or empty result');
        return [];
      }
      console.log('unionResult', unionResult);
      // Lấy polygon lớn nhất (outer boundary) - thường là phần tử đầu tiên
      // Nếu có nhiều polygon (holes), chỉ lấy outer boundary
      const outerPolygon = unionResult[0]; // Lấy polygon đầu tiên (thường là outer boundary)

      // Convert về Point2D[] và scale về meters
      let result: Point2D[] = outerPolygon.map(p => ({
        x: p.X / CLIPPER_SCALE,
        y: p.Y / CLIPPER_SCALE
      }));
      console.log('result', result);
      // Loại bỏ điểm cuối nếu trùng với điểm đầu (polygon đóng)
      // Clipper-lib có thể trả về polygon với điểm cuối trùng điểm đầu
      if (result.length > 0) {
        const first = result[0];
        const last = result[result.length - 1];
        const tolerance = 0.01; // 1cm tolerance
        const dx = Math.abs(last.x - first.x);
        const dy = Math.abs(last.y - first.y);
        
        // Nếu điểm cuối trùng với điểm đầu (trong tolerance), loại bỏ điểm cuối
        if (dx < tolerance && dy < tolerance && result.length > 1) {
          result = result.slice(0, -1); // Loại bỏ điểm cuối duplicate
        }
      }

      return result.length >= 3 ? result : [];
    } catch (error) {
      console.error('[MathUtils] Error merging polygons with clipper-lib:', error);
      return [];
    }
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
      // Sử dụng thư viện convex-hull để tính toán chính xác
      const convexHull = require('convex-hull');
      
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

  
}