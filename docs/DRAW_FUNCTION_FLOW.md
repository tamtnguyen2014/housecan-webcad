# Flow Của Draw Function - Room Drawing Feature

## 📋 Tổng Quan

Flow này mô tả cách hoạt động của feature vẽ room mới với 2 modes: **Drag Mode** và **Point Mode**.

---

## 🔄 Flow Diagram Tổng Quan

```
1. User click "Create New Room"
   ↓
2. UI hiển thị menu chọn mode (Drag/Point)
   ↓
3. User chọn mode → enableRoomDrawing(mode)
   ↓
4. RoomDrawHelper được khởi tạo và enable
   ↓
5. Event listeners được thêm vào stage
   ↓
6. User bắt đầu vẽ (drag hoặc click points)
   ↓
7. Real-time preview được hiển thị
   ↓
8. User hoàn thành vẽ
   ↓
9. Polygon được convert thành rawRoomData
   ↓
10. Event 'room-drawn' được emit
    ↓
11. FloorPlanViewer nhận event → emit 'room-created'
    ↓
12. 2D.vue nhận event → handleRoomCreated()
    ↓
13. Tạo Room instance từ rawRoomData
    ↓
14. Add room vào floorPlan.rooms
    ↓
15. Update viewer và render room mới
    ↓
16. Disable drawing mode
```

---

## 🎯 Chi Tiết Từng Mode

### **Mode 1: Drag Mode (Kéo Thả)**

#### **Flow Drag Mode:**
```
User chọn "🖱️ Vẽ Kéo Thả (Polygon)"
    ↓
enableDragMode() → viewer.enableRoomDrawing(DrawMode.DRAG)
    ↓
RoomDrawHelper.enable(DrawMode.DRAG)
    ↓
Event listeners: mousedown, mousemove, mouseup, dblclick
    ↓
User mousedown → handleMouseDown()
    ↓
startDragMode(pos) → Tạo Konva.Rect preview
    ↓
User mousemove → handleMouseMove()
    ↓
updateDragPreview(pos) → Cập nhật rectangle size
    ↓
User mouseup → handleMouseUp()
    ↓
completeDragMode() → Convert rectangle thành 4-point polygon
    ↓
completeDrawing(polygon) → Convert thành rawRoomData
    ↓
Emit 'room-drawn' event
```

#### **Code Flow Drag Mode:**
```typescript
// 1. User chọn drag mode
const enableDragMode = () => {
  state.drawMode = 'drag'
  state.isDrawingRoom = true
  viewer.enableRoomDrawing(DrawMode.DRAG)
}

// 2. FloorPlanViewer enable drawing
public enableRoomDrawing(mode: DrawMode) {
  this.roomDrawHelper = new RoomDrawHelper(...)
  this.roomDrawHelper.enable(mode)
}

// 3. RoomDrawHelper handle events
private handleMouseDown = (e) => {
  if (this.currentMode === DrawMode.DRAG) {
    this.startDragMode(pos) // Tạo rectangle preview
  }
}

private handleMouseMove = (e) => {
  if (this.currentMode === DrawMode.DRAG && this.isDrawing) {
    this.updateDragPreview(pos) // Cập nhật rectangle
  }
}

private handleMouseUp = () => {
  if (this.currentMode === DrawMode.DRAG && this.isDrawing) {
    this.completeDragMode() // Convert thành polygon
  }
}

// 4. Convert rectangle thành polygon
private completeDragMode(): void {
  const rect = this.previewShape
  const polygon: Point[] = [
    { x: rect.x(), y: rect.y() },
    { x: rect.x() + rect.width(), y: rect.y() },
    { x: rect.x() + rect.width(), y: rect.y() + rect.height() },
    { x: rect.x(), y: rect.y() + rect.height() }
  ]
  this.completeDrawing(polygon)
}
```

---

### **Mode 2: Point Mode (Chấm Điểm)**

