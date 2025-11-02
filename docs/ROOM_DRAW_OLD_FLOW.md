# Room Drawing Flow - Current Source Implementation

## Overview
Flow vẽ phòng hiện tại sử dụng React/Next.js frontend và FloorPlanViewer backend. Hỗ trợ 2 chế độ vẽ: **DRAG mode** (vẽ rectangle bằng kéo thả) và **POINT mode** (vẽ polygon bằng cách chấm điểm).

## Architecture

### Frontend (React/Next.js)
- **Page Component**: `demo-webcad/app/2d/page.tsx`
- **Sidebar Component**: `demo-webcad/app/2d/components/SidebarLeft.tsx`

### Backend (TypeScript/FloorPlan)
- **Viewer**: `src/FloorPlan/presentation/FloorPlanViewer.ts`
- **Helpers**: 
  - `src/FloorPlan/presentation/drawing/DragDrawingHelper.ts`
  - `src/FloorPlan/presentation/drawing/PointDrawingHelper.ts`
  - `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts`
- **Renderer**: `src/FloorPlan/presentation/renderers/RoomRenderer.ts`

---

## Complete Flow Diagram

### 1. UI Trigger - User chọn loại phòng

```
SidebarLeft.tsx (React Component)
    ↓
User click vào room type button trong sidebar
    ↓
handleRoomClick(room) [line 313]
    ├─ Toggle selection (nếu đã chọn thì bỏ chọn)
    ├─ Clear door/stair selection
    └─ onDrawRoom(newRoomType) callback
       ↓
Page2D.tsx: handleDrawRoom(roomType) [line 343]
    ├─ Nếu roomType tồn tại:
    │  └─ viewerRef.current.enableRoomDrawing(DrawMode.DRAG, roomType)
    └─ Nếu roomType = null (deselect):
       └─ viewerRef.current.disableRoomDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx:313-324`
- `demo-webcad/app/2d/page.tsx:343-354`

---

### 2. Kích hoạt chế độ vẽ phòng

```
FloorPlanViewer.enableRoomDrawing(mode, roomType) [line 818]
    ├─ Kiểm tra stage/layers ready
    ├─ Lazy init helpers (nếu chưa có):
    │  ├─ DragDrawingHelper(stage, mainLayer, floorPlanGroup, eventBus, scale)
    │  └─ PointDrawingHelper(stage, mainLayer, floorPlanGroup, eventBus, scale)
    ├─ Register event listener 'room-drawn' (chỉ 1 lần)
    │  └─ this.eventBus.on('room-drawn', handleRoomDrawn)
    ├─ Store roomType vào this.selectedRoomType
    ├─ Enable helper theo mode:
    │  ├─ DRAG mode:
    │  │  └─ pointHelper?.disable()
    │  │  └─ dragHelper.enable(createDragRoomConfig(roomType))
    │  └─ POINT mode:
    │     └─ dragHelper?.disable()
    │     └─ pointHelper.enable(createPointRoomConfig(roomType))
    ├─ Disable stage dragging
    └─ Disable room dragging
```

**File:** `src/FloorPlan/presentation/FloorPlanViewer.ts:818-876`

---

### 3. MODE DRAG - Vẽ rectangle bằng kéo thả

#### 3.1. Mouse Down
```
DragDrawingHelper.handleMouseDown [line 52]
    ├─ getCanvasPosition(e.evt) → Point {x, y} 
    │  └─ Convert screen coords → local coords trong floorPlanGroup
    ├─ Lưu startPoint = pos
    └─ createPreviewRect(pos)
       └─ Tạo Konva.Rect trong floorPlanGroup (preview hiển thị ngay)
          └─ Rectangle với width=0, height=0, stroke='#4ade80'
```

#### 3.2. Mouse Move
```
DragDrawingHelper.handleMouseMove [line 62]
    ├─ getCanvasPosition(e.evt) → currentPos
    └─ updatePreviewRect(startPoint, currentPos)
       └─ Resize preview rectangle theo mouse movement
          ├─ Calculate width = currentPos.x - startPoint.x
          ├─ Calculate height = currentPos.y - startPoint.y
          └─ Update rectangle position & size
```

