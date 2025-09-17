import Konva from 'konva';
import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from '../core/EventBus';

interface VisibleArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export class GridHelper {
  private eventBus: EventBus;
  private stage: Konva.Stage;
  private gridLayer: Konva.Layer | null = null;

  constructor(stage: Konva.Stage) {
    this.eventBus = EventBus.getInstance();
    this.stage = stage;
    this.init();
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
  private drawGrid(): void {
    if (!this.gridLayer) return;

    this.gridLayer.destroyChildren();
    const scale = this.stage.scaleX();
    const gridSize = ViewerConfig.GRID.SIZE;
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
    const endX = Math.ceil((visibleArea.x + visibleArea.width) / gridSize) * gridSize;
    const startY = Math.floor(visibleArea.y / gridSize) * gridSize;
    const endY = Math.ceil((visibleArea.y + visibleArea.height) / gridSize) * gridSize;

    // Draw vertical lines
    for (let i = startX; i <= endX; i += gridSize) {
      const isMajorLine = Math.abs(i) % (gridSize * 5) === 0;
      this.gridLayer.add(
        new Konva.Line({
          points: [i, startY, i, endY],
          stroke: isMajorLine ? '#fff' : '#fff',
          strokeWidth: isMajorLine ? 2 / scale : 1 / scale,
        }),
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
        }),
      );
    }

    this.gridLayer.batchDraw();
  }

  public destroy(): void {
    if (this.gridLayer) {
      this.gridLayer.destroy();
      this.gridLayer = null;
    }
  }
}
