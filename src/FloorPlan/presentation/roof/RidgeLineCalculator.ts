import { Point } from '../../types';

/**
 * Ridge Line (đường nóc mái)
 */
export interface RidgeLine {
  start: Point;
  end: Point;
  length: number;
}

/**
 * RidgeLineCalculator - Tính toán ridge line theo chuẩn kiến trúc
 *
 * Ridge line là đường nóc chính của mái, luôn nằm ở giữa và song song với chiều dài.
 * Công thức: Ridge length = L - W (chiều dài - chiều rộng của tường trong)
 */
export class RidgeLineCalculator {
  /**
   * Tính ridge line cho polygon hình chữ nhật (Hip Roof)
   * Công thức: Ridge = L - W
   * @param polygon Các đỉnh của polygon (đã có overhang)
   * @returns Ridge line hoặc null nếu không phải hình chữ nhật
   */
  public calculateRidgeLine(polygon: Point[]): RidgeLine | null {
    // Kiểm tra polygon có phải hình chữ nhật không
    if (polygon.length !== 4) {
      console.warn(
        '[RidgeLineCalculator] Only supports rectangular polygons (4 vertices)'
      );
      return null;
    }

    // Tìm chiều dài và chiều rộng của polygon
    const dimensions = this.getPolygonDimensions(polygon);
    if (!dimensions) {
      return null;
    }

    const { length, width, orientation } = dimensions;

    // Tính độ dài ridge theo công thức: Ridge = L - W (cho Hip Roof)
    // Nếu là Gable (mái chữ A), ridge sẽ bằng L
    const ridgeLength = length - width;

    if (ridgeLength <= 0) {
      console.warn('[RidgeLineCalculator] Invalid ridge length:', ridgeLength);
      return null;
    }

    return this.createRidgeLine(polygon, ridgeLength, orientation);
  }

  /**
   * Tính ridge line cho Gable Roof (Mái chữ A)
   * Công thức: Ridge = Length + 2 * gableOverhang (hồi)
   * Vị trí: Ở điểm giữa Width (đã cộng eaveOverhang)
   */
  public calculateGableRidgeLine(
    polygon: Point[],
    eaveOverhang: number = 0,
    gableOverhang: number = 0
  ): RidgeLine | null {
    // Kiểm tra polygon có phải hình chữ nhật không
    if (polygon.length !== 4) {
      console.warn(
        '[RidgeLineCalculator] Only supports rectangular polygons (4 vertices)'
      );
      return null;
    }

    // Tìm chiều dài và chiều rộng của polygon
    const dimensions = this.getPolygonDimensions(polygon);
    if (!dimensions) {
      return null;
    }

    const { length, orientation } = dimensions;

    // Đối với Gable, Ridge dài bằng chiều dài mái (Length) cộng thêm phần hồi (gableOverhang) hai đầu
    // Phần center sẽ được tính từ polygon ban đầu (chưa cộng overhang)
    return this.createGableRidgeLine(
      polygon,
      length + 2 * gableOverhang,
      orientation
    );
  }

  /**
   * Tạo ridge line từ thông tin polygon cho Gable Roof
   */
  private createGableRidgeLine(
    polygon: Point[],
    ridgeLength: number,
    orientation: 'horizontal' | 'vertical'
  ): RidgeLine {
    // Tính center của polygon GỐC (chưa bị offset)
    const center = this.getPolygonCenter(polygon);

    // Tạo ridge line ở center nguyên bản, song song với orientation
    let start: Point, end: Point;

    if (orientation === 'horizontal') {
      // Ridge nằm ngang, chiều dài theo trục X
      start = {
        x: center.x - ridgeLength / 2,
        y: center.y,
      };
      end = {
        x: center.x + ridgeLength / 2,
        y: center.y,
      };
    } else {
      // Ridge nằm dọc, chiều dài theo trục Y
      start = {
        x: center.x,
        y: center.y - ridgeLength / 2,
      };
      end = {
        x: center.x,
        y: center.y + ridgeLength / 2,
      };
    }

    return {
      start,
      end,
      length: ridgeLength,
    };
  }

  public calculateIrimoyaRidgeLine(
    polygon: Point[],
    overhang: number = 0,
    insetRatio: number = 0.25
  ): RidgeLine | null {
    return null;
  }

