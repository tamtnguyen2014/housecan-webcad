import { Point, RoomData } from '../types';
import { ViewerConfig } from '../constants/ViewerConfig';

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

    console.log('SnapManager initialized:', {
      tolerance: this.tolerance,
      gridModule: this.gridModule,
      scale: this.scale,
      snapValue: this.snapValue,
      isEnabled: this.isEnabled,
    });
  }

  /**
   * Bật/tắt snap
   */
  public setEnabled(enabled: boolean): void {
    const oldState = this.isEnabled;
    this.isEnabled = enabled;
    console.log(
      `✓ [SnapManager] Snap ${oldState ? 'ENABLED' : 'DISABLED'} → ${enabled ? 'ENABLED' : 'DISABLED'}`
    );
    console.log('[SnapManager] Current isEnabled:', this.isEnabled);
  }

  /**
   * Cập nhật snap value
   */
  public setSnapValue(value: number): void {
    this.snapValue = value;
    console.log('Snap value updated:', this.snapValue);
  }

  /**
   * Cập nhật grid module
   */
  public setGridModule(module: number): void {
    this.gridModule = module;
    console.log('Grid module updated:', this.gridModule, 'mm');
  }

  /**
   * Tìm snap point tốt nhất cho một điểm cụ thể
   * Priority: Object snap > Grid snap
   */
  public findBestSnap(
    point: Point,
    allRooms: RoomData[],
    currentRoomId?: string,
    currentNodeIndex?: number
  ): SnapResult | null {
    if (!this.isEnabled) {
      return null;
    }

    console.log('Finding snap for point:', point);

    let bestSnap: SnapResult | null = null;

    // 1. Try object snap first (endpoints, midpoints)
    const objectSnap = this.findObjectSnap(
      point,
      allRooms,
      currentRoomId,
      currentNodeIndex
    );
    if (objectSnap && objectSnap.distance <= this.tolerance) {
      bestSnap = objectSnap;
      console.log('Object snap found:', {
        type: objectSnap.type,
        distance: objectSnap.distance.toFixed(2),
        snappedPoint: objectSnap.point,
      });
    }

    // 2. If no object snap, try grid snap
    if (!bestSnap) {
      const gridSnap = this.findGridSnap(point);
      if (gridSnap && gridSnap.distance <= this.tolerance) {
        bestSnap = gridSnap;
        console.log('Grid snap found:', {
          distance: gridSnap.distance.toFixed(2),
          snappedPoint: gridSnap.point,
          realCoordinates: gridSnap.metadata?.realCoordinates,
        });
      }
    }

    if (!bestSnap) {
      console.log('No snap found within tolerance');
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
    // Ví dụ: (900mm / 1000) * 100 pixels/meter * 0.5 = 45 pixels
    const snapIncrementPixels =
      (this.gridModule / 1000) * this.scale * this.snapValue;
    console.log('snapIncrementPixels', snapIncrementPixels);
    const snapIncrementMm = this.gridModule * this.snapValue;
    console.log('Grid snap calculation:', {
      gridModule: this.gridModule,
      scale: this.scale,
      snapValue: this.snapValue,
      snapIncrementPixels: snapIncrementPixels.toFixed(2),
      snapIncrementMm: snapIncrementMm.toFixed(0),
      explanation: `Grid ${this.gridModule}mm with snap ${this.snapValue} = ${snapIncrementMm.toFixed(0)}mm increments (${snapIncrementPixels.toFixed(2)} pixels)`,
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
        if (room.id === currentRoomId && index === currentNodeIndex) {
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
              targetRoomId: room.id,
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
              targetRoomId: room.id,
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
              targetRoomId: room.id,
            },
          };
        }
      }
    });

    return nearestSnap;
  }

  /**
   * Apply transformation matrix to points
   */
  private applyTransform(points: Point[], transform: number[]): Point[] {
    if (!transform || transform.length < 16) {
      return points;
    }

    // Transform matrix [m11, m12, m13, m14, m21, m22, m23, m24, m31, m32, m33, m34, m41, m42, m43, m44]
    const posX = transform[12];
    const posZ = transform[14];

    // Extract rotation (simplified - assumes rotation around Y axis)
    const m11 = transform[0];
    const m13 = transform[2];
    const rotation = Math.atan2(m13, m11);

    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);

    return points.map((p) => ({
      x: p.x * cos - p.y * sin + posX,
      y: p.x * sin + p.y * cos + posZ,
    }));
  }

  /**
   * Tính khoảng cách giữa 2 điểm
   */
  private calculateDistance(p1: Point, p2: Point): number {
    return Math.sqrt(Math.pow(p1.x - p2.x, 2) + Math.pow(p1.y - p2.y, 2));
  }

  /**
   * Snap một điểm về grid (sử dụng snap value)
   */
  public snapToGrid(point: Point): Point {
    const snapIncrementPixels =
      (this.gridModule / 1000) * this.scale * this.snapValue;

    return {
      x: Math.round(point.x / snapIncrementPixels) * snapIncrementPixels,
      y: Math.round(point.y / snapIncrementPixels) * snapIncrementPixels,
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
