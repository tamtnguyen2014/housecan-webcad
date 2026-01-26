import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { EventBus } from '../../core/EventBus';
import { SnapHelper } from './SnapHelper';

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
  private showSnapDots: boolean = false; // Hiện các điểm snap
  // private showSnapDots: boolean = true; // Hiện các điểm snap

  // SnapHelper quản lý tất cả các điểm snap
  private snapHelper: SnapHelper;

  constructor(stage: Konva.Stage, gridUnit?: number) {
    this.eventBus = EventBus.getInstance();
    this.stage = stage;
    this.snapHelper = new SnapHelper(stage);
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

    // Tạo snap points cho door (luôn là 1/8)
    this.snapHelper.createSnapPoints_Door(startX, endX, startY, endY, gridSize);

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

    // Tạo snap points trong SnapHelper
    this.snapHelper.createSnapPoints(
      startX,
      endX,
      startY,
      endY,
      gridSize,
      this.snapValue
    );

    // console.log('[SNAP] snapIncrement:', snapIncrement);
    // Radius của dot tùy theo zoom level
    const dotRadius = Math.max(2 / scale, 0.5);
    // console.log('[SNAP] dotRadius:', dotRadius);

    // Vẽ dots nếu được bật
    if (this.showSnapDots) {
      for (const point of this.snapHelper.snapPoints) {
        const dot = new Konva.Circle({
          x: point.x,
          y: point.y,
          radius: dotRadius,
          fill: '#888',
          listening: true,
        });

        // Click phải để hiển thị tọa độ
        dot.on('contextmenu', (e) => {
          e.evt.preventDefault(); // Ngăn context menu mặc định
          const pos = dot.position();

          // Chuyển đổi từ pixel sang meters (METERS_TO_PIXELS = 100)
          const METERS_TO_PIXELS = 100;
          const posInMeters = {
            x: pos.x / METERS_TO_PIXELS,
            y: pos.y / METERS_TO_PIXELS,
          };
          console.log(
            `[SNAP] [SNAP DOT] Tọa độ lưới (pixels): x=${pos.x.toFixed(2)}, y=${pos.y.toFixed(2)}`
          );
          // console.log(
          //   `[SNAP] [SNAP DOT] Tọa độ thực tế (meters): x=${posInMeters.x.toFixed(2)}m, y=${posInMeters.y.toFixed(2)}m`
          // );
        });

        // Hover effect - đổi màu khi hover
        dot.on('mouseenter', () => {
          dot.fill('#00D9FF');
          this.gridLayer?.batchDraw();
        });

        dot.on('mouseleave', () => {
          dot.fill('#888');
          this.gridLayer?.batchDraw();
        });

        this.gridLayer.add(dot);
      }
    }
  }

  /**
   * Tìm snap point gần nhất với vị trí cho trước
   * KHÔNG dùng công thức, chỉ tìm trong danh sách điểm đã tạo
   */
  public findNearestSnapPoint(
    pos: { x: number; y: number },
    useDoorSnap: boolean = false
  ): { x: number; y: number } | null {
    return this.snapHelper.findNearestSnapPoint(
      pos,
      this.calculateGridVisualSize(),
      useDoorSnap
    );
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

  /**
   * Lấy SnapHelper instance
   */
  public getSnapHelper(): SnapHelper {
    return this.snapHelper;
  }

  public destroy(): void {
    if (this.gridLayer) {
      this.gridLayer.destroy();
      this.gridLayer = null;
    }
  }
}
