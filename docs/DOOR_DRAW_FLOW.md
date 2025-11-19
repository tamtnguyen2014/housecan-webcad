# Door Drawing Flow - Current Implementation

## Overview
Flow vẽ door sử dụng React/Next.js frontend và FloorPlanViewer backend, tương tự như flow draw Stair. Door được vẽ bằng cách click vào canvas (click-to-place).

## Architecture

### Frontend (React/Next.js)
- **Page Component**: `demo-webcad/app/2d/page.tsx`
- **Sidebar Component**: `demo-webcad/app/2d/components/SidebarLeft.tsx`

### Backend (TypeScript/FloorPlan)
- **Viewer**: `src/FloorPlan/presentation/FloorPlanViewer.ts`
- **Helpers**: 
  - `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts`
  - `src/FloorPlan/presentation/drawing/DrawingHelper.ts`
- **Renderers**: 
  - `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts` (door được render ở đây)
  - `src/FloorPlan/presentation/renderers/OpeningRenderer.ts` (door trong room)
- **Model**: `src/FloorPlan/domain/models/FloorPlan.ts`

---

## Complete Flow Diagram

### 1. UI Trigger - User chọn loại door

```
SidebarLeft.tsx (React Component)
    ↓
User click vào door type button trong sidebar
    ↓
handleDoorClick(doorType: DoorType) [line 319]
    ├─ Toggle selection (nếu đã chọn thì bỏ chọn)
    ├─ Clear room/stair selection
    └─ onDrawDoor(newDoorType) callback
       ↓
Page2D.tsx: handleDrawDoor(doorType: DoorType | null) [line 364]
    ├─ Nếu doorType tồn tại:
    │  └─ viewerRef.current.enableDoorDrawing(doorType)
    └─ Nếu doorType = null (deselect):
       └─ viewerRef.current.disableDoorDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx:319-330`
- `demo-webcad/app/2d/page.tsx:364-375`

**DoorType Interface:**
```typescript
interface DoorType {
  id: number;
  key: string;         // Unique key identifier (e.g., 'door_western_single_hinged')
  name: string;
  image: string;
  width?: number;      // Optional width in pixels
  height?: number;     // Optional height in pixels
  thickness?: number;  // Optional thickness
}
```

---

### 2. Kích hoạt chế độ vẽ door

```
FloorPlanViewer.enableDoorDrawing(doorType) [line 844]
    ├─ Kiểm tra stage/layers sẵn sàng
    ├─ Khởi tạo PlaceableDrawingHelper nếu chưa có
    ├─ Listen for 'door-created' event (đảm bảo chỉ một lần)
    ├─ Disable room drawing mode
    ├─ Disable stage dragging
    ├─ Disable room dragging
    ├─ Tạo config từ createDoorConfig(doorType)
    │  └─ DrawingHelper.createDoorConfig(doorType) [line 344]
    │     ├─ Extract width, height, thickness từ doorType (với defaults)
    │     ├─ Set doorType trong config = doorType.key
    │     └─ Tạo createDataCallback để tạo door data khi click
    │        └─ Door data bao gồm doorType: doorType.key
    ├─ Tạo PlaceableConfig với eventName: 'door-created'
    ├─ Tạo previewGroup từ createGroup() với door preview
    └─ Enable PlaceableDrawingHelper với config và previewGroup
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:844-903`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:341-369`

**createDoorConfig Output:**
```typescript
{
  type: 'door',
  name: string,
  width: number,
  height: number,
  thickness: number,
  doorType: string,  // doorType.key (e.g., 'door_western_single_hinged')
  createDataCallback: (pos: Point) => ({
    identifier: string,
    name: string,
    type: 'opening',
    dimensions: [width, thickness, height],
    transform: number[], // 16-element matrix
    x: number,
    y: number,
    category: { opening: { isOpen: false, swingAngle: 0 } },
    story: '0',
    parentIdentifier: null,
    doorType: string  // doorType.key (e.g., 'door_western_single_hinged')
  })
}
```

---

### 3. User click vào canvas để đặt door

```
User click vào canvas
    ↓
PlaceableDrawingHelper.handleMouseDown() [line 78]
    ├─ Lấy position từ getStagePosition()
    └─ Gọi placeElement(pos)
       ↓
