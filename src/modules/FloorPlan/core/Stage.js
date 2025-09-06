import Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'

export class Stage {
  constructor(containerId, options = {}) {
    this.containerId = containerId
    this.options = {
      width: options.width || ViewerConfig.CANVAS.WIDTH,
      height: options.height || ViewerConfig.CANVAS.HEIGHT,
      draggable: options.draggable || true,
    }
    this.stage = this.init()
  }
  init() {
    return new Konva.Stage({
      container: this.containerId,
      width: this.options.width,
      height: this.options.height,
      draggable: this.options.draggable,
    })
  }
  getStage() {
    return this.stage
  }
  destroy() {
    this.stage.destroy()
  }
}
