import Konva from 'konva'
import { EventBus } from '../../core/EventBus'
import { Point } from '../../../types/RoomData'
import { ViewerConfig } from '../../constants/ViewerConfig'
import { Opening } from '../../domain/models/RoomElements'
import * as THREE from 'three'

export interface DoorType {
  name: string
  width: number  // pixels
  height: number // pixels
  thickness: number // pixels (sẽ bằng độ dày tường)
}

export interface CreatedDoorPayload {
  door: Opening
  doorType: DoorType
}

export class DoorDrawHelper {
  private stage: Konva.Stage
  private mainLayer: Konva.Layer
  private drawGroup: Konva.Group
  private eventBus: EventBus
  private scale: number

  // Drawing state
  private isEnabled: boolean = false
  private previewRect: Konva.Rect | null = null
  private previewArc: Konva.Arc | null = null
  private doorType: DoorType | null = null

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    console.log('🚪 DoorDrawHelper: Constructor called')
    console.log('🚪 Stage:', stage)
    console.log('🚪 MainLayer:', mainLayer)
    console.log('🚪 DrawGroup:', drawGroup)
    console.log('🚪 EventBus:', eventBus)
    console.log('🚪 Scale:', scale)
    
    this.stage = stage
    this.mainLayer = mainLayer
    this.drawGroup = drawGroup
    this.eventBus = eventBus
    this.scale = scale
    