#### **Flow Point Mode:**
```
User chọn "📍 Vẽ Chấm Điểm (Polygon)"
    ↓
enablePointMode() → viewer.enableRoomDrawing(DrawMode.POINT)
    ↓
RoomDrawHelper.enable(DrawMode.POINT)
    ↓
Event listeners: mousedown, mousemove, mouseup, dblclick
    ↓
User click → handleMouseDown()
    ↓
addPoint(pos) → Thêm point + tạo preview line
    ↓
User mousemove → handleMouseMove()
    ↓
updatePointPreview(pos) → Cập nhật line preview
    ↓
User double-click → handleDblClick()
    ↓
completePointMode() → Hoàn thành polygon
    ↓
completeDrawing(polygon) → Convert thành rawRoomData
    ↓
Emit 'room-drawn' event
```

#### **Code Flow Point Mode:**
```typescript
// 1. User chọn point mode
const enablePointMode = () => {
  state.drawMode = 'point'
  state.isDrawingRoom = true
  viewer.enableRoomDrawing(DrawMode.POINT)
}

// 2. RoomDrawHelper handle events
private handleMouseDown = (e) => {
  if (this.currentMode === DrawMode.POINT) {
    this.addPoint(pos) // Thêm point + preview line
  }
}

private handleMouseMove = (e) => {
  if (this.currentMode === DrawMode.POINT && this.points.length > 0) {
    this.updatePointPreview(pos) // Cập nhật line preview
  }
}

private handleDblClick = () => {
  if (this.currentMode === DrawMode.POINT && this.points.length >= 3) {
    this.completePointMode() // Hoàn thành polygon
  }
}

// 3. Add point và tạo preview
private addPoint(pos: Point): void {
  this.points.push(pos)
  
  // Tạo point visual indicator
  const pointShape = new Konva.Circle({
    x: pos.x, y: pos.y,
    radius: this.config.pointRadius / this.scale,
    fill: this.config.pointColor,
    // ...
  })
  
  this.pointShapes.push(pointShape)
  this.drawGroup.add(pointShape)
  
  // Update preview polygon
  this.updatePointPreview(pos)
}

// 4. Hoàn thành point mode
private completePointMode(): void {
  if (this.points.length < 3) return
  this.completeDrawing(this.points)
}
```

---

## 🔧 Common Flow (Sau Khi Có Polygon)

### **Convert Polygon → Room Instance:**

```typescript
// 1. Complete drawing
private completeDrawing(polygon: Point[]): void {
  const rawRoomData = this.convertToRawRoomData(polygon)
  
  const payload: CreatedRoomPayload = {
    mode: this.currentMode,
    polygon,
    rawRoomData
  }
  
  this.eventBus.emit('room-drawn', payload)
}

// 2. Convert polygon thành rawRoomData
private convertToRawRoomData(polygon: Point[]): any {
  // Tính center của polygon
  const centerX = polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length
  const centerY = polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length

  // Tạo transform matrix
  const transform = new THREE.Matrix4()
  transform.setPosition(centerX, 0, centerY)
  const transformArray = new Array(16)
  transform.toArray(transformArray)

  // Tạo walls từ polygon
  const walls = this.createWallsFromPolygon(polygon)

  return {
    identifier: `room_${Date.now()}`,
    category: { room: {} },
    story: 'default',
    parentIdentifier: null,
    transform: transformArray,
    floors: [{
      identifier: `floor_${Date.now()}`,
      category: { floor: {} },
      story: 'default',
      parentIdentifier: `room_${Date.now()}`,
      transform: transformArray,
      dimensions: [0, 0, 0],
      polygonCorners: polygon.map(p => [p.x, 0, p.y])
    }],
    walls: walls
  }
}

// 3. Tạo walls từ polygon edges
private createWallsFromPolygon(polygon: Point[]): any[] {
  const walls = []
  
  for (let i = 0; i < polygon.length; i++) {
    const start = polygon[i]
    const end = polygon[(i + 1) % polygon.length]
    
    // Tính wall center, length, angle
    const centerX = (start.x + end.x) / 2
    const centerY = (start.y + end.y) / 2
    const length = Math.sqrt((end.x - start.x) ** 2 + (end.y - start.y) ** 2)
    const angle = Math.atan2(end.y - start.y, end.x - start.x)
    
    // Tạo wall transform
    const wallTransform = new THREE.Matrix4()
    wallTransform.setPosition(centerX, 0, centerY)
    wallTransform.makeRotationY(angle)
    
    walls.push({
      identifier: `wall_${Date.now()}_${i}`,
      category: { wall: {} },
      story: 'default',
      parentIdentifier: `room_${Date.now()}`,
      transform: wallTransformArray,
      dimensions: [length, 3000, 200] // [length, height, thickness]
    })
  }
  
  return walls
}
```

