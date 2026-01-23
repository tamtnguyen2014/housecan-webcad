import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { EventBus } from '../../core/EventBus';

export interface VisibleArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class GridHelper {
  private eventBus: EventBus;
  private stage: Konva.Stage;
  private gridLayer: Konva.Layer | null = null;
  private gridModule: number; // Module value (mm per cell)
  private snapValue: number = 1 / 2; // Snap subdivision (1, 0.5, 0.25)
  private showSnapDots: boolean = true; // Hiện các điểm snap

  private snapPoints: Array<{ x: number; y: number }> = []; // Lưu tất cả các điểm snap đã vẽ

  constructor(stage: Konva.Stage, gridUnit?: number) {
    this.eventBus = EventBus.getInstance();
    this.stage = stage;
    // Round to nearest valid step (5mm increments)
    this.gridModule = this.roundToNearestStep(
      gridUnit || ViewerConfig.GRID.DEFAULT_MODULE,
      ViewerConfig.GRID.MODULE_INCREMENT
    );
    this.init();
  }

  /**
   * Round value to nearest step
   * @param value - Value to round
   * @param step - Step size (e.g., 5mm)
   * @returns Rounded value
   */
  private roundToNearestStep(value: number, step: number): number {
    return Math.round(value / step) * step;
  }

  /**
   * Calculate grid visual size based on module
   * @returns Grid size in pixels
   */
  private calculateGridVisualSize(): number {
    // 1 pixel = 10mm (theo METERS_TO_PIXELS = 100)
    // module (mm) -> pixels
    return this.gridModule / 10;
  }

  private init(): void {
    this.gridLayer = new Konva.Layer();
    this.stage.add(this.gridLayer);
    this.drawGrid();

    this.eventBus.on('stage:dragmove', () => {
      this.drawGrid();
    });

    this.eventBus.on('stage:wheel', () => {
      this.drawGrid();
    });

    // Lắng nghe snap value changed để vẽ lại các điểm snap
    this.eventBus.on('snap-value-changed', (snapValue: string) => {
      this.parseAndSetSnapValue(snapValue);
      this.drawGrid();
    });
  }

  /**
   * Parse snap value từ string (ví dụ: "1/2", "1/4", "1")
   */
  private parseAndSetSnapValue(snapValue: string): void {
    if (snapValue.includes('/')) {
      const [numerator, denominator] = snapValue.split('/').map(Number);
      this.snapValue = numerator / denominator;
    } else {
      this.snapValue = Number(snapValue) || 1 / 2;
    }
  }

  /**
   * Vẽ lưới trên stage với các điểm snap
   */
  public drawGrid(): void {
    if (!this.gridLayer) return;

    this.gridLayer.destroyChildren();

    // Xóa danh sách snap points cũ
    this.snapPoints = [];

    const scale = this.stage.scaleX();
    const gridSize = this.calculateGridVisualSize(); // Dynamic size based on module (1 ô = 900mm = 90px)
    const stageWidth = this.stage.width();
    const stageHeight = this.stage.height();

    // Calculate visible area
    const visibleArea: VisibleArea = {
      x: -this.stage.x() / scale,
      y: -this.stage.y() / scale,
      width: stageWidth / scale,
      height: stageHeight / scale,
    };

    // Calculate grid boundaries (mở rộng ra để đảm bảo có đủ điểm snap)
    const padding = gridSize * 10; // Thêm padding lớn
    const startX = Math.floor((visibleArea.x - padding) / gridSize) * gridSize;
    const endX =
      Math.ceil((visibleArea.x + visibleArea.width + padding) / gridSize) *
      gridSize;
    const startY = Math.floor((visibleArea.y - padding) / gridSize) * gridSize;
    const endY =
      Math.ceil((visibleArea.y + visibleArea.height + padding) / gridSize) *
      gridSize;

    // Draw vertical lines (major grid)
    for (let i = startX; i <= endX; i += gridSize) {
      const isMajorLine = Math.abs(i) % (gridSize * 5) === 0;
      this.gridLayer.add(
        new Konva.Line({
          points: [i, startY, i, endY],
          stroke: isMajorLine ? '#fff' : '#fff',
          strokeWidth: isMajorLine ? 2 / scale : 1 / scale,
        })
      );
    }

    // Draw horizontal lines (major grid)
    for (let j = startY; j <= endY; j += gridSize) {
      const isMajorLine = Math.abs(j) % (gridSize * 5) === 0;
      this.gridLayer.add(
        new Konva.Line({
          points: [startX, j, endX, j],
          stroke: isMajorLine ? '#fff' : '#fff',
          strokeWidth: isMajorLine ? 2 / scale : 1 / scale,
        })
      );
    }

    // Tạo danh sách snap points và vẽ dots
    this.createSnapPoints(startX, endX, startY, endY, gridSize, scale);

    this.gridLayer.batchDraw();
  }

