import Konva from 'konva';

export interface SnapPoint {
  x: number;
  y: number;
}

export class SnapHelper {
  private stage: Konva.Stage;

  // ============================================================
  // Snap Points Management logic 1 tinh snap points trước
  // ===========================================================
  // Danh sách tất cả các điểm snap hiện có trên lưới - Stair + room
  public snapPoints: SnapPoint[] = [];
  // Danh sách các điểm snap dành riêng cho cửa door 1/8
  public snapPoints_Door: SnapPoint[] = [];

  // ============================================================
  // Snap Points Management logic 2 lam tron cac diem snap
  // ============================================================
  // Lưu trữ khoảng cách snap hiện tại (đã bao gồm snapValue)
  public currentGridSpacing: number = 90; // Default
  // Lưu trữ giá trị snap hiện tại (1/2, 1/4, etc.)
  public snap_value: number = 1 / 2; // Default

  constructor(stage: Konva.Stage) {
    this.stage = stage;
  }

  /**
   * Set khoảng cách snap hiện tại (GridSize * SnapValue)
   */
  public setGridSpacing(spacing: number): void {
    this.currentGridSpacing = spacing;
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
    // Cập nhật spacing cho logic Math Snap\

    this.currentGridSpacing = gridSize * snapValue;
    // this.snap_value = snapValue; // Lưu snap value từ event system
    // console.log(
    //   '[SnapHelper] Current grid spacing set to:',
    //   this.currentGridSpacing
    // );
    // console.log(
    //   '[SnapHelper] Creating snap points with snap value:',
    //   snapValue
    // );
    // console.log('[SnapHelper] Grid size:', gridSize);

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
  /**
   * Tìm snap point gần nhất với vị trí cho trước
   * Sử dụng công thức toán học để snap trên toàn bộ không gian (vô hạn)
   * @param options - Optional parameters including dimensions for edge snapping
   */
  public findNearestSnapPoint(
    pos: { x: number; y: number },
    gridSize: number,
    category?: string,
    options?: { width?: number; height?: number; isEdgeSnap?: boolean }
  ): { x: number; y: number } | null {
    let effectiveGridSize = this.currentGridSpacing; // Ưu tiên dùng spacing đã lưu từ createSnapPoints
    // console.log(
    //   '[SNAP] Finding nearest snap point for pos:',
    //   pos,
    //   'with category:',
    //   category,
    //   'options:',
    //   options
    // );

    // snap logic cho room
    if (category === 'room') {
      // Math Snap Logic: Round to nearest multiple of effectiveGridSize
      const snappedX =
        Math.round(pos.x / effectiveGridSize) * effectiveGridSize;
      const snappedY =
        Math.round(pos.y / effectiveGridSize) * effectiveGridSize;
      // Nếu muốn luôn snap:
      return { x: snappedX, y: snappedY };
    }
    // Nếu là window hoặc fitting, luôn snap theo 1/8 của gridSize
    if (category === 'window' || category === 'fitting') {
      // console.log('[SnapHelper] Snap value:', this.snap_value);
      // console.log('[SnapHelper] Snap value:options', options);
      if (this.snap_value == 1 / 2) {
        effectiveGridSize = gridSize * (1 / 4);
      } else if (this.snap_value == 1 / 4) {
        effectiveGridSize = gridSize * (1 / 2);
      }
      const snappedX =
        Math.round(pos.x / effectiveGridSize) * effectiveGridSize;
      const snappedY =
        Math.round(pos.y / effectiveGridSize) * effectiveGridSize;
      return { x: snappedX, y: snappedY };
    }

    // snap logic cho stair
    if (category === 'stair') {
      // Nếu có thông tin về dimensions và đây là edge snap (resize)
      if (options?.isEdgeSnap) {
        // Vị trí pos đã là vị trí góc/biên, chỉ cần snap trực tiếp
        const snappedX =
          Math.round(pos.x / effectiveGridSize) * effectiveGridSize;
        const snappedY =
          Math.round(pos.y / effectiveGridSize) * effectiveGridSize;
        return { x: snappedX, y: snappedY };
      }
      // Trường hợp tạo mới hoặc di chuyển: pos là tâm, cần chuyển sang top-left để snap
      else if (options?.width && options?.height) {
        // Convert center to top-left
        const topLeft = {
          x: pos.x - options.width / 2,
          y: pos.y - options.height / 2,
        };

        // Snap top-left corner
        const snappedTopLeft = {
          x: Math.round(topLeft.x / effectiveGridSize) * effectiveGridSize,
          y: Math.round(topLeft.y / effectiveGridSize) * effectiveGridSize,
        };

        // Convert back to center
        return {
          x: snappedTopLeft.x + options.width / 2,
          y: snappedTopLeft.y + options.height / 2,
        };
      }
    }
    // cho các category khác
    // Fallback: snap trực tiếp (cho các trường hợp không có dimensions)
    const snappedX = (pos.x / effectiveGridSize) * effectiveGridSize;
    const snappedY = (pos.y / effectiveGridSize) * effectiveGridSize;
    return { x: snappedX, y: snappedY };
  }

  // ============================================================
  // Legacy Logic: 2
  // ============================================================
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
   * Tìm snap point gần nhất với vị trí cho trước
   * KHÔNG dùng công thức, chỉ tìm trong danh sách điểm đã tạo (Legacy Logic)
   */
  public findNearestSnapPoint_old(
    pos: { x: number; y: number },
    gridSize: number
  ): { x: number; y: number } | null {
    const pointsList = this.snapPoints;

    if (pointsList.length === 0) {
      return null;
    }

    // SNAP_THRESHOLD: Khoảng cách tối đa (world coordinates) để snap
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
    return null;
  }

  /**
   * Xóa tất cả snap points
   */
  public clearSnapPoints(): void {
    this.snapPoints = [];
    this.snapPoints_Door = [];
  }

  /**
   * Apply snap với stage transformation (xử lý zoom và pan)
   * Convert từ stage coordinates sang world coordinates, apply snap, rồi convert ngược lại
   * @param pos - Stage-relative position (tọa độ đã có zoom và pan)
   * @param stage - Konva Stage để lấy transform info
   * @param category - Category of entity (e.g. 'window', 'fitting') to determine snap behavior
   * @param options - Optional parameters including dimensions for edge snapping
   * @returns Stage-relative position đã snap
   */
  public applySnapWithStageTransform(
    pos: { x: number; y: number },
    stage: Konva.Stage,
    category?: string,
    options?: { width?: number; height?: number; isEdgeSnap?: boolean }
  ): { x: number; y: number } {
    // Get stage transform info
    const stageScale = stage.scaleX(); // Assume uniform scale
    const stagePos = stage.position();

    // Convert from stage-relative position to absolute world position
    // Formula: worldPos = (stagePos - stageOffset) / scale
    const worldPos = {
      x: (pos.x - stagePos.x) / stageScale,
      y: (pos.y - stagePos.y) / stageScale,
    };

    // Apply snap on world coordinates with category and options
    const snappedWorldPos = this.findNearestSnapPoint(
      worldPos,
      this.currentGridSpacing,
      category,
      options
    );
    if (!snappedWorldPos) {
      return pos; // Không snap được thì giữ nguyên
    }

    // Convert back to stage-relative position
    // Formula: stagePos = worldPos * scale + stageOffset
    const snappedStagePos = {
      x: snappedWorldPos.x * stageScale + stagePos.x,
      y: snappedWorldPos.y * stageScale + stagePos.y,
    };

    return snappedStagePos;
  }
}