#### 3.3. Mouse Up
```
DragDrawingHelper.handleMouseUp [line 69]
    ├─ getCanvasPosition(e.evt) → currentPos
    ├─ Kiểm tra minWidth, minHeight (0.1 units)
    └─ completeRectangle(startPos, currentPos)
       └─ config.createDataCallback({ startPos, endPos })
          └─ createDragRoomConfig callback [RoomDrawHelper.ts:50]
             ├─ Convert 2 points → polygon [4 corners của rectangle]
             │  └─ polygon = [
             │       {x: startPos.x, y: startPos.y},      // topLeft
             │       {x: endPos.x,   y: startPos.y},      // topRight
             │       {x: endPos.x,   y: endPos.y},        // bottomRight
             │       {x: startPos.x, y: endPos.y}         // bottomLeft
             │     ]
             ├─ convertToRawRoomData(polygon, roomType) [RoomDrawHelper.ts:107]
             │  ├─ Tạo transform matrix (identity tại origin 0,0,0)
             │  │  └─ transform = THREE.Matrix4().setPosition(0, 0, 0)
             │  ├─ createWallsFromPolygon(polygon) [RoomDrawHelper.ts:147]
             │  │  └─ Tạo walls từ polygon edges
             │  │     └─ Mỗi edge → 1 wall với:
             │  │        - center, length, rotation angle
             │  │        - transform matrix
             │  └─ Return rawRoomData {
             │       identifier: `room_${Date.now()}`,
             │       name: roomType?.name || 'New Room',
             │       transform: transformArray (16 elements),
             │       walls: [...],
             │       floors: [...]
             │     }
             └─ return { mode: DRAG, polygon, rawRoomData }
       └─ eventBus.emit('room-drawn', { element: {...} })
```

**Files:**
- `src/FloorPlan/presentation/drawing/DragDrawingHelper.ts`
- `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts:50-81`

---

### 4. MODE POINT - Vẽ polygon bằng cách chấm điểm

#### 4.1. Mouse Down
```
PointDrawingHelper.handleMouseDown [line 53]
    ├─ Chỉ xử lý left click (button 0)
    ├─ getCanvasPosition(e.evt) → pos
    └─ addPoint(pos)
       ├─ Thêm point vào array: this.points.push(pos)
       ├─ Tạo point marker (Konva.Circle màu đỏ)
       │  └─ radius: 6 / scale, fill: '#ef4444'
       └─ updatePreviewLine(pos)
          └─ Vẽ preview line từ các điểm đã chấm
```

#### 4.2. Mouse Move
```
PointDrawingHelper.handleMouseMove [line 64]
    ├─ getCanvasPosition(e.evt) → currentPos
    └─ updatePreviewLine(currentPos)
       └─ Vẽ preview line từ các điểm đã chấm đến vị trí chuột hiện tại
          └─ Preview closes loop back to first point
```

#### 4.3. Right Click (Context Menu)
```
PointDrawingHelper.handleContextMenu [line 79]
    ├─ Prevent default context menu
    ├─ Kiểm tra số điểm >= minPoints (3)
    └─ completePolygon()
       └─ config.createDataCallback(points)
          └─ createPointRoomConfig callback [RoomDrawHelper.ts:86]
             ├─ convertToRawRoomData(points, roomType)
             └─ return { mode: POINT, polygon: points, rawRoomData }
       └─ eventBus.emit('room-drawn', { element: {...} })
```

**Files:**
- `src/FloorPlan/presentation/drawing/PointDrawingHelper.ts`
- `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts:86-102`

---

### 5. Xử lý sự kiện room-drawn