PlaceableDrawingHelper.placeElement(pos) [line 101]
    ├─ Gọi config.createDataCallback(pos) để tạo door data
    └─ Emit event 'door-created' với payload:
       {
         element: doorData,  // Data từ createDataCallback
         elementType: config  // PlaceableConfig
       }
```

**Files:**
- `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts:78-110`

**Door Data Structure (từ createDataCallback):**
```typescript
{
  identifier: 'door_1234567890_abc123',
  name: 'Single Door',
  type: 'opening',
  dimensions: [50, 10, 10],  // [width, thickness, height]
  transform: [1,0,0,0, 0,1,0,0, 0,0,1,0, 100,0,-200,1], // Matrix4
  x: 100,        // Position in meters
  y: -200,       // Position in meters (negative Y)
  category: { opening: { isOpen: false, swingAngle: 0 } },
  story: '0',
  parentIdentifier: null,
  doorType: string  // doorType.key (e.g., 'door_western_single_hinged')
}
```

---

### 4. Xử lý door-created event

```
EventBus emits 'door-created' event
    ↓
Page2D.tsx: handleDoorCreated(payload) [line 208]
    ├─ Extract doorData từ payload.element
    ├─ Add door vào FloorPlan model:
    │  └─ floorPlanRef.current.addOpening(doorData) [FloorPlan.ts:298]
    │     └─ this.openings.push(architecturalElement)
    ├─ Lấy flattened data:
    │  └─ currentFloorPlan.getFlattenedActiveElementsForViewer()
    │     └─ FloorPlan.getFlattenedActiveElementsForViewer() [line 419]
    │        ├─ Loop qua rooms để add walls, doors, windows, openings
    │        ├─ Loop qua this.openings để add doors vào furniture array:
    │        │  flattenedData.furniture.push({
    │        │    ...opening,
    │        │    type: 'door',
    │        │    transform: opening.transform?.toArray() || default,
    │        │    id: opening.id || opening.identifier,
    │        │    x: opening.x,
    │        │    y: opening.y,
    │        │    width: dimensions[0],
    │        │    height: dimensions[2],
    │        │    doorType: opening.doorType
    │        │  })
    │        ├─ Loop qua this.stairs, this.bims, this.pillars, this.walls
    │        └─ Return FlattenedData
    ├─ Load data vào viewer:
    │  └─ viewerRef.current.loadData(flattenedData)
    └─ Render:
       └─ viewerRef.current.render(true)
```

**Files:**
- `demo-webcad/app/2d/page.tsx:208-228`
- `src/FloorPlan/domain/models/FloorPlan.ts:298-360, 575-591`

**✅ Đã được sửa:** Door giờ được add vào FloorPlan model và furniture list!

---

### 5. Render door lên canvas

```
FloorPlanViewer.render()
    ├─ Initialize FurnitureRenderer nếu chưa có:
    │  └─ this.furnitureRenderer = new FurnitureRenderer(
    │     this.groups.furniture,  // Furniture group (Konva.Group)
    │     this.eventBus,
    │     this.scale,
    │     '/Icon/Stair_1.png'
    │  )
    ├─ Update furniture data từ this.data.furniture:
    │  └─ this.furnitureRenderer.updateFurniture(furnitureToRender)
    └─ Render all furniture (stairs, bims, pillars, walls, doors):
       └─ this.furnitureRenderer.drawAll() [FurnitureRenderer.ts:99]
          ├─ Clear existing furniture groups (bim, pillar, stair, wall, door)
          ├─ Loop qua this.furniture array
          └─ Nếu item.type === 'door':
             └─ this.drawDoor(item) [FurnitureRenderer.ts:264]
                ├─ Tạo doorGroup từ createDoorGroup():
                │  └─ DrawingHelper.createDoorGroup() [line 125]
                │     ├─ Switch case based on type (doorType.key):
                │     │  ├─ case 'door_western_single_hinged':
                │     │  │  └─ create_door_western_single_hinged_group()
                │     │  ├─ case 'door_western_double_hinged':
                │     │  │  └─ create_door_western_double_hinged_group()
                │     │  └─ default: single door
                │     └─ Return Konva.Group
                ├─ Set attributes (id, listening, draggable)
                ├─ Add event handlers:
                │  ├─ 'click' → emit 'door-selected'
                │  └─ 'dragend' → emit 'door-dragged'
                └─ this.konvaGroup.add(doorGroup)  // ✅ Add vào furniture group
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:368-385`
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:99-132, 264-301`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:125-153`

---

### 6. Vẽ door group chi tiết

```
DrawingHelper.createDoorGroup(options: DoorGroupOptions)
    ├─ Extract: x, y, width, height, type (doorType.key), scale
    ├─ Tính scaled coordinates:
    │  ├─ scaledX = x / scale
    │  └─ scaledY = -y / scale (invert Y)
    ├─ Tạo Konva.Group với:
    │  x: scaledX,
    │  y: scaledY,
    │  scaleX: 1/scale,
    │  scaleY: -1/scale,
    │  name: `${type}-group` (e.g., 'door_western_single_hinged-group')
    └─ Switch case based on type:
       ├─ case 'door_western_single_hinged':
       │  └─ create_door_western_single_hinged_group(group, width, height, strokeWidth)
       │     ├─ Tạo Rect (background với stroke)
       │     └─ Tạo 1 Arc (90 degree, rotation: 180)
       ├─ case 'door_western_double_hinged':
       │  └─ create_door_western_double_hinged_group(group, width, height, strokeWidth)
       │     ├─ Tạo Rect (background với stroke)
       │     └─ Tạo 2 Arcs (mỗi cái 90 degree)
       └─ default:
          └─ Single door (fallback)
