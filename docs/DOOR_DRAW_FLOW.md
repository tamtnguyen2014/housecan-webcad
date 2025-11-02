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
- **Renderer**: `src/FloorPlan/presentation/renderers/OpeningRenderer.ts`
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
    │  └─ DrawingHelper.createDoorConfig(doorType) [line 341]
    │     ├─ Xác định doorTypeValue: 'single' | 'double'
    │     ├─ Set width = doorType.width || default (50 cho single, 100 cho double)
    │     ├─ Set height = doorType.height || default (10)
    │     ├─ Set thickness = doorType.thickness || default (10)
    │     └─ Tạo createDataCallback để tạo door data khi click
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
  doorType: 'single' | 'double',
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
    doorType: 'single' | 'double'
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
  doorType: 'single' | 'double'
}
```

---

### 4. Xử lý door-created event

```
EventBus emits 'door-created' event
    ↓
FloorPlanViewer.handleDoorCreated(payload) [line 1072]
    └─ Chỉ re-render:
       └─ this.render(true)
```

**⚠️ VẤN ĐỀ:** `handleDoorCreated` trong `FloorPlanViewer` chỉ re-render mà không add door vào FloorPlan model!

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:1072-1077`

**Hiện tại:**
- Door được tạo và render tạm thời
- Nhưng KHÔNG được lưu vào `FloorPlan.openings` array
- Khi reload hoặc re-render, door sẽ mất

**Cần sửa:** Tương tự như `handleStairCreated`, cần thêm handler trong `page.tsx` để:
1. Extract doorData từ payload.element
2. Add door vào FloorPlan model: `floorPlan.addOpening(doorData)`
3. Reload và render lại

---

### 5. Render door lên canvas

```
FloorPlanViewer.render()
    ├─ Kiểm tra this.data.openings có data không
    └─ Nếu có:
       ├─ Khởi tạo OpeningRenderer nếu chưa có
       └─ OpeningRenderer.drawAll() [line 142]
          ├─ Loop qua this.data.openings
          ├─ Extract position từ transform matrix hoặc x, y properties
          ├─ Xác định door dimensions
          ├─ Nếu có x, y properties (user-drawn door):
          │  └─ Sử dụng createDoorGroup() với x, y
          ├─ Nếu không (door từ JSON):
          │  └─ Sử dụng transform matrix
          └─ Thêm event handlers:
             ├─ 'click' → handleClick()
             ├─ 'dragstart' → handleDragStart()
             ├─ 'dragmove' → handleDragMove()
             ├─ 'dragend' → handleDragEnd()
             └─ 'contextmenu' → handleOpeningContextMenu()
```

**Files:**
- `src/FloorPlan/presentation/renderers/OpeningRenderer.ts:142-324`

---

### 6. Vẽ door lên Konva canvas

```
OpeningRenderer.drawSingleOpening(opening: RawOpening)
    ├─ Extract transform data từ transform matrix
    ├─ Lấy position:
    │  ├─ Nếu có x, y properties: sử dụng trực tiếp
    │  └─ Nếu không: extract từ transform matrix
    ├─ Xác định door dimensions (width, height)
    ├─ Tạo Konva Group từ createDoorGroup():
    │  └─ DrawingHelper.createDoorGroup() [line 43]
    │     ├─ Tính scaledX = x / scale
    │     ├─ Tính scaledY = -y / scale (invert Y)
    │     ├─ Tạo Konva.Group với:
    │     │  x: scaledX,
    │     │  y: scaledY,
    │     │  scaleX: 1/scale,
    │     │  scaleY: -1/scale,
    │     │  name: 'door-single-group' | 'door-double-group'
    │     ├─ Tạo Rect (background với stroke)
    │     ├─ Tạo Arc cho single door (cửa quay)
    │     └─ Tạo 2 Arc cho double door
    ├─ Set attributes:
    │  ├─ name: `opening-${opening.id}`
    │  ├─ id: opening.id
    │  ├─ listening: true
    │  └─ draggable: true
    └─ Add event handlers và add vào konvaGroup
```

**Files:**
- `src/FloorPlan/presentation/renderers/OpeningRenderer.ts:326-430`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:43-110`

**Important Notes:**
- Coordinate conversion: `x / scale` và `-y / scale` (invert Y-axis)
- Scale: `scaleX: 1/scale`, `scaleY: -1/scale` (invert Y)
- Single door: 1 Arc (90 degree)
- Double door: 2 Arcs (mỗi cái 90 degree)

---

## Data Flow Summary

```
DoorType (from Sidebar)
    ↓
createDoorConfig() → config with createDataCallback
    ↓
PlaceableDrawingHelper → User clicks canvas
    ↓
createDataCallback(pos) → doorData
    ↓
Event 'door-created' → payload.element = doorData
    ↓
FloorPlanViewer.handleDoorCreated() → CHỈ RE-RENDER ⚠️
    ↓
OpeningRenderer.drawAll() → Konva.Group on canvas
```

**⚠️ MISSING:** Door không được add vào FloorPlan model!

---

## Key Components

### DoorType Interface
**Location:** `demo-webcad/app/2d/components/SidebarLeft.tsx`

```typescript
interface DoorType {
  id: number;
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
  doorType: 'single' | 'double';
}
```

---

## Event Flow

1. **door-created**: Emitted when user clicks canvas to place door
   - **Payload:** `{ element: DoorData, elementType: PlaceableConfig }`
   - **Handler:** `handleDoorCreated()` in `FloorPlanViewer` (chỉ re-render)
   - **⚠️ MISSING:** Handler trong `page.tsx` để add vào FloorPlan model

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

1. **Door Storage:** Doors are stored in `FloorPlan.openings` array (standalone) hoặc trong `Room.doors` array (attached to room)
2. **Rendering:** All doors are rendered by `OpeningRenderer` through `data.openings` array
3. **Selection:** Door selection uses `id` property
4. **User-drawn vs JSON doors:** 
   - User-drawn: có `x`, `y` properties trực tiếp
   - JSON: sử dụng `transform` matrix
5. **Door Types:** Single (1 arc) và Double (2 arcs)

---

## ⚠️ Vấn đề cần sửa

**Vấn đề:** `handleDoorCreated` trong `FloorPlanViewer` chỉ re-render mà không add door vào FloorPlan model.

**Giải pháp:** Thêm handler `handleDoorCreated` trong `page.tsx` tương tự như `handleStairCreated`:

```typescript
const handleDoorCreated = (payload: any) => {
  console.log('🚪 Door created:', payload);
  
  const currentFloorPlan = floorPlanRef.current;
  if (!currentFloorPlan || !viewerRef.current) return;
  
  // Extract door data from payload
  const doorData = payload.element;
  if (!doorData) return;
  
  // Add door to FloorPlan model
  currentFloorPlan.addOpening(doorData);
  
  // Reload and render
  const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
  viewerRef.current.loadData(
    flattenedData as Parameters<typeof viewerRef.current.loadData>[0]
  );
  viewerRef.current.render(true);
};
```

Và đăng ký listener trong `useEffect`:
```typescript
eventBus.on('door-created', handleDoorCreated);
```

