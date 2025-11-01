# Room Drawing Flow - Current Implementation (After Refactor)

## Overview
Flow vẽ phòng hiện tại sau khi refactor sử dụng `DragDrawingHelper` và helper functions thay vì `RoomDrawHelper` class.

## Architecture Changes

**Before Refactor (commit fbd40b6):**
- `RoomDrawHelper` class: chứa toàn bộ logic drag + point drawing
- Preview được vẽ trực tiếp trong `drawGroup` (floorPlanGroup)

**After Refactor (current):**
- `DragDrawingHelper` class: generic drag drawing helper
- `PointDrawingHelper` class: generic point drawing helper
- `RoomDrawHelper.ts`: chứa helper functions `createDragRoomConfig()`, `createPointRoomConfig()`
- Preview được vẽ trong `drawGroup` (floorPlanGroup)

## Complete Function Flow

### 1. Enable Room Drawing
```
enableRoomDrawing(mode, roomType)
├─ FloorPlanViewer.ts:746
├─ Khởi tạo DragDrawingHelper (nếu chưa có):
│  └─ DragDrawingHelper(stage, mainLayer, floorPlanGroup, eventBus, scale=100)
│     └─ DrawGroup = floorPlanGroup (scaleX=100, scaleY=-100)
│
├─ register event listener 'room-drawn'
│  └─ handleRoomDrawn(payload)
│     └─ emit 'room-created' → 2D.vue
│
└─ enable dragHelper với config:
   └─ dragHelper.enable(createDragRoomConfig(roomType))
```

### 2. Helper Functions (RoomDrawHelper.ts)

**createDragRoomConfig(roomType):** Lines 27-51
```typescript
export function createDragRoomConfig(roomType?: any): DragConfig {
  return {
    eventName: 'room-drawn',
    createDataCallback: (rect: {x, y, width, height}) => {
      // Convert rect → polygon [4 corners]
      const polygon = [
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.width, y: rect.y },
        { x: rect.x + rect.width, y: rect.y + rect.height },
        { x: rect.x, y: rect.y + rect.height }
      ]
      
      // Convert to raw room data
      const rawRoomData = convertToRawRoomData(polygon, roomType)
      
      return { mode: DrawMode.DRAG, polygon, rawRoomData }
    }
  }
}
```

**convertToRawRoomData(polygon, roomType):** Lines 76-109
```typescript
function convertToRawRoomData(polygon: Point[], roomType?: any): any {
  // Create identity transform matrix at origin
  const transform = new THREE.Matrix4()
  transform.setPosition(0, 0, 0)
  
  const transformArray = new Array(16)
  transform.toArray(transformArray)
  
  // Create walls from polygon
  const walls = createWallsFromPolygon(polygon)
  
  return {
    identifier: `room_${Date.now()}`,
    name: roomType?.name || 'New Room',
    transform: transformArray,  // Identity at (0,0,0)
    walls: walls,
    floors: [...]
  }
}
```

**createWallsFromPolygon(polygon):** Lines 112-148
```typescript
function createWallsFromPolygon(polygon: Point[]): any[] {
  // Create wall for each polygon edge
  // Each wall has: center position, length, rotation angle
  // Return array of wall objects
}
```

### 3. Drag Drawing (DragDrawingHelper.ts)

**handleMouseDown:** Lines 51-58
```
handleMouseDown(e)
├─ getCanvasPosition(e.evt) → Point {x, y}
│  └─ BaseDrawingHelper.ts:54
│     ├─ stage.getPointerPosition() → pointer
│     ├─ drawGroup.getAbsoluteTransform().copy().invert()
│     └─ transform.point(pointer) → local coords trong floorPlanGroup
│
├─ startPoint = pos
└─ createPreviewRect(pos)
   └─ Konva.Rect vào drawGroup (floorPlanGroup)
```

**handleMouseMove:** Lines 60-65
```
handleMouseMove(e)
├─ getCanvasPosition(e.evt) → currentPos
└─ updatePreviewRect(startPos, currentPos)
   └─ resize preview rectangle
```

**handleMouseUp:** Lines 67-84
```
handleMouseUp(e)
├─ getCanvasPosition(e.evt) → currentPos
├─ calculate rectData = { x, y, width, height }
│  └─ x = startPos.x
│  └─ y = startPos.y
│  └─ width = Math.abs(endPos.x - startPos.x)
│  └─ height = Math.abs(endPos.y - startPos.y)
│
├─ completeRectangle(startPos, currentPos)
│  └─ config.createDataCallback(rectData)
│     └─ createDragRoomConfig callback:
│        ├─ Convert rect → polygon
│        ├─ convertToRawRoomData(polygon, roomType)
│        └─ return { mode, polygon, rawRoomData }
│
└─ eventBus.emit('room-drawn', { element: {...} })
```

### 4. Render Room (RoomRenderer.ts)

**drawSingleRoom:** Lines 135-191
```
drawSingleRoom(room)
├─ _applyTransform(room.polygon, room.transform)
│  └─ RoomRenderer.ts:323
│     ├─ extractTransformData(transform)
│     │  └─ { rotation, posX, posZ }
│     │
│     └─ Apply to each point:
│        ├─ Rotate: rotatedX = x*cos - y*sin
│        ├─ Translate: finalX = rotatedX + posX
│        └─ finalY = rotatedY + posZ
│
├─ Konva.Line với transformPoints
├─ drawRoomWalls(room, containerGroup)
├─ Konva.Text label
└─ Add containerGroup vào groups.rooms
```

## Key Coordinate Transformations

### 1. Mouse → Preview
```
Mouse pointer → getCanvasPosition → Local coords trong floorPlanGroup
├─ floorPlanGroup có scaleY = -100 (invert Y)
├─ invert transform → coords đúng trong group space
└─ Preview được vẽ trực tiếp vào floorPlanGroup → hiển thị đúng
```

### 2. Preview → Room Data
```
Preview rect → polygon → rawRoomData
├─ rect.{x,y,width,height} từ getCanvasPosition
├─ polygon = [rect corners] → local coords
├─ transform = identity matrix at (0,0,0)
└─ walls = createWallsFromPolygon(polygon)
```

### 3. Room Data → Render
```
room.transform + room.polygon → _applyTransform → transformPoints
├─ transform = identity at (0,0,0) → no translation
├─ polygon points = local coords trong floorPlanGroup
└─ _applyTransform: (x,y) + (0,0) = (x,y) → không đổi
```

## Current Problem

**Issue**: Room rendered bị dịch lên trên 1 đoạn = room height so với preview

**Expected Behavior**:
1. Preview vẽ trong `floorPlanGroup` với `scaleY: -100` → hiển thị đúng
2. Polygon coords từ `getCanvasPosition` là local trong `floorPlanGroup` → đúng
3. Transform = identity → không translate
4. Render dùng cùng polygon → phải đúng vị trí

**Actual Behavior**:
- Preview: đúng vị trí
- Render: bị dịch lên = height

**Possible Causes**:
1. Preview và render dùng different group/scale
2. `_applyTransform` có bug với transform = identity
3. `groups.rooms` có khác với `floorPlanGroup`
4. Double-apply scaleY = -100 somewhere

## Next Steps

1. Log preview polygon và render polygon để so sánh
2. Check `_applyTransform` với transform = identity
3. Verify `groups.rooms` vs `floorPlanGroup`
4. Compare với old flow để tìm differences

