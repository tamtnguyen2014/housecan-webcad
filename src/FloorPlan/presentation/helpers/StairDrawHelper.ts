import Konva from 'konva'
import { EventBus } from '../../core/EventBus'
import { Point } from '../../../types/RoomData'
import { ViewerConfig } from '../../constants/ViewerConfig'
import * as THREE from 'three'

export interface StairType {
  name: string
  width: number  // pixels
  height: number // pixels
}

export interface CreatedStairPayload {
  stair: any
  stairType: StairType
  width: number
  height: number
}

export class StairDrawHelper {
  private stage: Konva.Stage
  private mainLayer: Konva.Layer
  private drawGroup: Konva.Group
  private eventBus: EventBus
  private scale: number

  // Drawing state
  private isEnabled: boolean = false
  private previewRect: Konva.Rect | null = null
  private startPoint: Point | null = null
  private stairType: StairType | null = null

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage
    this.mainLayer = mainLayer
    this.drawGroup = drawGroup
    this.eventBus = eventBus
    this.scale = scale
  }

  /**
   * Enable stair drawing mode
   */
  enableStairDrawing(stairType?: StairType): void {
    this.isEnabled = true
    this.stairType = stairType || {
      name: 'Straight Stair',
      width: 100,
      height: 200
    }
    
    // Setup mouse event listeners
    this.setupMouseListeners()
  }

  /**
   * Disable stair drawing mode
   */
  disableStairDrawing(): void {
    this.isEnabled = false
    this.stairType = null
    this.clearPreview()
    this.removeMouseListeners()
  }

  /**
   * Setup mouse event listeners
   */
  private setupMouseListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown)
    this.stage.on('mousemove', this.handleMouseMove)
    this.stage.on('mouseup', this.handleMouseUp)
  }

  /**
   * Remove mouse event listeners
   */
  private removeMouseListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown)
    this.stage.off('mousemove', this.handleMouseMove)
    this.stage.off('mouseup', this.handleMouseUp)
  }

  /**
   * Handle mouse down event
   */
  private handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.stairType) {
      return
    }
    
    e.evt.stopPropagation()
    e.evt.preventDefault()
    
    const pos = this.getCanvasPosition(e.evt)
    this.startPoint = pos
    
    // Create preview rectangle
    this.previewRect = new Konva.Rect({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      stroke: '#22c55e', // Green border
      strokeWidth: 2,
      dash: [10, 5], // Dashed line
      fill: 'rgba(34, 197, 94, 0.1)', // Green background with transparency
      listening: false
    })
    
    this.drawGroup.add(this.previewRect)
    this.mainLayer.batchDraw()
  }

  /**
   * Handle mouse move event
   */
  private handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.previewRect || !this.startPoint) {
      return
    }
    
    const currentPos = this.getCanvasPosition(e.evt)
    if (!currentPos) return
    
    const width = currentPos.x - this.startPoint.x
    const height = currentPos.y - this.startPoint.y
    
    this.previewRect.width(Math.abs(width))
    this.previewRect.height(Math.abs(height))
    
    // Adjust position to maintain top-left corner
    if (width < 0) {
      this.previewRect.x(currentPos.x)
    } else {
      this.previewRect.x(this.startPoint.x)
    }
    
    if (height < 0) {
      this.previewRect.y(currentPos.y)
    } else {
      this.previewRect.y(this.startPoint.y)
    }
    
    this.mainLayer.batchDraw()
  }

  /**
   * Handle mouse up event
   */
  private handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.previewRect || !this.startPoint) {
      return
    }
    
    const width = this.previewRect.width()
    const height = this.previewRect.height()
    
    // Only create stair if it has a minimum size
    if (width > 10 && height > 10) {
      this.completeStair()
    }
    
    this.clearPreview()
    this.startPoint = null
  }

  /**
   * Complete stair drawing
   */
  private completeStair(): void {
    if (!this.previewRect || !this.startPoint || !this.stairType) {
      return
    }
    
    const width = Math.abs(this.previewRect.width())
    const height = Math.abs(this.previewRect.height())
    const x = this.previewRect.x()
    const y = this.previewRect.y()
    
    // Create stair data
    const stairData = this.convertToRawStairData(x, y, width, height)
    if (!stairData) {
      return
    }
    
    console.log('🪜 StairDrawHelper: Stair data created:', stairData)
    
    // Emit event
    this.eventBus.emit('stair-created', {
      stair: stairData,
      stairType: this.stairType,
      width,
      height
    })
  }

  /**
   * Get canvas position from mouse event
   */
  private getCanvasPosition(e: MouseEvent): Point {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) {
      return { x: 0, y: 0 }
    }
    
    // Convert từ stage coordinates sang floorPlanGroup coordinates
    const transform = this.drawGroup.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  /**
   * Convert to raw stair data format
   */
  private convertToRawStairData(x: number, y: number, width: number, height: number): any {
    if (!this.stairType) return null
    
    const stairData = {
      identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: this.stairType.name,
      type: 'stair',
      width: width / 100,  // Convert pixels to meters
      height: height / 100, // Convert pixels to meters
      x: x,  // FloorPlanGroup coordinates
      y: y,  // FloorPlanGroup coordinates
      transform: new THREE.Matrix4().setPosition(x, 0, y).toArray()
    }
    
    return stairData
  }

  /**
   * Clear preview shape
   */
  private clearPreview(): void {
    if (this.previewRect) {
      this.previewRect.destroy()
      this.previewRect = null
      this.mainLayer.batchDraw()
    }
  }
}