  public calculateIrimoyaHipLine(
    polygon: Point[],
    overhang: number = 0,
    insetRatio: number = 0.25
  ): RidgeLine | null {
    return null;
  }

  /**
   * Lấy kích thước của polygon hình chữ nhật
   */
  private getPolygonDimensions(polygon: Point[]): {
    length: number;
    width: number;
    orientation: 'horizontal' | 'vertical';
  } | null {
    // Tính các cạnh
    const edges = [];
    for (let i = 0; i < polygon.length; i++) {
      const p1 = polygon[i];
      const p2 = polygon[(i + 1) % polygon.length];
      const distance = Math.sqrt(
        Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
      );
      edges.push({
        distance,
        isHorizontal: Math.abs(p2.y - p1.y) < 0.1,
        isVertical: Math.abs(p2.x - p1.x) < 0.1,
      });
    }

    // Tìm 2 cặp cạnh song song
    const horizontalEdges = edges.filter((e) => e.isHorizontal);
    const verticalEdges = edges.filter((e) => e.isVertical);

    if (horizontalEdges.length === 2 && verticalEdges.length === 2) {
      const horizontalLength = horizontalEdges[0].distance;
      const verticalLength = verticalEdges[0].distance;

      // Chiều dài là cạnh dài hơn
      if (horizontalLength >= verticalLength) {
        return {
          length: horizontalLength,
          width: verticalLength,
          orientation: 'horizontal',
        };
      } else {
        return {
          length: verticalLength,
          width: horizontalLength,
          orientation: 'vertical',
        };
      }
    }

    return null;
  }

  /**
   * Tạo ridge line từ thông tin polygon
   */
  private createRidgeLine(
    polygon: Point[],
    ridgeLength: number,
    orientation: 'horizontal' | 'vertical'
  ): RidgeLine {
    // Tính center của polygon
    const center = this.getPolygonCenter(polygon);

    // Tạo ridge line ở center, song song với orientation
    let start: Point, end: Point;

    if (orientation === 'horizontal') {
      // Ridge nằm ngang
      start = {
        x: center.x - ridgeLength / 2,
        y: center.y,
      };
      end = {
        x: center.x + ridgeLength / 2,
        y: center.y,
      };
    } else {
      // Ridge nằm dọc
      start = {
        x: center.x,
        y: center.y - ridgeLength / 2,
      };
      end = {
        x: center.x,
        y: center.y + ridgeLength / 2,
      };
    }

    return {
      start,
      end,
      length: ridgeLength,
    };
  }

  /**
   * Tính center của polygon
   */
  private getPolygonCenter(polygon: Point[]): Point {
    let sumX = 0;
    let sumY = 0;

    for (const point of polygon) {
      sumX += point.x;
      sumY += point.y;
    }

    return {
      x: sumX / polygon.length,
      y: sumY / polygon.length,
    };
  }

  /**
   * Kiểm tra xem một điểm có nằm gần ridge line không
   */
  public isPointOnRidge(
    point: Point,
    ridge: RidgeLine,
    threshold: number = 1.0
  ): boolean {
    // Tính khoảng cách từ point đến ridge line
    const distance = this.distanceToLine(point, ridge.start, ridge.end);
    return distance < threshold;
  }

  /**
   * Tính khoảng cách từ điểm đến đường thẳng
   */
  private distanceToLine(
    point: Point,
    lineStart: Point,
    lineEnd: Point
  ): number {
    const A = point.x - lineStart.x;
    const B = point.y - lineStart.y;
    const C = lineEnd.x - lineStart.x;
    const D = lineEnd.y - lineStart.y;

    const dot = A * C + B * D;
    const lenSq = C * C + D * D;
    let param = -1;

    if (lenSq !== 0) {
      param = dot / lenSq;
    }

    let xx, yy;

    if (param < 0) {
      xx = lineStart.x;
      yy = lineStart.y;
    } else if (param > 1) {
      xx = lineEnd.x;
      yy = lineEnd.y;
    } else {
      xx = lineStart.x + param * C;
      yy = lineStart.y + param * D;
    }

    const dx = point.x - xx;
    const dy = point.y - yy;

    return Math.sqrt(dx * dx + dy * dy);
  }
}
