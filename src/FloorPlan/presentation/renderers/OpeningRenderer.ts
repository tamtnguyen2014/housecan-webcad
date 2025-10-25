import Konva from 'konva'
import { ViewerConfig } from '../../constants/ViewerConfig'
import { MathUtils } from '../../utils/MathUtils'
import { Opening } from '../../domain/models/RoomElements'
import { BaseRenderer } from './BaseRenderer'
import { EventBus } from '../../core/EventBus'

export class OpeningRenderer extends BaseRenderer<any> {
  private isFixedDepth: boolean
  protected transformer: Konva.Transformer | null = null
  protected selectedIds: Set<string> = new Set()

  constructor(data: any[], group: Konva.Group, eventBus: EventBus, scale: number) {
    super(data, group, eventBus, scale)
    this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
  }

  /**
   * Vẽ tất cả openings
   */
  drawAll(): void {
    console.log('🚪 OpeningRenderer: drawAll() called with', this.data.length, 'openings')
    this.data.forEach((opening) => {
      // Tạm thời skip door từ JSON file để debug
      if (opening.id && opening.id.includes('88FAA8E7')) {
        console.log('🚪 Skipping door from JSON file:', opening.id)
        return
      }
      // Opening Rect
      const transformData = MathUtils.extractTransformData(opening.transform.elements || opening.transform)
      const rotation = transformData.rotation
      const width = Math.max(opening.width * 100 / this.scale, 10)  // ✅ Tối thiểu 10 pixels
      const depth = !this.isFixedDepth
        ? Math.max(opening.thickness * 100 / this.scale, ViewerConfig.WALL.THICKNESS / this.scale)
        : Math.max(ViewerConfig.WALL.THICKNESS / this.scale, 2)  // ✅ Tối thiểu 2 pixels
      
      // Giới hạn kích thước door để phù hợp với phòng
      const maxWidth = 50  // Tối đa 50 pixels
      const maxDepth = 8   // Tối đa 8 pixels
      
      const finalWidth = Math.min(width, maxWidth)
      const finalDepth = Math.min(depth, maxDepth)
      
      console.log('🚪 OpeningRenderer: Drawing opening with:', {
        id: opening.id,
        originalWidth: opening.width,
        originalThickness: opening.thickness,
        calculatedWidth: width,
        calculatedDepth: depth,
        finalWidth: finalWidth,
        finalDepth: finalDepth,
        transformData: transformData,
        rotation: rotation,
        source: 'JSON_FILE' // Đánh dấu để phân biệt
      })
      
      // Tạo group cho door (rect + arc)
      const doorGroup = new Konva.Group({
        x: transformData.posX,
        y: transformData.posZ,
        rotation: rotation,
        offsetX: finalWidth / 2,
        offsetY: finalDepth / 2,
        listening: true,
        draggable: true,  // ✅ Cho phép drag
        name: `opening-${opening.id}`,
        id: opening.id
      })
      
      // Tạo rectangle (khung cửa) - hình chữ nhật dài, độ dày = độ dày tường
      const rect = new Konva.Rect({
        x: -finalWidth / 2,  // Offset để center trong group
        y: -finalDepth / 2,  // Offset để center trong group
        width: finalWidth/20,    // Chiều dài cửa (giới hạn)
        height: finalDepth/20,   // Độ dày = độ dày tường (giới hạn)
        fill: undefined,      // Không có màu nền
        stroke: '#9ca3af', // Chỉ có viền
        strokeWidth: 0.02,   // Độ dày viền
        listening: true, // ✅ Cho phép click
      })
      
      // Tạo arc (cánh cửa) - cung tròn có bán kính = chiều dài rect
      const arc = new Konva.Arc({
        x: -finalWidth / 2 + 0.02,   // Cùng vị trí với rect
        y: -depth / 2 + finalDepth/20,   // Cùng vị trí với rect
        innerRadius: 0,
        outerRadius: width/20 - 0.02,  // Bán kính = chiều dài cửa
        angle: 30,  // 30 độ swing
        fill: undefined,
        stroke: '#9ca3af',
        strokeWidth: 0.02,
        listening: true, // ✅ Cho phép click
      })
      
      // Thêm rect, tail và arc vào group
      doorGroup.add(rect)
      doorGroup.add(arc)
      
      // Add event listeners to group
      doorGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => this.handleClick(e, opening))
      doorGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragStart(e, opening))
      doorGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragMove(e))
      doorGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragEnd(e))
      
      // Thêm doorGroup vào konvaGroup
      this.konvaGroup.add(doorGroup)
      
      // Opening Lines
      // const doorGap = new Konva.Line({
      //   points: [door.tartX, door.startY, door.endX, door.endY],
      //   // stroke: ViewerConfig.COLORS.DOOR,
      //   fill: '#e5e7eb', // Same as background
      //   stroke: '#e5e7eb',
      //   strokeWidth: ViewerConfig.WALL.THICKNESS + 2,
      //   lineCap: 'square',
      //   lineJoin: 'square',
      // })

      // this.konvaGroup.add(doorGap)

    //   // Vẽ cung mở cửa
    //   const doorArc = new Konva.Arc({
    //     x: transformData.posX,
    //     y: transformData.posZ,
    //     innerRadius: 0,
    //     outerRadius: width,
    //     angle: 30,
    //     fill: 'transparent',
    //     stroke: '#9ca3af',
    //     strokeWidth: 1.5,
    //     rotation: rotation,
    //     offsetX: width / 2,
    //     listening: false, // Arc không cần interaction
    //     name: `opening-arc-${opening.id}`,
    //     id: `${opening.id}-arc`
    //   })
    //   this.konvaGroup.add(doorArc)
      
      console.log('opening: ', opening)
      // if (originalData.category.opening.isOpen) {
      //   const openingArc = new Konva.Arc({
      //     x: opening.centerX,
      //     y: opening.centerY,
      //     innerRadius: 0,
      //     outerRadius: opening.width * 0.8,
      //     angle: 90,
      //     fill: 'transparent',
      //     stroke: '#39a5e9',
      //     strokeWidth: 1.5,
      //     rotation: door.rotation,
      //     dash: [4, 4],
      //   })

      //   this.konvaGroup.add(openingArc)
      // }
    })
  }

  /**
   * Handle click event to show/hide selection box
   */
  public handleClick(e: Konva.KonvaEventObject<MouseEvent>, opening: any): void {
    console.log('🚪 Door clicked:', opening.id)
    e.cancelBubble = true
    
    const { id } = opening
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection()
      }
    }

    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id)
      console.log('=== DOOR DESELECTED ===')
      console.log(`Door "${opening.name}" (ID: ${id}) đã được hủy chọn`)
    } else {
      this.selectedIds.add(id)
      console.log('=== DOOR SELECTED ===')
      console.log(`Door "${opening.name}" (ID: ${id}) đã được chọn`)
    }
    
    this._updateTransformer()
    this.konvaGroup.getLayer()?.batchDraw()
  }

  /**
   * Handle drag start
   */
  public handleDragStart(e: Konva.KonvaEventObject<DragEvent>, opening: any): void {
    // Có thể thêm logic khi bắt đầu drag
  }

  /**
   * Handle drag move
   */
  public handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    // Có thể thêm logic khi đang drag
  }

  /**
   * Handle drag end
   */
  public handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    // Có thể thêm logic khi kết thúc drag
  }

  /**
   * Clear all selections
   */
  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear()
      this._updateTransformer()
    }
  }

  /**
   * Update transformer based on current selection
   */
  private _updateTransformer(): void {
    this._destroyTransformer()
    // Only show transformer when exactly ONE door is selected
    if (this.selectedIds.size === 1) {
      const doorId = this.selectedIds.values().next().value
      const doorGroup = this.konvaGroup.findOne(`#${doorId}`)
      console.log('doorGroup: ', doorGroup)
      if (doorGroup) {
        this.transformer = new Konva.Transformer({
          nodes: [doorGroup],
          keepRatio: false,
          borderDash: [3, 3], // Nét đứt như RoomRenderer
          rotateEnabled: false,
          centeredScaling: false,
          enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right']
        })
        this.konvaGroup.getLayer()?.add(this.transformer)
      }
    }
  }

  /**
   * Destroy current transformer
   */
  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy()
      this.transformer = null
    }
  }

  protected getType(): string {
    return 'opening'
  }
}