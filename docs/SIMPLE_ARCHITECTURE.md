# ARCHITECTURE ĐỀ XUẤT - ĐƠN GIẢN & THỰC TẾ

## Nguyên tắc

**KISS - Keep It Simple, Stupid**

Chỉ refactor những gì thực sự cần, không over-engineer.

---

## CẤU TRÚC ĐỀ XUẤT

```
BaseDrawingHelper (abstract)
│
├── RoomDrawHelper (implements)
│   └── Handles: DRAG + POINT modes
│
└── PlaceableElementHelper (implements)
    └── Used by: Door, Stair, Window, Furniture...
```

---

## 1. BASE CLASS - Chỉ chứa common utilities

```typescript
// src/FloorPlan/presentation/drawing/BaseDrawingHelper.ts

import Konva from 'konva'
import { EventBus } from '../../core/EventBus'
import { Point } from '../../../types/RoomData'

/**
 * Base class chứa utilities chung
 * KHÔNG có drawing logic - chỉ utilities!
 */
export abstract class BaseDrawingHelper {
  protected stage: Konva.Stage
  protected layer: Konva.Layer
  protected drawGroup: Konva.Group
  protected eventBus: EventBus
  protected scale: number
  
  protected isEnabled: boolean = false

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage
    this.layer = layer
    this.drawGroup = drawGroup
    this.eventBus = eventBus
    this.scale = scale
  }

  // ========================================
  // COMMON UTILITIES - Chỉ utilities
  // ========================================

  protected getCurrentMousePosition(): Point | null {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) return null
    
    const transform = this.drawGroup.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  protected getCanvasPosition(e: MouseEvent): Point {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) return { x: 0, y: 0 }
    
    const transform = this.drawGroup.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  protected getStagePosition(): Point | null {
    const pointer = this.stage.getPointerPosition()
    if (!pointer) return null
    
    const transform = this.stage.getAbsoluteTransform().copy().invert()
    const localPos = transform.point(pointer)
    
    return { x: localPos.x, y: localPos.y }
  }

  protected setCursor(cursor: string): void {
    if (this.stage.container()) {
      this.stage.container().style.cursor = cursor
    }
  }

  protected restoreCursor(): void {
    this.setCursor('default')
  }

  protected stopEvent(e: Konva.KonvaEventObject<MouseEvent>): void {
    e.evt.stopPropagation()
    e.evt.preventDefault()
  }

  // ========================================
  // ABSTRACT - Mỗi helper implement
  // ========================================

  abstract enable(config?: any): void
  abstract disable(): void
  
  // Mouse events - implement riêng
  abstract handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void
  abstract handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void
  abstract handleMouseUp?(e: Konva.KonvaEventObject<MouseEvent>): void
  abstract handleDblClick?(e: Konva.KonvaEventObject<MouseEvent>): void
}
```

---

## 2. PLACEABLE ELEMENT HELPER - Đơn giản, dùng chung

```typescript
// src/FloorPlan/presentation/drawing/PlaceableElementHelper.ts

import { BaseDrawingHelper } from './BaseDrawingHelper'
import Konva from 'konva'

interface PlaceableConfig {
  name: string
  imagePath?: string
  width: number
  height: number
  previewColor?: string
  eventName: string
  createDataCallback: (pos: Point) => any
}

export class PlaceableElementHelper extends BaseDrawingHelper {
  private previewGroup: Konva.Group | null = null
  private config: PlaceableConfig | null = null

  enable(config: PlaceableConfig): void {
    this.isEnabled = true
    this.config = config
    
    this.createPreview()
    this.setCursor('crosshair')
    this.setupListeners()
  }

  disable(): void {
    this.isEnabled = false
    this.config = null
    this.clearPreview()
    this.restoreCursor()
    this.removeListeners()
  }

  private setupListeners(): void {
    this.stage.on('mousedown', this.handleMouseDown)
    this.stage.on('mousemove', this.handleMouseMove)
  }

  private removeListeners(): void {
    this.stage.off('mousedown', this.handleMouseDown)
    this.stage.off('mousemove', this.handleMouseMove)
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return
    
    this.stopEvent(e)
    const pos = this.getStagePosition()
    if (pos) this.placeElement(pos)
  }

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.previewGroup) return
    
    const pos = this.getStagePosition()
    if (pos) this.updatePreviewPosition(pos)
  }

  private placeElement(pos: Point): void {
    if (!this.config) return
    
    const elementData = this.config.createDataCallback(pos)
    
    this.eventBus.emit(this.config.eventName, {
      element: elementData,
      elementType: this.config
    })
  }

  private createPreview(): void {
    if (!this.config) return
    
    this.clearPreview()
    
    const currentPos = this.getCurrentMousePosition() || { x: 0, y: 0 }
    
    this.previewGroup = new Konva.Group({
      x: currentPos.x,
      y: currentPos.y,
      width: this.config.width,
      height: this.config.height,
      listening: false
    })
    
    // Add preview rect
    const rect = new Konva.Rect({
      x: 0,
      y: 0,
      width: this.config.width,
      height: this.config.height,
      fill: this.config.previewColor || 'rgba(239, 68, 68, 0.2)',
      stroke: '#dc2626',
      strokeWidth: 0.1,
      listening: false
    })
    
    this.previewGroup.add(rect)
    this.layer.add(this.previewGroup)
    this.layer.batchDraw()
  }

  private updatePreviewPosition(pos: Point): void {
    if (this.previewGroup) {
      this.previewGroup.position(pos)
      this.layer.batchDraw()
    }
  }

  private clearPreview(): void {
    if (this.previewGroup) {
      this.previewGroup.destroy()
      this.previewGroup = null
    }
  }
}
```

