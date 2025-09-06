import { ViewerConfig } from '../constants/ViewerConfig'
import { EventBus } from '../core/EventBus.js'

// core/EventManager.js
export class EventManager {
  constructor(stage) {
    this.eventBus = EventBus.getInstance()
    this.stage = stage
    this.init()
  }

  init() {
    this.bindStageEvents()
  }

  bindStageEvents() {
    // Xử lý wheel event cho zoom
    this.bindWheelEvent()

    // Xử lý drag events cho pan
    this.bindDragEvents()
  }

  bindWheelEvent() {
    this.stage.on('wheel', (e) => {
      e.evt.preventDefault()
      this.handleZoom(e)
    })
  }

  bindDragEvents() {
    // Sử dụng stage draggable hoặc custom drag implementation
    // this.stage.draggable(true)
    // this.stage.on('dragstart', (e) => {
    //   this.handleDragStart(e)
    // })
    // this.stage.on('dragend', (e) => {
    //   this.handleDragEnd(e)
    // })
    this.stage.on('dragmove', (e) => {
      this.eventBus.emit('stage:dragmove', e)
    })
  }

  handleZoom(e) {
    e.evt.preventDefault()
    const oldScale = this.stage.scaleX()
    const pointer = this.stage.getPointerPosition()
    const mousePointTo = {
      x: (pointer.x - this.stage.x()) / oldScale,
      y: (pointer.y - this.stage.y()) / oldScale,
    }

    // Calculate new scale with limits
    const direction = e.evt.deltaY > 0 ? -1 : 1
    const newScale = Math.max(
      ViewerConfig.ZOOM.MIN_SCALE,
      Math.min(ViewerConfig.ZOOM.MAX_SCALE, oldScale * (1 + direction * ViewerConfig.ZOOM.SPEED)),
    )
    // Update stage scale
    this.stage.scale({ x: newScale, y: newScale })

    // Calculate new position
    const newPos = {
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    }
    this.stage.position(newPos)
    this.stage.batchDraw()

    // Update grid
    this.eventBus.emit('stage:wheel', e)
  }

  cacheLayersForDrag() {
    // Cache layers để tối ưu performance khi drag
    this.stage.getLayers().forEach((layer) => {
      layer.cache()
    })
  }

  clearLayerCache() {
    this.stage.getLayers().forEach((layer) => {
      layer.clearCache()
    })
  }
}
