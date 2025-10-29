# KIẾN TRÚC REFACTOR ĐỀ XUẤT

## Cấu trúc

```
BaseDrawHelper (abstract)
│
├── ClickToPlaceHelper
│   └── Dùng cho: Door, Stair
│
├── DragHelper
│   └── Dùng cho: Room (DRAG mode)
│
└── PointHelper
    └── Dùng cho: Room (POINT mode)
```

## BaseDrawHelper (Abstract)

```typescript
abstract class BaseDrawHelper {
  protected stage: Konva.Stage
  protected mainLayer: Konva.Layer
  protected drawGroup: Konva.Group
  protected eventBus: EventBus
  protected scale: number
  protected isEnabled: boolean = false
  
  // Common methods
  protected getCurrentMousePosition(): Point | null
  protected getCanvasPosition(e: MouseEvent): Point
  protected setupMouseListeners(): void
  protected removeMouseListeners(): void
  
  // Abstract methods
  abstract enable(config?: any): void
  abstract disable(): void
  abstract handleMouseDown(e): void
  abstract handleMouseMove(e): void
  abstract handleMouseUp?(e): void
}
```

## ClickToPlaceHelper

```typescript
class ClickToPlaceHelper extends BaseDrawHelper {
  private previewGroup: Konva.Group | null = null
  private config: any = null
  private imagePath?: string
  
  enable(config) {
    this.isEnabled = true
    this.config = config
    this.createPreview()  // Tạo preview ngay
    this.setupMouseListeners()
  }
  
  handleMouseDown(e) {
    if (!this.isEnabled) return
    
    const pos = this.getCanvasPosition(e.evt)
    this.placeElement(pos)
  }
  
  handleMouseMove(e) {
    if (!this.previewGroup) return
    
    const pos = this.getCanvasPosition(e.evt)
    this.updatePreviewPosition(pos)
  }
  
  // Implement riêng:
  // - createPreview()
  // - placeElement(pos)
  // - getEventName()
}

// Usage cho Door:
const doorHelper = new ClickToPlaceHelper(...)
doorHelper.enable({
  name: 'Single Door',
  width: 40,
  height: 8
})
doorHelper.onPlace = (pos) => emit('door-created', { ... })

// Usage cho Stair:
const stairHelper = new ClickToPlaceHelper(...)
stairHelper.enable({
  name: 'Cầu thang 1',
  imagePath: '/Icon/Stair_1.png',
  width: 100,
  height: 100
})
stairHelper.onPlace = (pos) => emit('stair-created', { ... })
```

## DragHelper

```typescript
class DragHelper extends BaseDrawHelper {
  private startPoint: Point | null = null
  private previewRect: Konva.Rect | null = null
  
  enable(config) {
    this.isEnabled = true
    this.config = config
    this.setupMouseListeners()
  }
  
  handleMouseDown(e) {
    if (!this.isEnabled) return
    
    const pos = this.getCanvasPosition(e.evt)
    this.startPoint = pos
    this.createPreviewRect(pos)
  }
  
  handleMouseMove(e) {
    if (!this.startPoint) return
    
    const pos = this.getCanvasPosition(e.evt)
    this.updatePreviewRect(this.startPoint, pos)
  }
  
  handleMouseUp(e) {
    if (!this.startPoint) return
    
    const pos = this.getCanvasPosition(e.evt)
    this.completeRectangle(this.startPoint, pos)
  }
  
  // Implement: createPreviewRect, updatePreviewRect, completeRectangle
}

// Usage:
const roomDragHelper = new DragHelper(...)
roomDragHelper.enable()
roomDragHelper.onComplete = (rect) => {
  emit('room-created', { mode: 'drag', polygon: [...], ... })
}
```

## PointHelper

```typescript
class PointHelper extends BaseDrawHelper {
  private points: Point[] = []
  private previewShape: Konva.Line | null = null
  private pointShapes: Konva.Circle[] = []
  
  enable(config) {
    this.isEnabled = true
    this.config = config
    this.clearPoints()
    this.setupMouseListeners()
    // Listen thêm dblclick
    this.stage.on('dblclick', this.handleDblClick.bind(this))
  }
  
  handleMouseDown(e) {
    const pos = this.getCanvasPosition(e.evt)
    this.addPoint(pos)
  }
  
  handleMouseMove(e) {
    const pos = this.getCanvasPosition(e.evt)
    this.updatePreviewLine(pos)
  }
  
  handleDblClick(e) {
    this.completePolygon()
  }
  
  // Implement: addPoint, updatePreviewLine, completePolygon
}

// Usage:
const roomPointHelper = new PointHelper(...)
roomPointHelper.enable()
roomPointHelper.onComplete = (polygon) => {
  emit('room-created', { mode: 'point', polygon, ... })
}
```

## Refactor RoomDrawHelper

```typescript
class RoomDrawHelper {
  private dragHelper: DragHelper
  private pointHelper: PointHelper
  
  constructor(...) {
    this.dragHelper = new DragHelper(stage, layer, drawGroup, eventBus, scale)
    this.pointHelper = new PointHelper(stage, layer, drawGroup, eventBus, scale)
    
    // Setup callbacks
    this.dragHelper.onComplete = (rect) => this.handleDragComplete(rect)
    this.pointHelper.onComplete = (polygon) => this.handlePointComplete(polygon)
  }
  
  enable(mode: DrawMode) {
    if (mode === DrawMode.DRAG) {
      this.pointHelper.disable()
      this.dragHelper.enable()
    } else if (mode === DrawMode.POINT) {
      this.dragHelper.disable()
      this.pointHelper.enable()
    }
  }
  
  disable() {
    this.dragHelper.disable()
    this.pointHelper.disable()
  }
  
  private handleDragComplete(rect) {
    const polygon = this.convertRectToPolygon(rect)
    this.emitRoomCreated(DrawMode.DRAG, polygon)
  }
  
  private handlePointComplete(polygon) {
    this.emitRoomCreated(DrawMode.POINT, polygon)
  }
}
```

## Ưu điểm

1. **Tách biệt responsibility**: Mỗi helper lo 1 mode
2. **Reusable**: ClickToPlaceHelper dùng cho Door, Stair, Window...
3. **Dễ test**: Test từng helper riêng
4. **Dễ maintain**: Logic rõ ràng, không phức tạp
5. **Dễ extend**: Thêm element mới chỉ cần gọi helper phù hợp

## Nhược điểm

1. **Nhiều class hơn**: 4 class thay vì 3
2. **Cần refactor hiện tại**: Mất thời gian migrate

## Kết luận

Architecture này tốt hơn vì:
- Tách biệt concerns rõ ràng
- Dễ maintain và extend
- Code cleaner

**KHUYẾN NGHỊ: Triển khai refactor này**

