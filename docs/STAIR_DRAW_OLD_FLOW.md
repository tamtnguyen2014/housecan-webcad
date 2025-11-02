# Stair Drawing Flow - Current Implementation

## Overview
Flow vẽ stair sử dụng React/Next.js frontend và FloorPlanViewer backend, tương tự như flow draw BIM, Pillar, Wall. Stair được vẽ bằng cách click vào canvas (click-to-place).

## Architecture

### Frontend (React/Next.js)
- **Page Component**: `demo-webcad/app/2d/page.tsx`
- **Sidebar Component**: `demo-webcad/app/2d/components/SidebarLeft.tsx`

### Backend (TypeScript/FloorPlan)
- **Viewer**: `src/FloorPlan/presentation/FloorPlanViewer.ts`
- **Helpers**: 
  - `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts`
  - `src/FloorPlan/presentation/drawing/DrawingHelper.ts`
- **Renderer**: `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts`
- **Model**: `src/FloorPlan/domain/models/FloorPlan.ts`

---

## Complete Flow Diagram

### 1. UI Trigger - User chọn loại stair

```
SidebarLeft.tsx (React Component)
    ↓
User click vào stair type button trong sidebar
    ↓
handleStairClick(stairType: StairType) [line 332]
    ├─ Toggle selection (nếu đã chọn thì bỏ chọn)
    ├─ Clear room/door selection
    └─ onDrawStair(newStairType) callback
       ↓
Page2D.tsx: handleDrawStair(stairType: StairType | null) [line 372]
    ├─ Nếu stairType tồn tại:
    │  └─ viewerRef.current.enableStairDrawing(stairType)
    └─ Nếu stairType = null (deselect):
       └─ viewerRef.current.disableStairDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx:332-344`
- `demo-webcad/app/2d/page.tsx:372-383`

**StairType Interface:**
```typescript
interface StairType {
  id?: number;      // Optional ID for UI selection
  key: string;      // Unique key (e.g., 'straight', 'u_turn', etc.)
  name: string;     // Display name
  imagePath?: string; // Path to stair image
  width?: number;   // Optional width in pixels (default: 200)
  height?: number;  // Optional height in pixels (default: 300)
}
```

---

### 2. Kích hoạt chế độ vẽ stair

```
FloorPlanViewer.enableStairDrawing(stairType) [line 1084]
    ├─ Kiểm tra stage/layers sẵn sàng
    ├─ Khởi tạo PlaceableDrawingHelper nếu chưa có
    ├─ Disable room/door drawing modes
    ├─ Disable stage dragging
    ├─ Tạo config từ createStairConfig(stairType)
    │  └─ DrawingHelper.createStairConfig(stairType) [line 318]
    │     ├─ Extract name, imagePath từ stairType
    │     ├─ Set width = stairType.width || 200 (default)
    │     ├─ Set height = stairType.height || 300 (default)
    │     └─ Tạo createDataCallback để tạo stair data khi click
    ├─ Tạo PlaceableConfig với eventName: 'stair-created'
    ├─ Tạo previewGroup từ createGroup() với stair image
    └─ Enable PlaceableDrawingHelper với config và previewGroup
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:1084-1134`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:318-339`

**createStairConfig Output:**
```typescript
{
  type: 'stair',
  name: string,
  imagePath?: string,
  width: number,
  height: number,
  createDataCallback: (pos: Point) => ({
    identifier: string,
    name: string,
    type: 'stair',
    x: number,
    y: number,
    imagePath?: string,
    transform: number[] // 16-element matrix
  })
}
```

---

### 3. User click vào canvas để đặt stair

```
User click vào canvas
    ↓
PlaceableDrawingHelper.handleMouseDown() [line 78]
    ├─ Lấy position từ getStagePosition()
    └─ Gọi placeElement(pos)
       ↓
PlaceableDrawingHelper.placeElement(pos) [line 101]
    ├─ Gọi config.createDataCallback(pos) để tạo stair data
    └─ Emit event 'stair-created' với payload:
       {
         element: stairData,  // Data từ createDataCallback
         elementType: config  // PlaceableConfig
       }
```

**Files:**
- `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts:78-110`

**Stair Data Structure (từ createDataCallback):**
```typescript
{
  identifier: 'stair_1234567890_abc123',
  name: '直階段',
  type: 'stair',
  x: 100,        // Position in meters
  y: -200,       // Position in meters (negative Y)
  imagePath: '/Icon/Stair_PNG/straight_up.png',
  transform: [1,0,0,0, 0,1,0,0, 0,0,1,0, 100,0,-200,1] // Matrix4
}
```

---

### 4. Xử lý stair-created event

```
EventBus emits 'stair-created' event
    ↓
Page2D.tsx: handleStairCreated(payload) [line 187]
    ├─ Extract stairData từ payload.element
    ├─ Add stair vào FloorPlan model:
    │  └─ floorPlanRef.current.addStair(stairData) [FloorPlan.ts:365]
    │     └─ this.stairs.push(stair)
    ├─ Lấy flattened data:
    │  └─ currentFloorPlan.getFlattenedActiveElementsForViewer()
    │     └─ FloorPlan.getFlattenedActiveElementsForViewer() [line 419]
    │        ├─ Loop qua rooms để add walls, doors, windows, openings
    │        ├─ Loop qua this.stairs để add vào furniture array:
    │        │  flattenedData.furniture.push({
    │        │    ...stair,
    │        │    type: 'stair',
    │        │    transform: stair.transform || default,
    │        │    id: stair.identifier || stair.id
    │        │  })
    │        ├─ Loop qua this.bims, this.pillars, this.walls
    │        └─ Return FlattenedData
    ├─ Load data vào viewer:
    │  └─ viewerRef.current.loadData(flattenedData)
    └─ Render:
       └─ viewerRef.current.render(true)