```
FloorPlanViewer.handleRoomDrawn(payload) [line 1498]
    └─ eventBus.emit('room-created', payload)
       ↓
Page2D.tsx: handleRoomCreated(payload) [line 163]
    ├─ Tạo Room instance từ rawRoomData
    │  └─ const newRoom = new Room(payload.rawRoomData, 0)
    ├─ Add room vào floorPlan model
    │  └─ floorPlanRef.current.rooms.push(newRoom)
    ├─ Reload data và render
    │  ├─ flattenedData = floorPlan.getFlattenedActiveElementsForViewer()
    │  ├─ viewer.loadData(flattenedData)
    │  └─ viewer.render(true)
    └─ Select room mới
       └─ setSelectedRoomId(newRoom.id)
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:1498-1505`
- `demo-webcad/app/2d/page.tsx:163-184`

---

### 6. Render Room

```
FloorPlanViewer.render(isUpdate)
    └─ roomRenderer = new RoomRenderer(rooms, groups.rooms, eventBus, scale)
       └─ roomRenderer.drawAll()
          └─ Với mỗi room:
             └─ drawSingleRoom(room)
                ├─ _applyTransform(room.polygon, room.transform)
                │  └─ Apply rotation + translation lên từng điểm polygon
                │     ├─ Extract transform data: { rotation, posX, posZ }
                │     └─ Rotate & translate each point
                ├─ Tạo Konva.Line với transformPoints (room shape)
                │  └─ Fill color dựa trên room.name (getRoomColor)
                ├─ drawRoomWalls(room, containerGroup)
                │  ├─ Vẽ walls (Konva.Line) từ polygon edges
                │  ├─ Vẽ wall nodes (Konva.Circle) tại mỗi corner
                │  └─ Nodes có thể drag để resize room
                ├─ Tạo Konva.Text label (room name)
                └─ Add containerGroup vào konvaGroup để hiển thị
```

**File:** `src/FloorPlan/presentation/renderers/RoomRenderer.ts`

---

## Key Components

### Helper Functions (RoomDrawHelper.ts)

#### `createDragRoomConfig(roomType)`
Tạo config cho DragDrawingHelper khi vẽ rectangle.

```typescript
{
  eventName: 'room-drawn',
  createDataCallback: ({ startPos, endPos }) => {
    // Convert to polygon, then to rawRoomData
    return { mode: DRAG, polygon, rawRoomData }
  }
}
```

#### `createPointRoomConfig(roomType)`
Tạo config cho PointDrawingHelper khi vẽ polygon.

```typescript
{
  minPoints: 3,
  eventName: 'room-drawn',
  createDataCallback: (points) => {
    // Convert points to rawRoomData
    return { mode: POINT, polygon: points, rawRoomData }
  }
}
```

#### `convertToRawRoomData(polygon, roomType)`
Convert polygon thành rawRoomData format để tạo Room instance.

**Input:**
- `polygon: Point[]` - Array các điểm của polygon (local coordinates)
- `roomType?: any` - Loại phòng (name, key, etc.)

**Output:**
```typescript
{
  identifier: string,
  name: string,
  transform: number[16],  // Transform matrix
  walls: WallData[],
  floors: FloorData[]
}
```

**Process:**
1. Tạo transform matrix (identity tại origin 0,0,0)
2. Tạo walls từ polygon edges
3. Tạo floors với polygon corners
4. Return rawRoomData

#### `createWallsFromPolygon(polygon)`
Tạo walls từ polygon edges.

**Logic:**
- Mỗi edge của polygon → 1 wall
- Tính center, length, rotation angle của wall
- Tạo transform matrix cho wall

---

### Coordinate System

#### floorPlanGroup
```typescript
this.floorPlanGroup = new Konva.Group({
  scaleX: this.scale,      // 100
  scaleY: -this.scale,     // -100 (invert Y-axis)
})
```

#### getCanvasPosition()
Convert screen coordinates → local coordinates trong floorPlanGroup.

```typescript
protected getCanvasPosition(e: MouseEvent): Point {
  const pointer = this.stage.getPointerPosition()
  const transform = this.drawGroup.getAbsoluteTransform().copy().invert()
  const localPos = transform.point(pointer)
  return { x: localPos.x, y: localPos.y }
}
```