  /**
   * Tạo danh sách snap points và vẽ dots
   * LƯU Ý: Lưu TẤT CẢ các điểm snap (bao gồm cả grid corners)
   */
  private createSnapPoints(
    startX: number,
    endX: number,
    startY: number,
    endY: number,
    gridSize: number,
    scale: number
  ): void {
    if (!this.gridLayer) return;

    // Tính snap increment (khoảng cách giữa các điểm snap)
    const snapIncrement = gridSize * this.snapValue;

    // Radius của dot tùy theo zoom level
    const dotRadius = Math.max(1.5 / scale, 0.5);

    // Tạo TẤT CẢ các snap points (bao gồm cả grid corners)
    for (let x = startX; x <= endX; x += snapIncrement) {
      for (let y = startY; y <= endY; y += snapIncrement) {
        // Lưu điểm vào danh sách snapPoints
        this.snapPoints.push({ x, y });

        // Vẽ dot (chỉ vẽ nếu showSnapDots = true và không phải grid corner)
        if (this.showSnapDots && this.snapValue < 1) {
          const isGridCorner =
            Math.abs(x % gridSize) < 0.01 && Math.abs(y % gridSize) < 0.01;

          if (!isGridCorner) {
            this.gridLayer.add(
              new Konva.Circle({
                x: x,
                y: y,
                radius: dotRadius,
                fill: '#888',
                listening: false,
              })
            );
          }
        }
      }
    }
  }

  /**
   * Tìm snap point gần nhất với vị trí cho trước
   * KHÔNG dùng công thức, chỉ tìm trong danh sách điểm đã tạo
   */
  public findNearestSnapPoint(pos: {
    x: number;
    y: number;
  }): { x: number; y: number } | null {
    if (this.snapPoints.length === 0) {
      return null;
    }

    // SNAP_THRESHOLD: Khoảng cách tối đa (pixels) để snap
    // Nếu node xa hơn ngưỡng này, không snap
    const SNAP_THRESHOLD = this.calculateGridVisualSize(); // Snap trong phạm vi nửa khoảng cách giữa các điểm
    // console.log('[SNAP] SNAP_THRESHOLD:', SNAP_THRESHOLD);

    let nearestPoint = this.snapPoints[0];
    let minDistance = this.calculateDistance(pos, nearestPoint);

    // Tìm điểm gần nhất
    for (const point of this.snapPoints) {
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
   * Cập nhật module value với rounding
   */
  public setGridUnit(unit: number): number {
    // Round to nearest valid step
    const roundedValue = this.roundToNearestStep(
      unit,
      ViewerConfig.GRID.MODULE_INCREMENT
    );
    const newModule = Math.max(
      ViewerConfig.GRID.MIN_MODULE,
      Math.min(ViewerConfig.GRID.MAX_MODULE, roundedValue)
    );

    if (newModule === this.gridModule) {
      return this.gridModule;
    }

    this.gridModule = newModule;

    // Redraw grid with new size
    this.drawGrid();
    return this.gridModule;
  }

  /**
   * Lấy module value hiện tại (mm per cell)
   */
  public getGridUnit(): number {
    return this.gridModule;
  }

  /**
   * Lấy kích thước visual của grid (pixels)
   */
  public getGridVisualSize(): number {
    return this.calculateGridVisualSize();
  }

  /**
   * Bật/tắt hiển thị snap dots
   */
  public setShowSnapDots(show: boolean): void {
    this.showSnapDots = show;
    this.drawGrid();
  }

  /**
   * Lấy snap value hiện tại
   */
  public getSnapValue(): number {
    return this.snapValue;
  }

  public destroy(): void {
    if (this.gridLayer) {
      this.gridLayer.destroy();
      this.gridLayer = null;
    }
  }
}