---

## 🎨 Event Flow

### **Event Chain:**
```
RoomDrawHelper → FloorPlanViewer → 2D.vue
```

#### **1. RoomDrawHelper emit:**
```typescript
this.eventBus.emit('room-drawn', payload)
```

#### **2. FloorPlanViewer nhận và forward:**
```typescript
private handleRoomDrawn(payload: CreatedRoomPayload): void {
  console.log('FloorPlanViewer: Room drawn', payload)
  this.eventBus.emit('room-created', payload) // Forward event
}
```

#### **3. 2D.vue nhận và xử lý:**
```typescript
const handleRoomCreated = (payload) => {
  console.log('Room created:', payload)
  
  if (state.floorPlan && viewer) {
    // Tạo Room instance từ rawRoomData
    const newRoom = new Room(payload.rawRoomData)
    
    // Add vào floor plan
    state.floorPlan.rooms.push(newRoom)
    
    // Update viewer
    const flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
    viewer.updateData(flattenedData)
    viewer.render(true)
  }
  
  // Auto disable after completion
  disableDrawMode()
}
```

---

## 🎯 Visual Flow

### **Drag Mode Visual:**
```
User mousedown → Rectangle preview xuất hiện (màu xanh lá)
User mousemove → Rectangle size thay đổi theo mouse
User mouseup → Rectangle biến mất, polygon được tạo
Room mới xuất hiện (màu xanh nhạt)
```

### **Point Mode Visual:**
```
User click → Điểm đỏ xuất hiện
User mousemove → Line preview từ điểm cuối đến mouse
User click → Điểm đỏ mới + line preview cập nhật
User double-click → Tất cả preview biến mất, polygon được tạo
Room mới xuất hiện (màu xanh nhạt)
```

---

## 🔧 State Management Flow

### **UI State Changes:**
```typescript
// Khi bắt đầu vẽ
state.drawMode = 'drag' | 'point'
state.isDrawingRoom = true
state.currentPoints = 0

// Khi hoàn thành
state.drawMode = 'none'
state.isDrawingRoom = false
state.currentPoints = 0
```

### **RoomDrawHelper State:**
```typescript
// Drawing state
private currentMode: DrawMode = DrawMode.NONE
private isDrawing: boolean = false
private startPoint: Point | null = null
private points: Point[] = []
private previewShape: Konva.Shape | null = null
private pointShapes: Konva.Circle[] = []
```

---

## ⚠️ Event Handling

### **Event Prevention:**
```typescript
private handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
  // Stop event propagation và prevent default
  e.evt.stopPropagation()
  e.evt.preventDefault()
  // ...
}
```

### **Stage Dragging Control:**
```typescript
// Disable stage dragging khi vẽ
if (this.stage) {
  this.stage.draggable(false)
}

// Re-enable sau khi vẽ xong
if (this.stage) {
  this.stage.draggable(true)
}
```

---

## 🎯 Tóm Tắt Flow

**Draw Function Flow:**

1. **UI Trigger**: User click "Create New Room" → chọn mode
2. **Initialization**: RoomDrawHelper được khởi tạo và enable
3. **Event Handling**: Mouse events được capture và xử lý
4. **Visual Feedback**: Real-time preview (rectangle hoặc points + lines)
5. **Polygon Creation**: Convert user input thành polygon
6. **Data Conversion**: Polygon → rawRoomData → Room instance
7. **Integration**: Add room vào FloorPlan và update viewer
8. **Cleanup**: Disable drawing mode và clear state

**Đây là flow hoàn chỉnh của draw function mới!** 🎯

