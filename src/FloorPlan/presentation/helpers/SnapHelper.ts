import Konva from 'konva';

export interface SnapPoint {
  x: number;
  y: number;
}

export class SnapHelper {
  private stage: Konva.Stage;

  // Danh sách tất cả các điểm snap hiện có trên lưới - Stair + room
  public snapPoints: SnapPoint[] = [];

  // Danh sách các điểm snap dành riêng cho cửa door 1/8
  public snapPoints_Door: SnapPoint[] = [];

  constructor(stage: Konva.Stage) {
    this.stage = stage;
  }

  /**
   * Tạo danh sách snap points cho snap value hiện tại
   */
  public createSnapPoints(
    startX: number,
    endX: number,
    startY: number,
    endY: number,
    gridSize: number,
    snapValue: number
  ): void {
    // Xóa danh sách snap points cũ
    this.snapPoints = [];

    // Tính snap increment (khoảng cách giữa các điểm snap)
    const snapIncrement = gridSize * snapValue;

    // Tạo TẤT CẢ các snap points (bao gồm cả grid corners)
    for (let x = startX; x <= endX; x += snapIncrement) {
      for (let y = startY; y <= endY; y += snapIncrement) {
        this.snapPoints.push({ x, y });
      }
    }
  }

  /**
   * Tạo danh sách snap points cho door (luôn là 1/8)
   */
  public createSnapPoints_Door(
    startX: number,
    endX: number,
    startY: number,
    endY: number,
    gridSize: number
  ): void {
    // Xóa danh sách snap points cũ
    this.snapPoints_Door = [];

    // Tính snap increment cho door (luôn là 1/8)
    const snapIncrement_Door = gridSize * (1 / 8);

    // Tạo TẤT CẢ các snap points cho door
    for (let x = startX; x <= endX; x += snapIncrement_Door) {
      for (let y = startY; y <= endY; y += snapIncrement_Door) {
        this.snapPoints_Door.push({ x, y });
      }
    }
  }

  /**
   * Tìm snap point gần nhất với vị trí cho trước
   * KHÔNG dùng công thức, chỉ tìm trong danh sách điểm đã tạo
   */
  public findNearestSnapPoint(
    pos: { x: number; y: number },
    gridSize: number,
    useDoorSnap: boolean = false
  ): { x: number; y: number } | null {
    const pointsList = useDoorSnap ? this.snapPoints_Door : this.snapPoints;

    if (pointsList.length === 0) {
      return null;
    }

    // SNAP_THRESHOLD: Khoảng cách tối đa (world coordinates) để snap
    // Điều chỉnh theo zoom level - khi zoom ra (scale nhỏ), threshold tăng lên
    const SNAP_THRESHOLD = gridSize;

    let nearestPoint = pointsList[0];
    let minDistance = this.calculateDistance(pos, nearestPoint);

    // Tìm điểm gần nhất
    for (const point of pointsList) {
      const distance = this.calculateDistance(pos, point);
      if (distance < minDistance) {
        minDistance = distance;
        nearestPoint = point;
      }
    }

    // Chỉ snap nếu khoảng cách nhỏ hơn ngưỡng
    if (minDistance <= SNAP_THRESHOLD) {
      return nearestPoint;
    }
    // Quá xa → không snap, trả về null để di chuyển tự do
    return null;
  }

  /**
   * Tính khoảng cách giữa 2 điểm
   */
  private calculateDistance(
    p1: { x: number; y: number },
    p2: { x: number; y: number }
  ): number {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
  }

  /**
   * Xóa tất cả snap points
   */
  public clearSnapPoints(): void {
    this.snapPoints = [];
    this.snapPoints_Door = [];
  }
}
