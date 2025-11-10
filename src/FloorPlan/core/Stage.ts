import Konva from 'konva';
import { ViewerConfig } from '../constants/ViewerConfig';

export interface StageOptions {
  width?: number;
  height?: number;
  draggable?: boolean;
}

export interface StageConfig {
  width: number;
  height: number;
  draggable: boolean;
}

export class Stage {
  private containerId: string;
  private options: StageConfig;
  private stage: Konva.Stage;

  constructor(containerId: string, options: StageOptions = {}) {
    this.containerId = containerId;
    this.options = {
      width: options.width || ViewerConfig.CANVAS.WIDTH,
      height: options.height || ViewerConfig.CANVAS.HEIGHT,
      draggable: options.draggable || true,
    };
    this.stage = this.init();
  }

  private init(): Konva.Stage {
    return new Konva.Stage({
      container: this.containerId,
      width: this.options.width,
      height: this.options.height,
      draggable: this.options.draggable,
    });
  }

  public getStage(): Konva.Stage {
    return this.stage;
  }

  public destroy(): void {
    this.stage.destroy();
  }
}
