import Konva from 'konva';
import { ViewerConfig } from '../constants/ViewerConfig';
import * as THREE from 'three';

export interface Point {
  x: number;
  y: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface Point3D {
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

export class MathUtils {
  /**
   * Tính khoảng cách giữa hai điểm
   * @param x1 - Tọa độ x điểm 1
   * @param y1 - Tọa độ y điểm 1
   * @param x2 - Tọa độ x điểm 2
   * @param y2 - Tọa độ y điểm 2
   * @returns Khoảng cách Euclidean
   */
  static calculateDistance(
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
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
   * Tính diện tích đa giác bằng công thức Shoelace
   * @param points - Mảng tọa độ [x1, y1, x2, y2, ...]
   * @returns Diện tích đa giác (pixel²)
   */
  static calculatePolygonArea(points: number[]): number {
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
   * Tính tâm hình học của đa giác
   * @param points - Mảng tọa độ đỉnh đa giác
   * @returns Tọa độ tâm
   */
  static calculatePolygonCenter(points: number[]): Point {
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
   * Kiểm tra điểm có nằm trong đa giác không (thuật toán ray casting)
   * @param x - Tọa độ x điểm kiểm tra
   * @param y - Tọa độ y điểm kiểm tra
   * @param polygon - Mảng tọa độ đỉnh đa giác
   * @returns True nếu điểm nằm trong đa giác
   */
  static isPointInPolygon(x: number, y: number, polygon: number[]): boolean {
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

  /**
   * Trích xuất góc xoay từ ma trận biến đổi
   * @param matrix - Ma trận biến đổi 4x4
   * @returns Góc xoay theo độ
   */
  static getRotationFromMatrix(matrix: number[]): number {
    const m00 = matrix[0];
    const m10 = matrix[4];
    const rad = Math.atan2(m10, m00);
    return rad * (180 / Math.PI);
  }

  /**
   * Trích xuất dữ liệu biến đổi từ ma trận transform
   * @param transform - Ma trận biến đổi từ file JSON
   * @returns Đối tượng chứa vị trí và góc xoay
   */
  static extractTransformData(
    transform: number[] | Float32Array
  ): TransformData {
    return {
      posX: transform[12], // Vị trí X (chuyển từ m sang cm)
      posY: transform[13], // Vị trí Y (thêm góc y, chuyển từ m sang cm)
      posZ: -transform[14], // Vị trí Z (đảo chiều Y)
      rotation: (Math.atan2(transform[8], transform[10]) * 180) / Math.PI, // Góc xoay
    };
  }
  static calculateNewPosition(
    transformArray: number[] | Float32Array,
    point: Point
  ) {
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
  /**
   * Tính thứ tự ưu tiên từ trên xuống dựa trên vị trí Y
   * @param transform - Ma trận biến đổi
   * @returns Giá trị ưu tiên (càng thấp càng gần camera)
   */
  static getTopDownPriority(transform: number[] | Float32Array): number {
    const worldY = transform[13]; // vị trí theo trục Y (dòng thứ 2, cột 4)
    return -worldY; // càng thấp thì càng gần camera nhìn từ trên
  }

  /**
   * Lấy vị trí con trỏ theo local trong group
   * @param stage - Konva Stage
   * @param group - Konva Group
   * @returns Vị trí con trỏ theo local trong group hoặc null
   */
  static getPointerPositionRelativeToGroup(
    stage: Konva.Stage,
    group: Konva.Group
  ): Point | null {
    // Lấy vị trí con trỏ theo global (toàn Stage)
    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return null;

    // Dùng hàm chuyển đổi tọa độ toàn cục về local trong group
    const transform = group.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointerPos);

    return localPos;
  }

  /**
   * Lấy vị trí con trỏ ở stage
   * @param stage - Konva Stage
   * @returns Vị trí con trỏ theo global stage hoặc null
   */
  static getPointerPositionRelativeToStage(stage: Konva.Stage): Point | null {
    // Lấy vị trí con trỏ theo global (toàn Stage)
    const pointerPosition = stage.getPointerPosition();
    if (!pointerPosition) return null;
    return pointerPosition;
  }

  /**
   * Kiểm tra xem 2 đoạn thẳng có cắt nhau hay không
   * Sử dụng công thức toán học để tính giao điểm
   * @param x1 - Tọa độ x điểm đầu đoạn thẳng 1
   * @param y1 - Tọa độ y điểm đầu đoạn thẳng 1
   * @param x2 - Tọa độ x điểm cuối đoạn thẳng 1
   * @param y2 - Tọa độ y điểm cuối đoạn thẳng 1
   * @param x3 - Tọa độ x điểm đầu đoạn thẳng 2
   * @param y3 - Tọa độ y điểm đầu đoạn thẳng 2
   * @param x4 - Tọa độ x điểm cuối đoạn thẳng 2
   * @param y4 - Tọa độ y điểm cuối đoạn thẳng 2
   * @returns true nếu 2 đoạn thẳng cắt nhau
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
    // Tính mẫu số của công thức giao điểm
    // Nếu mẫu số = 0 thì 2 đường thẳng song song hoặc trùng nhau
    const denominator = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);

    if (denominator === 0) {
      return false; // Không có giao điểm
    }

    // Tính các tham số ua, ub để xác định vị trí giao điểm
    // ua, ub phải nằm trong khoảng [0,1] để giao điểm nằm trên cả 2 đoạn thẳng
    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denominator;
    const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denominator;

    // Kiểm tra xem giao điểm có nằm trên cả 2 đoạn thẳng không
    return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1;
  }
  static rotateMatrix(matrixArray: number[], rotation: number): number[] {
    const originalMatrix = new THREE.Matrix4().fromArray(matrixArray);
    const rotationMatrix = new THREE.Matrix4();
    const angleInRadians = THREE.MathUtils.degToRad(rotation);
    rotationMatrix.makeRotationY(angleInRadians);

    const newMatrix = new THREE.Matrix4();
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix);
    return newMatrix.toArray();
  }

  // Add 09/11/2025
  /**
   * Tính khoảng cách từ điểm đến đoạn thẳng và trả về điểm gần nhất trên đoạn thẳng
   * @param pointX - Tọa độ x của điểm
   * @param pointY - Tọa độ y của điểm
   * @param lineStartX - Tọa độ x điểm đầu đoạn thẳng
   * @param lineStartY - Tọa độ y điểm đầu đoạn thẳng
   * @param lineEndX - Tọa độ x điểm cuối đoạn thẳng
   * @param lineEndY - Tọa độ y điểm cuối đoạn thẳng
   * @returns Object chứa khoảng cách và điểm gần nhất trên đoạn thẳng
   */
  static pointToLineSegmentDistance(
    pointX: number,
    pointY: number,
    lineStartX: number,
    lineStartY: number,
    lineEndX: number,
    lineEndY: number
  ): { distance: number; point: Point } {
    const dx = lineEndX - lineStartX;
    const dy = lineEndY - lineStartY;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      // Đoạn thẳng là một điểm
      const distance = this.calculateDistance(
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
    const distance = this.calculateDistance(pointX, pointY, closestX, closestY);

    return { distance, point: { x: closestX, y: closestY } };
  }

  /**
   * Kiểm tra điểm có nằm trong đa giác không (sử dụng Point array)
   * @param x - Tọa độ x điểm kiểm tra
   * @param y - Tọa độ y điểm kiểm tra
   * @param polygon - Mảng các điểm {x, y}[]
   * @returns True nếu điểm nằm trong đa giác
   */
  static isPointInPolygonPoints(
    x: number,
    y: number,
    polygon: Point[]
  ): boolean {
    if (!polygon || polygon.length < 3) return false;
    // console.log('[MATH UTILS] polygon:', polygon);
    // console.log('[MATH UTILS] x:', x);
    // console.log('[MATH UTILS] y:', y);
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const xi = polygon[i].x;
      const yi = polygon[i].y;
      const xj = polygon[j].x;
      const yj = polygon[j].y;

      const intersect =
        yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }
  // End of Add 09/11/2025
}
