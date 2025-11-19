# Room Drawing Flow - Complete Implementation

## Overview
Flow vẽ phòng sử dụng React/Next.js frontend và FloorPlanViewer backend. Hỗ trợ 2 chế độ vẽ: **DRAG mode** (vẽ rectangle bằng kéo thả) và **POINT mode** (vẽ polygon bằng cách chấm điểm).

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
- **Model**: `src/FloorPlan/domain/models/Room.ts`, `src/FloorPlan/domain/models/FloorPlan.ts`
- **Utils**: `src/Optiframe/Utils/TypeUtils.ts` (convert RoomItem → RoomType)

---

## Function + Event Timeline (TL;DR)

```
1. SidebarLeft.tsx
   └─ handleRoomClick(roomItem: RoomItem)
      └─ onDrawRoom(roomItem) callback
         ↓
2. Page2D.tsx
   └─ handleDrawRoom(roomItem: RoomItem | null)
      ├─ if roomItem: viewerRef.current.enableRoomDrawing(DrawMode.DRAG, roomItem)
      └─ if null: viewerRef.current.disableRoomDrawing()
         ↓
3. FloorPlanViewer.ts
   └─ enableRoomDrawing(mode: DrawMode, roomItem?: RoomItem)
      ├─ Convert RoomItem → RoomType via TypeUtils.convertItemToType()
      ├─ Lazy init DragDrawingHelper & PointDrawingHelper
      ├─ Register 'room-drawn' event listener (one-time)
      ├─ Store roomType → this.selectedRoomType
      ├─ Enable helper based on mode:
      │  ├─ DRAG: dragHelper.enable(createDragRoomConfig(roomType))
      │  └─ POINT: pointHelper.enable(createPointRoomConfig(roomType))
      ├─ Disable stage dragging
      └─ Disable room dragging
         ↓
4. DragDrawingHelper.ts (DRAG mode) OR PointDrawingHelper.ts (POINT mode)
   ├─ DRAG: mousedown → mousemove → mouseup → completeRectangle()
   └─ POINT: mousedown → mousemove → contextmenu/dblclick → completePolygon()
      └─ config.createDataCallback(...)
         ↓
5. RoomDrawHelper.ts
   └─ createDragRoomConfig() OR createPointRoomConfig()
      └─ createDataCallback() → convertToRawRoomData(polygon, roomType)
         └─ Return { mode, polygon, rawRoomData }
         ↓
6. EventBus
   └─ emit('room-drawn', { element: { mode, polygon, rawRoomData } })
      ↓
7. FloorPlanViewer.ts
   └─ handleRoomDrawn(payload)
      └─ eventBus.emit('room-created', { rawRoomData, ... })
         ↓
8. Page2D.tsx
   └─ handleRoomCreated(payload: CreatedRoomPayload)
      ├─ const newRoom = new Room(payload.rawRoomData, 0)
      ├─ floorPlanRef.current.rooms.push(newRoom)
      ├─ flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer()
      ├─ viewerRef.current.loadData(flattenedData)
      ├─ viewerRef.current.render(true)
      └─ setSelectedRoomId(newRoom.id)
         ↓
9. FloorPlanViewer.ts
   └─ render(isUpdate)
      └─ roomRenderer = new RoomRenderer(rooms, groups.rooms, eventBus, scale, floorPlan)
         └─ roomRenderer.drawAll()
            └─ For each room: drawSingleRoom(room)
               ├─ Apply transform to polygon
               ├─ Create Konva.Line (room shape)
               ├─ drawRoomWalls() (walls + nodes)
               └─ Create Konva.Text (room label)
```

---

## Complete Flow Diagram

### 1. UI Trigger - User chọn loại phòng