```

**Files:**
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:125-153`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:43-118` (helper functions)

**Important Notes:**
- Coordinate conversion: `x / scale` và `-y / scale` (invert Y-axis)
- Scale: `scaleX: 1/scale`, `scaleY: -1/scale` (invert Y)
- Single door: 1 Arc (90 degree, rotation: 180)
- Double door: 2 Arcs (90 degree và 270 degree với clockwise: true)
- Door group được add vào furniture group (not openings group)

---

## Data Flow Summary

```
DoorType (from Sidebar, with key property)
    ↓
createDoorConfig(doorType) → config with createDataCallback (includes doorType.key)
    ↓
PlaceableDrawingHelper → User clicks canvas
    ↓
createDataCallback(pos) → doorData (includes doorType: doorType.key)
    ↓
Event 'door-created' → payload.element = doorData
    ↓
Page2D.handleDoorCreated() → Add door to FloorPlan model ✅
    ↓
floorPlan.addOpening(doorData) → this.openings.push(...)
    ↓
getFlattenedActiveElementsForViewer() → Add door to furniture list ✅
    ↓
flattenedData.furniture.push({ type: 'door', ...doorData })
    ↓
FurnitureRenderer.updateFurniture() → this.furniture = furniture ✅
    ↓
FurnitureRenderer.drawAll() → drawDoor() → createDoorGroup() ✅
    ↓
doorGroup added to furniture group (this.konvaGroup) ✅
    ↓