```

**Files:**
- `demo-webcad/app/2d/page.tsx:187-206`
- `src/FloorPlan/domain/models/FloorPlan.ts:365-367, 419-575`

---

### 5. Render stair lên canvas

```
FloorPlanViewer.loadData(flattenedData)
    ├─ Update this.data với flattenedData
    └─ Gọi renderers để update data
       ↓
FurnitureRenderer.updateFurniture(flattenedData.furniture) [line 50]
    └─ this.furniture = furniture
       ↓
FloorPlanViewer.render() → FurnitureRenderer.drawAll() [line 99]
    ↓
FurnitureRenderer.drawAll() [line 99]
    ├─ Clear existing furniture groups (.stair-group, .bim-group, etc.)
    └─ Loop qua this.furniture:
       ├─ Nếu item.type === 'stair':
       │  └─ Gọi drawStair(item as StairData) [line 57]
       ├─ Nếu item.type === 'bim':
       │  └─ Gọi drawBim(item)
       ├─ Nếu item.type === 'pillar':
       │  └─ Gọi drawPillar(item)
       └─ Nếu item.type === 'wall':
          └─ Gọi drawWall(item)
```

**Files:**
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:57-128`

---

### 6. Vẽ stair lên Konva canvas

```
FurnitureRenderer.drawStair(stair: StairData) [line 57]
    ├─ Lấy imagePath từ stair.imagePath hoặc default
    ├─ Tạo Konva Group từ createGroup():
    │  └─ DrawingHelper.createGroup() [line 78]
    │     └─ createStairGroup(options) [line 173]
    │        ├─ Tính scaledX = x / scale
    │        ├─ Tính scaledY = -y / scale (invert Y)
    │        ├─ Tạo Konva.Group với:
    │        │  x: scaledX,
    │        │  y: scaledY,
    │        │  scaleX: 1/scale,
    │        │  scaleY: -1/scale,
    │        │  name: 'stair-group',
    │        │  id: identifier
    │        ├─ Load image (async):
    │        │  ├─ img.onload:
    │        │  │  ├─ Tính baseWidth = imgWidth / 2
    │        │  │  ├─ Tính baseHeight = imgHeight / 2
    │        │  │  ├─ Tạo backgroundRect (transparent với red border)
    │        │  │  ├─ Tạo stairImage với actual dimensions
    │        │  │  └─ Add vào group
    │        │  └─ img.onerror:
    │        │     └─ Add text fallback '🪜'
    │        └─ Return group
    ├─ Set attributes:
    │  ├─ id: stair.identifier || stair.id
    │  ├─ listening: true
    │  └─ draggable: true
    ├─ Add event handlers:
    │  ├─ 'click' → emit 'stair-selected' event
    │  └─ 'dragend' → emit 'stair-dragged' event với new position
    └─ Add group vào this.konvaGroup
```

**Files:**
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:57-94`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:173-259`

**Important Notes:**
- Coordinate conversion: `x / scale` và `-y / scale` (invert Y-axis)
- Scale: `scaleX: 1/scale`, `scaleY: -1/scale` (invert Y)
- Image dimensions: `baseWidth = imgWidth / 2`, `baseHeight = imgHeight / 2`

---

## Data Flow Summary

```
StairType (from Sidebar)
    ↓
createStairConfig() → config with createDataCallback
    ↓
PlaceableDrawingHelper → User clicks canvas
    ↓
createDataCallback(pos) → stairData
    ↓
Event 'stair-created' → payload.element = stairData
    ↓
handleStairCreated() → floorPlan.addStair(stairData)
    ↓
floorPlan.getFlattenedActiveElementsForViewer() → furniture array
    ↓
FurnitureRenderer.drawStair() → Konva.Group on canvas
```

---

## Key Components

### StairType Interface
**Location:** `src/FloorPlan/types/StairType.ts`

```typescript
export interface StairType {
  id?: number;        // Optional ID for UI selection
  key: string;        // Unique key identifier
  name: string;       // Display name
  imagePath?: string; // Path to stair image
  width?: number;     // Optional width (default: 200)
  height?: number;    // Optional height (default: 300)
}
```

### StairData Structure
**Location:** Created in `createStairConfig.createDataCallback`

```typescript
{
  identifier: string;    // Unique ID
  name: string;          // Stair name
  type: 'stair';         // Type identifier
  x: number;             // X position in meters
  y: number;             // Y position in meters
  imagePath?: string;    // Image path
  transform: number[]    // 16-element transform matrix
}
```

---

## Event Flow

1. **stair-created**: Emitted when user clicks canvas to place stair
   - **Payload:** `{ element: StairData, elementType: PlaceableConfig }`
   - **Handler:** `handleStairCreated()` in `page.tsx`

2. **stair-selected**: Emitted when user clicks on existing stair
   - **Payload:** `stairId: string`
   - **Handler:** Selection logic in `page.tsx`

3. **stair-dragged**: Emitted when user drags stair to new position
   - **Payload:** `{ id: string, x: number, y: number }`
   - **Handler:** Update position in FloorPlan model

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

1. **Stair Storage:** Stairs are stored in `FloorPlan.stairs` array, not in rooms
2. **Rendering:** All stairs are rendered by `FurnitureRenderer` through `furniture` array
3. **Selection:** Stair selection uses `key` property instead of `id`
4. **Image Loading:** Stair images are loaded asynchronously, fallback to text if fails
5. **Default Dimensions:** If `width`/`height` not provided, defaults to 200x300 pixels

