# Room Drawing Flow - Current Implementation

## Overview
Flow vẽ phòng hiện tại sử dụng `DragDrawingHelper` để vẽ rectangle bằng cách kéo thả chuột.

## Complete Flow Diagram

```
USER DRAG TO DRAW ROOM (DragDrawingHelper)
├─ 1. enableRoomDrawing(mode=DRAG, roomType)
│  └─ FloorPlanViewer.ts:746
│     └─ Khởi tạo DragDrawingHelper với:
│        - stage, mainLayer, floorPlanGroup (scaleX=100, scaleY=-100)
│        - eventBus, scale=100
│     └─ enable(createDragRoomConfig(roomType))
│
├─ 2. handleMouseDown (event)
│  └─ DragDrawingHelper.ts:51
│     └─ getCanvasPosition(e.evt) → Point {x, y} (local coords trong floorPlanGroup)
│     └─ createPreviewRect(pos)
│        └─ Konva.Rect trong floorPlanGroup (preview hiển thị ngay)
│
├─ 3. handleMouseMove (event)
│  └─ DragDrawingHelper.ts:60
│     └─ getCanvasPosition(e.evt) → currentPos
│     └─ updatePreviewRect(startPos, currentPos) → resize preview
│
├─ 4. handleMouseUp (event)
│  └─ DragDrawingHelper.ts:67
│     └─ completeRectangle(startPos, currentPos)
│        └─ rectData = { x, y, width, height }
│        └─ config.createDataCallback(rectData)
│           └─ createDragRoomConfig callback:
│              └─ RoomDrawHelper.ts:30
│                 ├─ Convert rect → polygon [4 corners]
│                 ├─ convertToRawRoomData(polygon, roomType)
│                 │  ├─ transform = [identity matrix at origin (0,0,0)]
│                 │  ├─ createWallsFromPolygon(polygon)
│                 │  └─ rawRoomData = { identifier, name, transform, walls, floors }
│                 └─ return { mode, polygon, rawRoomData }
│        └─ eventBus.emit('room-drawn', { element: {...} })
│
├─ 5. handleRoomDrawn(payload)
│  └─ FloorPlanViewer.ts:1242
│     └─ eventBus.emit('room-created', payload) → 2D.vue xử lý
│
├─ 6. render(isUpdate)
│  └─ FloorPlanViewer.ts:336
│     └─ roomRenderer = new RoomRenderer(rooms, groups.rooms, eventBus, scale)
│     └─ roomRenderer.drawAll()
│
└─ 7. drawSingleRoom(room)
   └─ RoomRenderer.ts:135
      └─ _applyTransform(room.polygon, room.transform)
         └─ RoomRenderer.ts:323
            ├─ extractTransformData(transform) → { rotation, posX, posZ }
            └─ Apply rotation + translation lên từng điểm
               └─ rotatedX + posX, rotatedY + posZ
      └─ Konva.Line với transformPoints
      └─ drawRoomWalls(room, containerGroup)
      └─ Konva.Text label
      └─ Add containerGroup vào groups.rooms
```

## Key Components

### 1. Coordinate Systems

**floorPlanGroup** (Line 173-177 in FloorPlanViewer.ts):
```typescript
this.floorPlanGroup = new Konva.Group({
  scaleX: this.scale,      // 100
  scaleY: -this.scale,     // -100 (invert Y-axis)
})
```

**getCanvasPosition** (BaseDrawingHelper.ts:54):
```typescript
protected getCanvasPosition(e: MouseEvent): Point {
  const pointer = this.stage.getPointerPosition()
  const transform = this.drawGroup.getAbsoluteTransform().copy().invert()
  const localPos = transform.point(pointer)
  return { x: localPos.x, y: localPos.y }
}
```
- `floorPlanGroup` có `scaleY: -100` → Y-axis bị invert
- `getCanvasPosition` invert transform → return local coords trong floorPlanGroup
- Preview hiển thị trong floorPlanGroup → đúng vị trí

### 2. Room Data Creation

**convertToRawRoomData** (RoomDrawHelper.ts:76):
```typescript
function convertToRawRoomData(polygon: Point[], roomType?: any): any {
  // Create transform matrix (identity matrix with translation at origin)
  const transform = new THREE.Matrix4()
  transform.setPosition(0, 0, 0) // Origin at (0, 0, 0)
  
  const transformArray = new Array(16)
  transform.toArray(transformArray)
  
  // Create walls from polygon
  const walls = createWallsFromPolygon(polygon)
  
  return {
    identifier: `room_${Date.now()}`,
    name: roomType?.name || 'New Room',
    transform: transformArray,
    walls: walls,
    floors: [...]
  }
}
```
- Transform luôn là identity matrix tại origin `(0, 0, 0)`
- Polygon points là local coords (từ getCanvasPosition)

### 3. Room Rendering

**drawSingleRoom** (RoomRenderer.ts:135):
```typescript
private drawSingleRoom(room: RoomData): void {
  const transformPoints = this._applyTransform(room.polygon, room.transform)
  
  const roomShape = new Konva.Line({
    points: transformPoints.flatMap(p => [p.x, p.y]),
    ...
  })
  // ...
}
```

**\_applyTransform** (RoomRenderer.ts:323):
```typescript
_applyTransform(points: Point[], transform: number[]) {
  const transformData = MathUtils.extractTransformData(transform)
  
  return points.map((point) => {
    // Rotate
    const radians = (transformData.rotation * Math.PI) / 180
    const rotatedX = point.x * cos - point.y * sin
    const rotatedY = point.x * sin + point.y * cos
    
    // Translate
    return {
      x: rotatedX + transformData.posX,
      y: rotatedY + transformData.posZ,
    }
  })
}
```

## Current Problem

**Issue**: Room rendered bị dịch lên trên 1 đoạn = room height so với preview

**Root Cause**:
1. Preview được vẽ trong `floorPlanGroup` (có `scaleY: -100`)
2. `getCanvasPosition` invert transform → return local coords đúng
3. **NHƯNG** khi tạo `convertToRawRoomData`, transform được set = `[0,0,0]`
4. Khi render, `_applyTransform` được gọi với transform `[0,0,0]`
5. Vì `floorPlanGroup.scaleY = -100`, polygon (local coords) bị scale Y invert → bị dịch

**Expected vs Actual**:
- Preview: hiển thị đúng vị trí (trong floorPlanGroup với scaleY=-100)
- Render: polygon bị dịch lên = height vì double-apply scaleY=-100

**Solution Needed**:
- Either: Preview phải không dùng floorPlanGroup
- Or: Polygon coords phải được tính khác để compensate cho scaleY=-100

## Comparison with Previous Flow

**TODO**: Cần xem flow trước đó để so sánh cách xử lý coordinate transformation