```
SidebarLeft.tsx (React Component)
    ↓
User click vào room type button trong sidebar
    ↓
handleRoomClick(roomItem: RoomItem) [line 30]
    ├─ Toggle selection (nếu đã chọn thì bỏ chọn)
    ├─ Clear facility selection
    └─ onDrawRoom(newRoomItem) callback
       ↓
Page2D.tsx: handleDrawRoom(roomItem: RoomItem | null) [line 1032]
    ├─ Nếu roomItem tồn tại:
    │  └─ viewerRef.current.enableRoomDrawing(DrawMode.DRAG, roomItem)
    └─ Nếu roomItem = null (deselect):
       └─ viewerRef.current.disableRoomDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx:30-40`
- `demo-webcad/app/2d/page.tsx:1032-1043`

**Type Flow:**
```typescript
// SidebarLeft.tsx: RoomItem từ sidebar data
interface RoomItem extends Item {
  wall_color: string;
  background_color: string;
}

// Page2D.tsx: Truyền RoomItem trực tiếp
handleDrawRoom(roomItem: RoomItem | null)

// FloorPlanViewer.ts: Convert RoomItem → RoomType
const roomType = TypeUtils.convertItemToType(roomItem);
// TypeUtils.convertItemToType() returns RoomType:
// {
//   id: string,
//   name: string,
//   imagePath: string
// }
```

---

### 2. Kích hoạt chế độ vẽ phòng

```
FloorPlanViewer.enableRoomDrawing(mode, roomItem) [line 936]
    ├─ Kiểm tra roomItem tồn tại (return nếu không)
    ├─ Convert RoomItem → RoomType
    │  └─ const roomType = TypeUtils.convertItemToType(roomItem)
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

**File:** `src/FloorPlan/presentation/FloorPlanViewer.ts:936-1001`

---

### 3. MODE DRAG - Vẽ rectangle bằng kéo thả

#### 3.1. Mouse Down
```
DragDrawingHelper.handleMouseDown [line 53]
    ├─ getCanvasPosition(e.evt) → Point {x, y} 
    │  └─ Convert screen coords → local coords trong floorPlanGroup
    ├─ Lưu startPoint = pos
    └─ createPreviewRect(pos)
       └─ Tạo Konva.Rect trong floorPlanGroup (preview hiển thị ngay)
          └─ Rectangle với width=0, height=0, stroke='#4ade80'
```

#### 3.2. Mouse Move
```
DragDrawingHelper.handleMouseMove [line 63]
    ├─ getCanvasPosition(e.evt) → currentPos
    └─ updatePreviewRect(startPoint, currentPos)
       └─ Resize preview rectangle theo mouse movement
          ├─ Calculate width = currentPos.x - startPoint.x
          ├─ Calculate height = currentPos.y - startPoint.y
          └─ Update rectangle position & size
```

#### 3.3. Mouse Up
```
DragDrawingHelper.handleMouseUp [line 70]
    ├─ getCanvasPosition(e.evt) → currentPos
    ├─ Kiểm tra minWidth, minHeight (0.1 units)
    └─ completeRectangle(startPos, currentPos)
       └─ config.createDataCallback({ startPos, endPos })
          └─ createDragRoomConfig callback [RoomDrawHelper.ts]
             ├─ Convert 2 points → polygon [4 corners của rectangle]
             │  └─ polygon = [
             │       {x: startPos.x, y: startPos.y},      // topLeft
             │       {x: endPos.x,   y: startPos.y},      // topRight
             │       {x: endPos.x,   y: endPos.y},        // bottomRight
             │       {x: startPos.x, y: endPos.y}         // bottomLeft
             │     ]
             ├─ convertToRawRoomData(polygon, roomType) [RoomDrawHelper.ts]
             │  ├─ Tạo transform matrix (identity tại origin 0,0,0)
             │  │  └─ transform = THREE.Matrix4().setPosition(0, 0, 0)
             │  ├─ createWallsFromPolygon(polygon)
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
- `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts`

---

### 4. MODE POINT - Vẽ polygon bằng cách chấm điểm