Konva.Group on canvas (in furniture layer)
```

**✅ Đã được sửa:** Door được add vào FloorPlan model, furniture list, và render qua FurnitureRenderer!

---

## Key Components

### DoorType Interface
**Location:** `demo-webcad/app/2d/components/SidebarLeft.tsx`

```typescript
interface DoorType {
  id: number;
  key: string;         // Unique key (e.g., 'door_western_single_hinged')
  name: string;
  image: string;
  width?: number;
  height?: number;
  thickness?: number;
}
```

### Door Data Structure
**Location:** Created in `createDoorConfig.createDataCallback`

```typescript
{
  identifier: string;        // Unique ID
  name: string;              // Door name
  type: 'opening';           // Type identifier
  dimensions: [number, number, number];  // [width, thickness, height]
  transform: number[];       // 16-element transform matrix
  x: number;                 // X position in meters
  y: number;                 // Y position in meters
  category: { opening: { isOpen: boolean, swingAngle: number } };
  story: string;             // Story/floor identifier
  parentIdentifier: string | null;  // Room ID if attached to room
  doorType: string;          // doorType.key (e.g., 'door_western_single_hinged')
}
```

---

## Event Flow

1. **door-created**: Emitted when user clicks canvas to place door
   - **Payload:** `{ element: DoorData, elementType: PlaceableConfig }`
   - **Handler:** `handleDoorCreated()` in `page.tsx` (add to FloorPlan model) ✅
   - **Flow:** Extract doorData → `floorPlan.addOpening()` → reload & render

2. **door-selected**: Emitted when user clicks on existing door
   - **Payload:** `{ doorId: string, doorData: RawOpening }`
   - **Handler:** Selection logic trong `page.tsx`

3. **door-deselected**: Emitted when user deselects door
   - **Payload:** `{ doorId: string }`
   - **Handler:** Selection logic trong `page.tsx`

4. **opening-moved**: Emitted when user drags door to new position
   - **Payload:** `{ id: string, x: number, y: number, door: RawOpening, roomId: string | null }`
   - **Handler:** Update position in FloorPlan model

5. **opening-context-menu**: Emitted when user right-clicks on door
   - **Payload:** `{ openingId: string, openingData: RawOpening, top: number, left: number }`
   - **Handler:** Show context menu trong `page.tsx`

---

## Coordinate System

- **Model Coordinates (FloorPlan):** Meters, Y-axis up
- **Canvas Coordinates (Konva):** Pixels, Y-axis down
- **Conversion:**
  - `scaledX = x / scale` (meters → pixels)
  - `scaledY = -y / scale` (invert Y-axis)
  - `scaleX = 1/scale`, `scaleY = -1/scale`

---

## Important Notes

1. **Door Storage:** 
   - Standalone doors: stored in `FloorPlan.openings` array
   - Room doors: stored in `Room.doors` array (attached to room)

2. **Rendering:** 
   - Standalone doors (user-drawn): rendered by `FurnitureRenderer` through `furniture` array ✅
   - Room doors: rendered by `OpeningRenderer` through `data.openings` array
   - Door groups are added to `furniture` group (Konva.Group) ✅

3. **Selection:** Door selection uses `id` or `identifier` property

4. **User-drawn vs JSON doors:** 
   - User-drawn: có `x`, `y` properties trực tiếp, added to furniture list
   - JSON: sử dụng `transform` matrix, rendered via OpeningRenderer

5. **Door Types:** 
   - Determined by `doorType.key` (e.g., 'door_western_single_hinged', 'door_western_double_hinged')
   - Single door: 1 Arc (90 degree, rotation: 180)
   - Double door: 2 Arcs (90 degree và 270 degree với clockwise: true)

6. **Furniture List:** Doors with `doorType` property are automatically added to furniture list in `getFlattenedActiveElementsForViewer()` ✅

---

## ✅ Đã được sửa - Changes Summary

**Các thay đổi đã thực hiện:**

1. **✅ Thêm `handleDoorCreated` trong `page.tsx`:**
   - Extract doorData từ payload
   - Add door vào FloorPlan model: `floorPlan.addOpening(doorData)`
   - Reload và render lại viewer

2. **✅ Update `getFlattenedActiveElementsForViewer()` trong `FloorPlan.ts`:**
   - Thêm logic để add standalone doors (có `doorType`) vào furniture list
   - Door được thêm với `type: 'door'` và các properties cần thiết

3. **✅ Update `FurnitureRenderer.ts`:**
   - Thêm method `drawDoor()` để render door
   - Update `drawAll()` để render door cùng các furniture khác
   - Door group được add vào furniture group

4. **✅ Update `DrawingHelper.ts`:**
   - `createDoorConfig()` sử dụng `doorType.key` thay vì 'single'/'double'
   - `createDoorGroup()` sử dụng switch case dựa trên `type` (doorType.key)
   - Tạo helper functions: `create_door_western_single_hinged_group()` và `create_door_western_double_hinged_group()`

5. **✅ Update `SidebarLeft.tsx`:**
   - Thêm `key` property vào DoorType interface
   - Update door items với key (e.g., 'door_western_single_hinged')

6. **✅ Xóa handler cũ trong `FloorPlanViewer.ts`:**
   - Xóa `handleDoorCreated()` vì đã xử lý trong `page.tsx`

