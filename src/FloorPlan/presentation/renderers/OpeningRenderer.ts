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
    // console.log('🚪 OpeningRenderer: drawAll() called with', this.data.length, 'openings')
    
    // Clear existing doors trước khi render mới
    this.konvaGroup.destroyChildren()
    
    // Không cần background toàn màn hình
    
    this.data.forEach((opening) => {
      // Debug: Render all doors (both JSON and USER_DRAWING)
      
      // Extract position from transform matrix
      const transformData = MathUtils.extractTransformData(opening.transform.elements || opening.transform)
      
      // console.log('🚪 OpeningRenderer: Drawing opening with:', {
      //   id: opening.id,
      //   hasXY: !!(opening.x !== undefined && opening.y !== undefined),
      //   x: opening.x,
      //   y: opening.y,
      //   dimensions: opening.dimensions,
      //   _rawDimensions: opening._rawDimensions,
      //   transformData: transformData,
      //   source: (opening.x !== undefined && opening.y !== undefined) ? 'USER_DRAWING' : 'JSON_FILE'
      // })
      
      let doorGroup: Konva.Group
      
      // ✅ Door từ user drawing (có x, y properties)
      if (opening.x !== undefined && opening.y !== undefined) {
        console.log('🚪 Drawing door from mouse coordinates:', {
          center: { x: opening.x, y: opening.y },
          source: 'USER_DRAWING'
        })
        
        // Tạo group cho door từ mouse coordinates
        // floorPlanGroup có scaleX=100, scaleY=-100 (xem FloorPlanViewer.ts:163-167)
        // Vì opening.x và opening.y là stage local coordinates
        // Cần divide cho 100 để offset scale effect
        // Và đảo dấu Y vì scaleY âm (scaleY = -this.scale = -100)
        doorGroup = new Konva.Group({
          x: opening.x / 100 - 0.5, // Divide 100 để offset scaleX từ METERS_TO_PIXELS (FloorPlanViewer.ts:20)
          y: -opening.y / 100, // Divide 100 và đảo dấu để offset scaleY=-100 (FloorPlanViewer.ts:166)
          rotation: 0,
          listening: true,
          draggable: true,
          name: `opening-${opening.id}`,
          id: opening.id
        })
      } else {
        // ✅ Door từ JSON file (sử dụng transform)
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
        
        
        
        // Tạo group cho door từ transform
        doorGroup = new Konva.Group({
          x: transformData.posX,
          y: transformData.posZ,
          rotation: rotation,
          offsetX: finalWidth / 2,
          offsetY: finalDepth / 2,
          listening: true,
          draggable: true,
          name: `opening-${opening.id}`,
          id: opening.id
        })
      }
      
      // Tính toán dimensions cho rectangle và arc
      let rectWidth: number, rectHeight: number
      rectWidth = 10  // Default width
      rectHeight = 2  // Default height
      // if (opening.x !== undefined && opening.y !== undefined) {
        
      // } else {
      //   // ✅ Door từ JSON - tính toán lại dimensions
      //   const width = Math.max(opening.width * 100 / this.scale, 10)
      //   const depth = !this.isFixedDepth
      //     ? Math.max(opening.thickness * 100 / this.scale, ViewerConfig.WALL.THICKNESS / this.scale)
      //     : Math.max(ViewerConfig.WALL.THICKNESS / this.scale, 2)
        
      //   const maxWidth = 50
      //   const maxDepth = 8
        
      //   rectWidth = Math.min(width, maxWidth)
      //   rectHeight = Math.min(depth, maxDepth)
      // }
      // console.log('🚪 Dimensions calculated:', {
      //   rectWidth: rectWidth,
      //   rectHeight: rectHeight,
      //   source: (opening.x !== undefined && opening.y !== undefined) ? 'USER_DRAWING' : 'JSON_FILE',
      //   _rawDimensions: opening._rawDimensions
      // })
      
      // Set offsetX và offsetY cho doorGroup nếu là user-drawn door
      if (opening.x !== undefined && opening.y !== undefined) {
        // doorGroup.offsetX(rectWidth / 2)
        // doorGroup.offsetY(rectHeight / 2)
        
        // console.log('🚪 Door position debug:', {
        //   openingXY: { x: opening.x, y: opening.y },
        //   doorGroupXY: { x: doorGroup.x(), y: doorGroup.y() },
        //   rectSize: { width: rectWidth, height: rectHeight }
        // })
      }
      
      // Tạo rectangle (khung cửa) - hình chữ nhật dài, độ dày = độ dày tường
      const rect = new Konva.Rect({
        x: 0,
        y: 0,
        width: rectWidth/20,    // Chiều dài cửa
        height: rectHeight/20,   // Độ dày = độ dày tường
        fill: 'rgba(255, 0, 0, 0.2)',      // Không có màu nền
        stroke: '#9ca3af', // Chỉ có viền
        strokeWidth: 0.02,   // Độ dày viền
        listening: true, // ✅ Cho phép click
      })
      
      // Tạo arc (cánh cửa) - cung tròn có bán kính = chiều dài rect
      const arc = new Konva.Arc({
        x: 0.02,   // Cùng vị trí với rect
        y: rectHeight/20,   // Cùng vị trí với rect   // Center trong group
        innerRadius: 0,
        outerRadius: rectWidth / 20 - 0.02 ,  // Bán kính = chiều dài cửa / 20
        angle: 30,  // 30 độ swing
        fill: undefined,
        stroke: '#9ca3af',
        strokeWidth: 0.02,
        listening: true, // ✅ Cho phép click
      })     
      
      

      doorGroup.add(rect)
      doorGroup.add(arc)
      
      // Debug log để kiểm tra door properties
      // console.log('🚪 Door group created:', {
      //   id: opening.id,
      //   position: { x: doorGroup.x(), y: doorGroup.y() },
      //   size: { width: rectWidth, height: rectHeight },
      //   visible: doorGroup.visible(),
      //   opacity: doorGroup.opacity(),
      //   scale: { x: doorGroup.scaleX(), y: doorGroup.scaleY() }
      // })
      
      // Add event listeners to group
      doorGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => this.handleClick(e, opening))
      doorGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragStart(e, opening))
      doorGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragMove(e))
      doorGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => this.handleDragEnd(e))
      
      // Thêm doorGroup vào konvaGroup
      this.konvaGroup.add(doorGroup)
      
      // console.log('🚪 Door added to layer:', {
      //   id: opening.id,
      //   source: (opening.x !== undefined && opening.y !== undefined) ? 'USER_DRAWING' : 'JSON_FILE',
      //   layerChildrenCount: this.konvaGroup.children.length
      // })
      
    })
  }

  /**
   * Handle click event to show/hide selection box
   */
  public handleClick(e: Konva.KonvaEventObject<MouseEvent>, opening: any): void {
    // console.log('🚪 Door clicked:', opening.id)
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
      // console.log('=== DOOR DESELECTED ===')
      // console.log(`Door "${opening.name}" (ID: ${id}) đã được hủy chọn`)
    } else {
      this.selectedIds.add(id)
      // console.log('=== DOOR SELECTED ===')
      // console.log(`Door "${opening.name}" (ID: ${id}) đã được chọn`)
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
      // console.log('doorGroup: ', doorGroup)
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