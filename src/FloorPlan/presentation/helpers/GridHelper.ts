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
  }

  /**
   * Vẽ lưới trên stage
   */
  public drawGrid(): void {
    if (!this.gridLayer) return;

    this.gridLayer.destroyChildren();
    const scale = this.stage.scaleX();
    const gridSize = this.calculateGridVisualSize(); // Dynamic size based on module
    const stageWidth = this.stage.width();
    const stageHeight = this.stage.height();

    // Calculate visible area
    const visibleArea: VisibleArea = {
      x: -this.stage.x() / scale,
      y: -this.stage.y() / scale,
      width: stageWidth / scale,
      height: stageHeight / scale,
    };

    // Calculate grid boundaries
    const startX = Math.floor(visibleArea.x / gridSize) * gridSize;
    const endX =
      Math.ceil((visibleArea.x + visibleArea.width) / gridSize) * gridSize;
    const startY = Math.floor(visibleArea.y / gridSize) * gridSize;
    const endY =
      Math.ceil((visibleArea.y + visibleArea.height) / gridSize) * gridSize;

    // Draw vertical lines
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

    // Draw horizontal lines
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

    this.gridLayer.batchDraw();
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

  public destroy(): void {
    if (this.gridLayer) {
      this.gridLayer.destroy();
      this.gridLayer = null;
    }
  }
}
