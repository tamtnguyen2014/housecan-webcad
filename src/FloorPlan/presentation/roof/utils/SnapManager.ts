import { Point, RoomData } from '../../../types';
import { ViewerConfig } from '../../../constants/ViewerConfig';
import { MathUtils } from './MathUtils';

/**
 * Snap types
 */
export enum SnapType {
  NONE = 'none',
  GRID = 'grid',
  ENDPOINT = 'endpoint',
  MIDPOINT = 'midpoint',
  CENTER = 'center',
  PERPENDICULAR = 'perpendicular',
  INTERSECTION = 'intersection',
}

/**
 * Snap result interface
 */
export interface SnapResult {
  point: Point;
  type: SnapType;
  distance: number;
  metadata?: {
    gridUnit?: number;
    realCoordinates?: Point;
    targetRoomId?: string;
    targetNodeIndex?: number;
  };
}

/**
 * SnapManager - Quản lý logic snap cho các điểm trong floor plan
 * Hỗ trợ snap to grid và snap to object (endpoints, midpoints, etc.)
 */
export class SnapManager {
  private tolerance: number; // Ngưỡng khoảng cách để trigger snap (pixels)
  private gridModule: number; // Kích thước grid (mm)
  private scale: number; // Scale conversion (pixels per meter)
  private isEnabled: boolean; // Snap có được bật không
  private snapValue: number; // Giá trị snap (fraction - ví dụ: 1/4 = 0.25)

  constructor(
    tolerance: number = 15,
    gridModule: number = ViewerConfig.GRID.DEFAULT_MODULE,
    scale: number = ViewerConfig.COMMON.SCALE,
    snapValue: number = 1
  ) {
    this.tolerance = tolerance;
    this.gridModule = gridModule;
    this.scale = scale;
    this.isEnabled = true;
    this.snapValue = snapValue;
  }