---

## 3. USAGE - Rất đơn giản

### FloorPlanViewer.ts

```typescript
class FloorPlanViewer {
  private placeableHelper: PlaceableElementHelper
  private roomDrawHelper: RoomDrawHelper // Giữ nguyên như cũ
  
  constructor(...) {
    this.placeableHelper = new PlaceableElementHelper(
      this.stage, this.mainLayer, this.floorPlanGroup,
      this.eventBus, this.scale
    )
    
    // Listen for element created events
    this.eventBus.on('door-created', this.handleDoorCreated)
    this.eventBus.on('stair-created', this.handleStairCreated)
    this.eventBus.on('window-created', this.handleWindowCreated)
  }
  
  // Door
  enableDoorDrawing(doorType?: any) {
    this.placeableHelper.enable({
      name: doorType.name,
      width: doorType.width,
      height: doorType.height,
      eventName: 'door-created',
      createDataCallback: (pos) => ({
        identifier: `door_${Date.now()}`,
        name: doorType.name,
        type: 'opening',
        x: pos.x,
        y: pos.y,
        dimensions: [doorType.width/100, 0.04, doorType.height/100],
        // ... more door data
      })
    })
  }
  
  // Stair
  enableStairDrawing(stairType?: any) {
    this.placeableHelper.enable({
      name: stairType.name,
      imagePath: stairType.imagePath,
      width: stairType.width,
      height: stairType.height,
      eventName: 'stair-created',
      createDataCallback: (pos) => ({
        identifier: `stair_${Date.now()}`,
        name: stairType.name,
        type: 'stair',
        x: pos.x,
        y: pos.y,
        imagePath: stairType.imagePath
      })
    })
  }
  
  // Window - dễ dàng thêm!
  enableWindowDrawing(windowType?: any) {
    this.placeableHelper.enable({
      name: windowType.name,
      width: windowType.width,
      height: windowType.height,
      eventName: 'window-created',
      createDataCallback: (pos) => ({
        // window data
      })
    })
  }
}
```

---

## SO SÁNH

| Tiêu chí | Architecture phức tạp | Architecture đơn giản |
|----------|----------------------|----------------------|
| Số class | 10+ class | 2 class |
| Code lines | ~2000+ | ~500 |
| Học curve | Cao | Thấp |
| Maintain | Phức tạp | Đơn giản |
| Extend | Dễ | Dễ |
| Overhead | Cao | Thấp |

---

## ƯU ĐIỂM

1. **Đơn giản**: Chỉ 1 class thay thế Door + Stair
2. **Rõ ràng**: Logic rõ, dễ hiểu
3. **Linh hoạt**: Callback cho phép custom data
4. **Tái sử dụng**: 1 helper cho tất cả placeable elements
5. **Dễ bảo trì**: Ít code hơn, logic ít

---

## KẾT LUẬN

**KISS Principle**:
- ✅ Không tách Strategy, Factory pattern
- ✅ Chỉ refactor code trùng lặp
- ✅ Giữ logic rõ ràng, dễ hiểu
- ✅ Dễ maintain và extend

**Đây là cách làm thực tế, không phải over-engineering.**