**Note:** 
- floorPlanGroup có `scaleY: -100` → Y-axis bị invert
- getCanvasPosition invert transform → return local coords đúng
- Preview và final room đều dùng cùng coordinate system

---

## Data Flow

```
User clicks room type in sidebar
    ↓
enableRoomDrawing(DrawMode.DRAG, roomType)
    ↓
DragDrawingHelper.enable(config)
    ↓
User drags mouse to draw rectangle
    ↓
completeRectangle(startPos, endPos)
    ↓
createDragRoomConfig callback
    ├─ Convert to polygon [4 corners]
    └─ convertToRawRoomData(polygon, roomType)
       └─ Return { mode, polygon, rawRoomData }
    ↓
eventBus.emit('room-drawn', { element })
    ↓
FloorPlanViewer.handleRoomDrawn()
    └─ eventBus.emit('room-created', payload)
    ↓
Page2D.handleRoomCreated()
    ├─ new Room(rawRoomData)
    ├─ floorPlan.rooms.push(room)
    ├─ reloadData()
    └─ render(true)
    ↓
RoomRenderer.drawAll()
    └─ drawSingleRoom() → Konva shapes
```

---

## Event Bus Events

### Emitted Events

1. **`room-drawn`** (DragDrawingHelper/PointDrawingHelper)
   - Payload: `{ element: { mode, polygon, rawRoomData } }`
   - Listener: `FloorPlanViewer.handleRoomDrawn()`

2. **`room-created`** (FloorPlanViewer)
   - Payload: `CreatedRoomPayload`
   - Listener: `Page2D.handleRoomCreated()`

### Listened Events

- `room-drawn` → Handle room creation in FloorPlanViewer
- `room-created` → Handle room creation in React component

---

## Summary

### Flow tóm tắt:

```
1. UI (SidebarLeft.tsx)
   └─ User click room type → handleDrawRoom()

2. FloorPlanViewer
   └─ enableRoomDrawing() → enable helper (DragDrawingHelper hoặc PointDrawingHelper)

3. Drawing Events
   ├─ DRAG: mousedown → mousemove → mouseup → completeRectangle()
   └─ POINT: mousedown → mousemove → contextmenu → completePolygon()

4. RoomDrawHelper
   └─ createDataCallback() → convertToRawRoomData() → return payload

5. Event Bus
   └─ emit('room-drawn') → FloorPlanViewer.handleRoomDrawn()

6. FloorPlanViewer
   └─ emit('room-created') → Page2D.handleRoomCreated()

7. Page2D (React)
   ├─ Create Room instance
   ├─ Add to floorPlan model
   ├─ Reload data & render
   └─ Select new room

8. RoomRenderer
   └─ Render room as Konva shapes
```

### Key Points:

- **2 Drawing Modes**: DRAG (rectangle) và POINT (polygon)
- **Coordinate System**: floorPlanGroup với scaleY=-100 (invert Y-axis)
- **Data Format**: polygon → rawRoomData → Room instance
- **Event-Driven**: Sử dụng EventBus để communication giữa components
- **React Integration**: Frontend React component listen events và update state

---

## Related Files

### Frontend (React)
- `demo-webcad/app/2d/page.tsx` - Main page component
- `demo-webcad/app/2d/components/SidebarLeft.tsx` - Sidebar với room types

### Backend (FloorPlan)
- `src/FloorPlan/presentation/FloorPlanViewer.ts` - Main viewer class
- `src/FloorPlan/presentation/drawing/DragDrawingHelper.ts` - Drag mode helper
- `src/FloorPlan/presentation/drawing/PointDrawingHelper.ts` - Point mode helper
- `src/FloorPlan/presentation/drawing/BaseDrawingHelper.ts` - Base class
- `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts` - Helper functions
- `src/FloorPlan/presentation/renderers/RoomRenderer.ts` - Room renderer
- `src/FloorPlan/domain/models/Room.ts` - Room model class
- `src/FloorPlan/domain/models/FloorPlan.ts` - FloorPlan model class

---

*Last updated: Based on current source code implementation*