    console.log('🚪 DoorDrawHelper: Constructor completed')
  }

  /**
   * Enable door drawing mode
   */
  enableDoorDrawing(doorType?: DoorType): void {
    console.log('🚪 DoorDrawHelper: Enabling door drawing with type:', doorType)
    console.log('🚪 Stage:', this.stage)
    console.log('🚪 MainLayer:', this.mainLayer)
    console.log('🚪 DrawGroup:', this.drawGroup)
    
    this.isEnabled = true
    this.doorType = doorType || {
      name: 'Standard Door',
      width: 40,  // 40 pixels = 0.4m (door width)
      height: 8,  // 8 pixels = 0.08m (door height)
      thickness: ViewerConfig.WALL.THICKNESS // Độ dày bằng tường
    }
    
    console.log('🚪 DoorDrawHelper: Door type set to:', this.doorType)
    
    // Create preview door immediately
    this.createPreviewDoor()
    
    // Move preview to current mouse position
    const currentPos = this.getCurrentMousePosition()
    if (currentPos) {
      console.log('🚪 DoorDrawHelper: Moving preview to current mouse position:', currentPos)
      this.updatePreviewPosition(currentPos)
    }
    
    // Setup mouse event listeners
    this.setupMouseListeners()
    
    console.log('🚪 DoorDrawHelper: Door drawing enabled')
  }

  /**
   * Disable door drawing mode
   */
  disableDoorDrawing(): void {
    console.log('🚪 DoorDrawHelper: Disabling door drawing')
    
    this.isEnabled = false
    this.doorType = null
    this.clearPreview()
    this.removeMouseListeners()
    
    console.log('🚪 DoorDrawHelper: Door drawing disabled')
  }

  /**
   * Setup mouse event listeners
   */
  private setupMouseListeners(): void {
    console.log('🚪 DoorDrawHelper: Setting up mouse listeners')
    console.log('🚪 Stage:', this.stage)
    console.log('🚪 DrawGroup:', this.drawGroup)
    
    // Listen for mouse move on stage to update preview position
    this.stage.on('mousemove', this.handleMouseMove.bind(this))
    
    // Listen for mouse down on stage to place door (not drawGroup)
    this.stage.on('mousedown', this.handleMouseDown.bind(this))
    
    console.log('🚪 DoorDrawHelper: Mouse listeners setup complete')
    console.log('🚪 Stage event listeners:', this.stage.eventListeners)
  }

  /**
   * Remove mouse event listeners
   */
  private removeMouseListeners(): void {
    this.stage.off('mousemove')
    this.stage.off('mousedown')
    
    console.log('🚪 DoorDrawHelper: Mouse listeners removed')
  }

  /**
   * Handle mouse down event
   */
  handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void {
    if (!this.isEnabled || !this.doorType) {
      console.log('🚪 DoorDrawHelper: Mouse down ignored - not enabled or no door type')
      return
    }
    
    console.log('🚪 DoorDrawHelper: Mouse down event received')
    
    e.evt.stopPropagation()
    e.evt.preventDefault()
    
    const pos = this.getCanvasPosition(e.evt)
    console.log('🚪 DoorDrawHelper: Mouse down at position:', pos)
    this.placeDoor(pos)
  }

  /**
   * Handle mouse move event
   */
  handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void {
    if (!this.isEnabled || !this.previewRect) {
      return
    }
    
    const pos = this.getCanvasPosition(e.evt)
    this.updatePreviewPosition(pos)
  }

  /**
   * Get current mouse position
   */
  private getCurrentMousePosition(): Point | null {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) return null
    
    const transform = this.stage.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  /**
   * Get canvas position from mouse event
   */
  private getCanvasPosition(e: MouseEvent): Point {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) {
      return { x: 0, y: 0 }
    }
    
    const transform = this.stage.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  /**
   * Create preview door that follows mouse
   */
  private createPreviewDoor(): void {
    console.log('🚪 DoorDrawHelper: Creating simple preview square')
    
    if (!this.doorType) {
      console.log('🚪 DoorDrawHelper: No door type, cannot create preview')
      return
    }
    
    // Clear existing preview
    this.clearPreview()
    
    console.log('🚪 DoorDrawHelper: Creating preview rectangle')
    console.log('🚪 Stage:', this.stage)
    console.log('🚪 MainLayer:', this.mainLayer)
    console.log('🚪 DrawGroup:', this.drawGroup)
    console.log('🚪 DrawGroup parent:', this.drawGroup?.getParent())
    
    // Tạo preview đơn giản - chỉ 1 ô vuông
    this.previewRect = new Konva.Rect({
      x: 100,  // Vị trí cố định để test
      y: 100,  // Vị trí cố định để test
      width: 50,  // Kích thước lớn hơn để dễ thấy
      height: 50, // Kích thước lớn hơn để dễ thấy
      fill: '#ff0000', // Màu đỏ để dễ thấy
      stroke: '#000000',
      strokeWidth: 5,
      listening: false,
      draggable: false,
      visible: true,
      opacity: 1.0, // Opacity 100%
      name: 'door-preview' // Thêm name để debug
    })
    
    console.log('🚪 DoorDrawHelper: Preview rectangle created:', this.previewRect)
    console.log('🚪 Preview rect attrs:', this.previewRect.getAttrs())
    
    // Thử add trực tiếp vào mainLayer thay vì drawGroup
    console.log('🚪 DoorDrawHelper: Adding directly to mainLayer')
    this.mainLayer.add(this.previewRect)
    
    // Đảm bảo preview shape ở trên cùng
    this.previewRect.zIndex(9999)
    
    // Force draw
    this.mainLayer.batchDraw()
    
    console.log('🚪 DoorDrawHelper: Simple preview square created and added to mainLayer')
    console.log('🚪 Preview rect attrs after add:', this.previewRect.getAttrs())
    console.log('🚪 MainLayer children count:', this.mainLayer.children.length)
    console.log('🚪 MainLayer children:', this.mainLayer.children.map(child => child.getClassName()))
    
    // Kiểm tra xem shape có thực sự được render không
    setTimeout(() => {
      console.log('🚪 DoorDrawHelper: After 1 second - checking if preview is visible')
      console.log('🚪 Preview rect visible:', this.previewRect?.visible())
      console.log('🚪 Preview rect opacity:', this.previewRect?.opacity())
      console.log('🚪 Preview rect position:', this.previewRect?.position())
      console.log('🚪 Preview rect size:', this.previewRect?.size())
    }, 1000)
  }

  /**
   * Update preview door position
   */
  private updatePreviewPosition(pos: Point): void {
    if (this.previewRect) {
      this.previewRect.position(pos)
    }
    
    // Không cần batchDraw() - Konva sẽ tự động render khi position thay đổi
  }

  /**
   * Place door at clicked position
   */
  private placeDoor(pos: Point): void {
    if (!this.doorType) {
      console.log('🚪 DoorDrawHelper: No door type, cannot place door')
      return
    }
    
    console.log('🚪 DoorDrawHelper: Placing door at position:', pos)
    
    // Create door data
    const doorData = this.convertToRawDoorData(pos)
    if (!doorData) {
      console.log('🚪 DoorDrawHelper: Failed to create door data')
      return
    }
    
    console.log('🚪 DoorDrawHelper: Door data created:', {
      ...doorData,
      source: 'USER_DRAWING' // Đánh dấu để phân biệt
    })
    
    // Create Opening instance (door = opening)
    const door = new Opening(doorData)
    console.log('🚪 DoorDrawHelper: Opening instance created:', door)
    
    // Emit event
    this.eventBus.emit('door-created', {
      door,
      doorType: this.doorType
    })
    
    console.log('🚪 DoorDrawHelper: Door placed successfully and event emitted')
  }

  /**
   * Convert position to raw door data format
   */
  private convertToRawDoorData(pos: Point): any {
    if (!this.doorType) return null
    
    // Create door rectangle at position
    const doorRect = {
      x: pos.x,
      y: pos.y,
      width: this.doorType.width,
      height: this.doorType.height,
      thickness: this.doorType.thickness
    }
    
    return {
      identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // ✅ Sửa thành identifier
      name: this.doorType.name,
      type: 'door',
      dimensions: [
        doorRect.width / 100,  // Convert pixels to meters
        doorRect.thickness / 100, // Convert pixels to meters  
        doorRect.height / 100   // Convert pixels to meters
      ],
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y),
      category: {
        door: {
          isOpen: false,
          swingAngle: 0
        }
      },
      story: 0,
      parentIdentifier: null
    }
  }

  /**
   * Clear preview shape
   */
  private clearPreview(): void {
    if (this.previewRect) {
      this.previewRect.destroy()
      this.previewRect = null
    }
    // Không cần batchDraw() - Konva sẽ tự động render khi destroy
  }
}