#### 4.1. Mouse Down
```
PointDrawingHelper.handleMouseDown [line 54]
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
PointDrawingHelper.handleMouseMove [line 65]
    ├─ getCanvasPosition(e.evt) → currentPos
    └─ updatePreviewLine(currentPos)
       └─ Vẽ preview line từ các điểm đã chấm đến vị trí chuột hiện tại
          └─ Preview closes loop back to first point
```

#### 4.3. Double Click OR Right Click (Context Menu)
```
PointDrawingHelper.handleDblClick [line 76] OR handleContextMenu [line 80]
    ├─ Prevent default context menu (if right click)
    ├─ Kiểm tra số điểm >= minPoints (3)
    └─ completePolygon()
       └─ config.createDataCallback(points)
          └─ createPointRoomConfig callback [RoomDrawHelper.ts]
             ├─ convertToRawRoomData(points, roomType)
             └─ return { mode: POINT, polygon: points, rawRoomData }
       └─ eventBus.emit('room-drawn', { element: {...} })
```

**Files:**
- `src/FloorPlan/presentation/drawing/PointDrawingHelper.ts`
- `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts`

---

### 5. Xử lý sự kiện room-drawn

```
FloorPlanViewer.handleRoomDrawn(payload) [line 1492]
    └─ eventBus.emit('room-created', payload)
       ↓
Page2D.tsx: handleRoomCreated(payload: CreatedRoomPayload) [line 264]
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
- `src/FloorPlan/presentation/FloorPlanViewer.ts:1492-1495`
- `demo-webcad/app/2d/page.tsx:264-285`

---

### 6. Render Room

```
FloorPlanViewer.render(isUpdate)
    └─ roomRenderer = new RoomRenderer(rooms, groups.rooms, eventBus, scale, floorPlan)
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

## Type Conversion Flow

### RoomItem → RoomType

```typescript
// SidebarLeft.tsx: RoomItem từ sidebar data
interface RoomItem extends Item {
  id: number;
  key: string;
  name_en: string;
  name_ja: string;
  file_url?: string;
  wall_color: string;
  background_color: string;
}

// FloorPlanViewer.ts: Convert via TypeUtils
import { TypeUtils } from '../../Optiframe/Utils/TypeUtils';

const roomType = TypeUtils.convertItemToType(roomItem);
// Returns RoomType:
// {
//   id: string,        // roomItem.id.toString()
//   name: string,      // roomItem.name_ja || roomItem.name_en
//   imagePath: string  // roomItem.file_url || ''
// }
```

---

## Coordinate System

### floorPlanGroup
```typescript
this.floorPlanGroup = new Konva.Group({
  scaleX: this.scale,      // 100
  scaleY: -this.scale,     // -100 (invert Y-axis)
})
```

### getCanvasPosition()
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
User clicks room type in sidebar (RoomItem)
    ↓
handleDrawRoom(roomItem: RoomItem | null)
    ↓
enableRoomDrawing(DrawMode.DRAG, roomItem)
    ↓
TypeUtils.convertItemToType(roomItem) → RoomType
    ↓
DragDrawingHelper.enable(createDragRoomConfig(roomType))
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
   └─ User click room type (RoomItem) → handleDrawRoom()

2. FloorPlanViewer
   └─ enableRoomDrawing() → Convert RoomItem → RoomType → enable helper

3. Drawing Events
   ├─ DRAG: mousedown → mousemove → mouseup → completeRectangle()
   └─ POINT: mousedown → mousemove → contextmenu/dblclick → completePolygon()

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
- **Type Flow**: RoomItem → RoomType (via TypeUtils) → rawRoomData → Room instance
- **Coordinate System**: floorPlanGroup với scaleY=-100 (invert Y-axis)
- **Data Format**: polygon → rawRoomData → Room instance
- **Event-Driven**: Sử dụng EventBus để communication giữa components
- **React Integration**: Frontend React component listen events và update state
- **Type Safety**: RoomItem → RoomType conversion với proper type checking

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
- `src/Optiframe/Utils/TypeUtils.ts` - Type conversion utilities

---

*Last updated: Based on current source code implementation after merge*