  /**
   * Bật/tắt snap
   */
  public setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }

  /**
   * Cập nhật snap value
   */
  public setSnapValue(value: number): void {
    // console.log('[SnapManager] setSnapValue called:', {
    //   oldValue: this.snapValue,
    //   newValue: value,
    // });
    this.snapValue = value;
  }

  /**
   * Cập nhật grid module
   */
  public setGridModule(module: number): void {
    this.gridModule = module;
  }

  /**
   * Cập nhật scale
   */
  public setScale(scale: number): void {
    this.scale = scale;
  }

  /**
   * Parse snap value từ string (ví dụ: "1/2", "1/4", "1") thành number
   */
  public parseSnapValue(snapValue: string): number {
    let result: number;
    if (snapValue.includes('/')) {
      const [numerator, denominator] = snapValue.split('/').map(Number);
      result = numerator / denominator;
      // console.log('[SnapManager] parseSnapValue:', {
      //   input: snapValue,
      //   numerator,
      //   denominator,
      //   result,
      // });
    } else {
      result = Number(snapValue) || 1;
      // console.log('[SnapManager] parseSnapValue:', {
      //   input: snapValue,
      //   result,
      // });
    }
    return result;
  }

  /**
   * Tính toán snap position cho node khi drag
   * Ưu tiên: Snap với node liền kề > Object snap (endpoints, midpoints) > Grid snap
   * @param pos - Vị trí hiện tại trong world coordinates (pixels)
   * @param room - Room data chứa node đang drag
   * @param nodeIndex - Index của node đang drag
   * @param allRooms - Tất cả rooms để tìm object snap
   * @param stageScale - Stage scale để điều chỉnh tolerance theo zoom level (optional)
   * @returns Vị trí đã snap
   */
  public calculateNodeSnapPosition(
    pos: { x: number; y: number },
    room: RoomData,
    nodeIndex: number,
    allRooms: RoomData[],
    stageScale?: number
  ): { x: number; y: number } {
    if (!this.isEnabled) {
      return pos; // Không snap, trả về vị trí gốc
    }

    // Điều chỉnh tolerance theo zoom level
    const snapTolerance = stageScale
      ? this.tolerance / stageScale
      : this.tolerance;

    // Tính index của các node liền kề
    const prevIndex =
      (nodeIndex - 1 + room.polygon.length) % room.polygon.length;
    const nextIndex = (nodeIndex + 1) % room.polygon.length;

    // Lấy vị trí world của các node liền kề (trong pixels)
    const transformedPolygon = this.applyTransformToLocalCoordinates(
      room.polygon,
      room.transform
    );

    const prevNodePos = transformedPolygon[prevIndex];
    const nextNodePos = transformedPolygon[nextIndex];

    // Kiểm tra snap với node trước
    const distToPrev = this.calculateDistance(pos, prevNodePos);

    // Kiểm tra snap với node sau
    const distToNext = this.calculateDistance(pos, nextNodePos);

    // Snap với node gần nhất nếu trong phạm vi tolerance
    if (distToPrev < snapTolerance && distToPrev <= distToNext) {
      return { x: prevNodePos.x, y: prevNodePos.y };
    }

    if (distToNext < snapTolerance) {
      return { x: nextNodePos.x, y: nextNodePos.y };
    }

    // Sử dụng findBestSnap để tìm snap tốt nhất (object snap hoặc grid snap)
    const snapResult = this.findBestSnap(
      pos,
      allRooms,
      room.identifier,
      nodeIndex,
      stageScale
    );

    if (snapResult) {
      return snapResult.point;
    }

    // Fallback: sử dụng snapToGrid nếu không tìm thấy snap nào
    return this.snapToGrid(pos);
  }

  /**
   * Tính toán snap position cho transformer anchor khi drag
   * @param newAbsPos - Vị trí mới trong world coordinates (pixels)
   * @returns Vị trí đã snap
   */
  public calculateTransformerAnchorSnapPosition(newAbsPos: {
    x: number;
    y: number;
  }): { x: number; y: number } {
    // Only apply snap if snap is active
    if (!this.isEnabled) {
      return newAbsPos;
    }

    // Sử dụng snapToGrid để snap về grid
    return this.snapToGrid(newAbsPos);
  }

  /**
   * Apply transformation matrix to points từ local coordinates (meters) sang world coordinates (pixels)
   * Helper method để transform polygon points của room
   */
  private applyTransformToLocalCoordinates(
    points: Point[],
    transform: number[]
  ): Point[] {
    if (!transform || transform.length < 16) {
      // Nếu không có transform, scale từ meters sang pixels
      return points.map((p) => ({
        x: p.x * this.scale,
        y: p.y * -this.scale, // Invert Y để match với floorPlanGroup
      }));
    }

    // Trích xuất dữ liệu transform
    const transformData = MathUtils.extractTransformData(transform);

    // Áp dụng transform lên từng điểm
    return points.map((point) => {
      // Áp dụng rotation và translation
      const radians = (transformData.rotation * Math.PI) / 180;
      const cos = Math.cos(radians);
      const sin = Math.sin(radians);

      // Rotate point around origin
      const rotatedX = point.x * cos - point.y * sin;
      const rotatedY = point.x * sin + point.y * cos;

      // Scale lên pixels và apply translation
      // Lưu ý: floorPlanGroup có scaleX = scale, scaleY = -scale
      return {
        x: rotatedX * this.scale + transformData.posX * this.scale,
        y: rotatedY * -this.scale + transformData.posZ * -this.scale, // Invert Y
      };
    });
  }

  /**
   * Tìm snap point tốt nhất cho một điểm cụ thể
   * Priority: Object snap > Grid snap
   * @param point - Điểm trong world coordinates (không bị ảnh hưởng bởi zoom)
   * @param stageScale - Stage scale để điều chỉnh tolerance theo zoom level (optional)
   */
  public findBestSnap(
    point: Point,
    allRooms: RoomData[],
    currentRoomId?: string,
    currentNodeIndex?: number,
    stageScale?: number
  ): SnapResult | null {
    if (!this.isEnabled) {
      return null;
    }

    // Điều chỉnh tolerance theo zoom level nếu có stageScale
    // Tolerance cố định trên màn hình cần được chia cho stage scale
    const adjustedTolerance = stageScale
      ? this.tolerance / stageScale
      : this.tolerance;

    let bestSnap: SnapResult | null = null;

    // 1. Try object snap first (endpoints, midpoints)
    const objectSnap = this.findObjectSnap(
      point,
      allRooms,
      currentRoomId,
      currentNodeIndex
    );
    if (objectSnap && objectSnap.distance <= adjustedTolerance) {
      bestSnap = objectSnap;
    }

    // 2. If no object snap, try grid snap
    if (!bestSnap) {
      const gridSnap = this.findGridSnap(point);
      if (gridSnap && gridSnap.distance <= adjustedTolerance) {
        bestSnap = gridSnap;
      }
    }

    return bestSnap;
  }

  /**
   * Tìm grid snap gần nhất
   */
  private findGridSnap(point: Point): SnapResult | null {
    // Tính kích thước snap increment trong pixels
    // 1mm = scale/1000 pixels (vì scale là pixels per meter)
    // Snap value là phân số: 1/2 = 0.5, 1/4 = 0.25
    // Snap increment = (gridModule / 1000) * scale * snapValue
    // Ví dụ: (900mm / 1000) * 100 pixels/meter * 0.25 = 22.5 pixels
    const snapIncrementPixels =
      (this.gridModule / 1000) * this.scale * this.snapValue;

    // Debug log để kiểm tra snap increment
    console.log('[findGridSnap] Snap calculation:', {
      gridModule: this.gridModule,
      scale: this.scale,
      snapValue: this.snapValue,
      snapIncrementPixels: snapIncrementPixels.toFixed(2),
      snapIncrementMm: ((snapIncrementPixels / this.scale) * 1000).toFixed(2),
      expectedIncrementMm: (this.gridModule * this.snapValue).toFixed(2),
      calculation: `(${this.gridModule} / 1000) * ${this.scale} * ${this.snapValue} = ${snapIncrementPixels.toFixed(2)}px`,
    });

    // Snap về snap increment gần nhất
    const snappedX =
      Math.round(point.x / snapIncrementPixels) * snapIncrementPixels;
    const snappedY =
      Math.round(point.y / snapIncrementPixels) * snapIncrementPixels;

    const snappedPoint: Point = { x: snappedX, y: snappedY };
    const distance = this.calculateDistance(point, snappedPoint);

    // Tính tọa độ thực (mm)
    // scale là pixels per meter, nên để chuyển từ pixels sang mm:
    // 1 pixel = 1000mm / scale
    // realX = snappedX * (1000 / scale) = (snappedX / scale) * 1000
    const realX = (snappedX / this.scale) * 1000;
    const realY = (snappedY / this.scale) * 1000;

    return {
      point: snappedPoint,
      type: SnapType.GRID,
      distance: distance,
      metadata: {
        gridUnit: snapIncrementPixels,
        realCoordinates: { x: realX, y: realY },
      },
    };
  }

  /**
   * Tìm object snap (endpoints, midpoints của walls)
   */
  private findObjectSnap(
    point: Point,
    allRooms: RoomData[],
    currentRoomId?: string,
    currentNodeIndex?: number
  ): SnapResult | null {
    let nearestSnap: SnapResult | null = null;
    let minDistance = this.tolerance;

    allRooms.forEach((room) => {
      if (!room.polygon || room.polygon.length === 0) return;

      // Transform polygon points to world coordinates
      const transformedPoints = this.applyTransform(
        room.polygon,
        room.transform
      );

      transformedPoints.forEach((p, index) => {
        // Skip current node being dragged
        if (room.identifier === currentRoomId && index === currentNodeIndex) {
          return;
        }

        // Check endpoint snap
        const endpointDistance = this.calculateDistance(point, p);
        if (endpointDistance < minDistance) {
          minDistance = endpointDistance;
          nearestSnap = {
            point: p,
            type: SnapType.ENDPOINT,
            distance: endpointDistance,
            metadata: {
              targetRoomId: room.identifier,
              targetNodeIndex: index,
            },
          };
        }

        // Check midpoint snap (between current and next point)
        const nextIndex = (index + 1) % transformedPoints.length;
        const nextPoint = transformedPoints[nextIndex];
        const midpoint: Point = {
          x: (p.x + nextPoint.x) / 2,
          y: (p.y + nextPoint.y) / 2,
        };

        const midpointDistance = this.calculateDistance(point, midpoint);
        if (midpointDistance < minDistance) {
          minDistance = midpointDistance;
          nearestSnap = {
            point: midpoint,
            type: SnapType.MIDPOINT,
            distance: midpointDistance,
            metadata: {
              targetRoomId: room.identifier,
              targetNodeIndex: index,
            },
          };
        }
      });

      // Check room center snap
      if (room.center) {
        const transformedCenter = this.applyTransform(
          [room.center],
          room.transform
        )[0];
        const centerDistance = this.calculateDistance(point, transformedCenter);
        if (centerDistance < minDistance) {
          minDistance = centerDistance;
          nearestSnap = {
            point: transformedCenter,
            type: SnapType.CENTER,
            distance: centerDistance,
            metadata: {
              targetRoomId: room.identifier,
            },
          };
        }
      }
    });

    return nearestSnap;
  }

  /**
   * Apply transformation matrix to points
   * Chuyển đổi từ local coordinates (meters) sang world coordinates (pixels)
   * Lưu ý: floorPlanGroup có scaleX = scale, scaleY = -scale, nên cần scale lên
   */
  private applyTransform(points: Point[], transform: number[]): Point[] {
    if (!transform || transform.length < 16) {
      return points;
    }

    // Transform matrix [m11, m12, m13, m14, m21, m22, m23, m24, m31, m32, m33, m34, m41, m42, m43, m44]
    // posX và posZ trong transform là meters, cần scale lên pixels
    const posX = transform[12] * this.scale; // Convert meters to pixels
    const posZ = -transform[14] * this.scale; // Convert meters to pixels, invert Y

    // Extract rotation (simplified - assumes rotation around Y axis)
    const m11 = transform[0];
    const m13 = transform[2];
    const rotation = Math.atan2(m13, m11);

    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);

    // Transform từ local coordinates (meters) sang world coordinates (pixels)
    // 1. Rotate point trong local coordinates (meters)
    // 2. Scale lên pixels: point * scale
    // 3. Add translation (đã scale lên pixels)
    return points.map((p) => {
      // Rotate point trong local coordinates (meters)
      const rotatedX = p.x * cos - p.y * sin;
      const rotatedY = p.x * sin + p.y * cos;

      // Scale lên pixels và add translation
      return {
        x: rotatedX * this.scale + posX,
        y: rotatedY * this.scale + posZ, // Y đã được invert trong posZ
      };
    });
  }

  /**
   * Tính khoảng cách giữa 2 điểm
   */
  private calculateDistance(p1: Point, p2: Point): number {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  }

  /**
   * Snap một điểm về grid (sử dụng snap value)
   * Đây là hàm chính để snap về grid, được sử dụng trong nhiều trường hợp
   * @param point - Điểm cần snap (trong world coordinates - pixels)
   * @returns Điểm đã snap về grid
   */
  public snapToGrid(point: Point): Point {
    if (!this.isEnabled) {
      return point; // Không snap, trả về điểm gốc
    }

    const snapIncrementPixels =
      (this.gridModule / 1000) * this.scale * this.snapValue;

    // Sử dụng Math.round để đảm bảo snap chính xác vào grid
    // Tránh làm tròn sai bằng cách luôn làm tròn về grid increment gần nhất
    return {
      x: Math.round(point.x / snapIncrementPixels) * snapIncrementPixels,
      y: Math.round(point.y / snapIncrementPixels) * snapIncrementPixels,
    };
  }

  /**
   * Snap một điểm về grid khi vẽ mới (drawing mode)
   * Chỉ snap về grid, không snap với object khác
   * Đảm bảo điểm được snap chính xác vào grid để tránh làm tròn sai
   * @param point - Điểm cần snap (trong world coordinates - pixels)
   * @returns Điểm đã snap về grid
   */
  public snapPointForDrawing(point: Point): Point {
    // Sử dụng snapToGrid để đảm bảo logic nhất quán
    return this.snapToGrid(point);
  }

  /**
   * Tìm grid cell gần nhất cho một điểm
   * Trả về thông tin về grid cell mà điểm đó thuộc về
   * @param point - Điểm cần kiểm tra (trong world coordinates - pixels)
   * @returns Thông tin grid cell {gridX, gridY, snappedPoint}
   */
  public findNearestGridCell(point: Point): {
    gridX: number;
    gridY: number;
    snappedPoint: Point;
  } {
    // Tính snap increment trong pixels
    const snapIncrementPixels =
      (this.gridModule / 1000) * this.scale * this.snapValue;

    // Tính grid cell index
    const gridX = Math.round(point.x / snapIncrementPixels);
    const gridY = Math.round(point.y / snapIncrementPixels);

    // Tính điểm snapped tương ứng
    const snappedPoint: Point = {
      x: gridX * snapIncrementPixels,
      y: gridY * snapIncrementPixels,
    };

    return {
      gridX,
      gridY,
      snappedPoint,
    };
  }

  /**
   * Get current snap settings
   */
  public getSettings(): {
    tolerance: number;
    gridModule: number;
    scale: number;
    snapValue: number;
    isEnabled: boolean;
  } {
    return {
      tolerance: this.tolerance,
      gridModule: this.gridModule,
      scale: this.scale,
      snapValue: this.snapValue,
      isEnabled: this.isEnabled,
    };
  }
}
