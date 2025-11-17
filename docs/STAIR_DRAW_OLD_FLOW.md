# Stair Drawing Flow - Current Implementation

## Overview
Flow vẽ stair sử dụng React/Next.js frontend và FloorPlanViewer backend, tương tự như flow draw BIM, Pillar, Wall, Door. Stair được vẽ bằng cách click vào canvas (click-to-place). Flow này đã được unified với các furniture types khác thông qua `enableEquipmentDrawing()`.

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
handleStairClick(stairType: StairType) [line 333]
    ├─ Toggle selection (nếu đã chọn thì bỏ chọn)
    ├─ Clear room selection
    └─ onDrawEquipment(newStairType) callback
       ↓
Page2D.tsx: handleDrawEquipment(furnitureType: FurnitureType | null) [line 972]
    ├─ Nếu furnitureType tồn tại:
    │  └─ viewerRef.current.enableEquipmentDrawing(furnitureType)
    └─ Nếu furnitureType = null (deselect):
       └─ viewerRef.current.disableEquipmentDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx:333-347`
- `demo-webcad/app/2d/page.tsx:972-985`

**StairType Interface:**
```typescript
interface StairType {
  id?: number;      // Optional ID for UI selection
  key: string;      // Unique key (e.g., 'stair_straight', 'stair_u_turn', etc.)
  name: string;     // Display name
  imagePath?: string; // Path to stair image
  width?: number;   // Optional width in pixels (default: 200)
  height?: number;  // Optional height in pixels (default: 300)
}
```

---

### 2. Kích hoạt chế độ vẽ stair (Unified Equipment Drawing)

```
FloorPlanViewer.enableEquipmentDrawing(furnitureType) [line 1142]
    ├─ Kiểm tra stage/layers sẵn sàng
    ├─ Khởi tạo PlaceableDrawingHelper nếu chưa có
    ├─ Disable room drawing mode
    ├─ Disable stage dragging
    ├─ Disable room dragging
    ├─ Route dựa trên furnitureType.key:
    │  └─ Nếu key.startsWith('stair_'):
    │     └─ Gọi enableStairDrawing(furnitureType) [line 1237]
    │        ├─ Tạo config từ createStairConfig(stairType)
    │        │  └─ DrawingHelper.createStairConfig(stairType) [line 648]
    │        │     ├─ Extract name, imagePath từ stairType
    │        │     ├─ Set width = stairType.width || 200 (default)
    │        │     ├─ Set height = stairType.height || 300 (default)
    │        │     └─ Tạo createDataCallback để tạo stair data khi click
    │        ├─ Tạo PlaceableConfig với eventName: 'furniture-created'
    │        ├─ Tạo previewGroup từ createGroup() với stair image
    │        └─ Enable PlaceableDrawingHelper với config và previewGroup
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:1142-1201, 1237-1265`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:648-671`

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
    └─ Emit event 'furniture-created' với payload:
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
  transform: [1,0,0,0, 0,1,0,0, 0,0,1,0, 100,0,-200,1] // Matrix4 array
}
```

---

### 4. Xử lý furniture-created event (Unified Handler)

```
EventBus emits 'furniture-created' event
    ↓
Page2D.tsx: handleFurnitureCreated(payload) [line 217]
    ├─ Extract furnitureData từ payload.element
    ├─ Determine furnitureType từ furnitureData.type
    ├─ Nếu furnitureType === 'stair':
    │  └─ Add stair vào FloorPlan model:
    │     └─ floorPlanRef.current.addStair(furnitureData) [FloorPlan.ts:365]
    │        └─ this.stairs.push(stair)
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
    ├─ Render:
    │  └─ viewerRef.current.render(true)
    └─ Disable drawing mode:
       └─ viewerRef.current.disableEquipmentDrawing()
```

**Files:**
- `demo-webcad/app/2d/page.tsx:217-253`
- `src/FloorPlan/domain/models/FloorPlan.ts:365-367, 419-575`

---

### 5. Render stair lên canvas

```
FloorPlanViewer.loadData(flattenedData)
    ├─ Update this.data với flattenedData
    └─ Gọi renderers để update data
       ↓
FurnitureRenderer.updateFurniture(flattenedData.furniture) [line 167]
    └─ this.furniture = furniture
       ↓
FloorPlanViewer.render() → FurnitureRenderer.drawAll() [line 173]
    ↓
FurnitureRenderer.drawAll() [line 173]
    ├─ Clear existing furniture groups (.stair-group, .bim-group, etc.)
    └─ Loop qua this.furniture:
       ├─ Nếu item.type === 'stair':
       │  └─ Gọi drawFurnitureItem(item) → case 'stair' [line 261]
       │     └─ Gọi drawStair(item as StairData)
       ├─ Nếu item.type === 'bim':
       │  └─ Gọi drawFurnitureItem(item) → case 'bim'
       ├─ Nếu item.type === 'pillar':
       │  └─ Gọi drawFurnitureItem(item) → case 'pillar'
       └─ Nếu item.type === 'wall':
          └─ Gọi drawFurnitureItem(item) → case 'wall'
```

**Files:**
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:167-236, 242-280`

---

### 6. Vẽ stair lên Konva canvas

```
FurnitureRenderer.drawFurnitureItem(furnitureData) → case 'stair' [line 261]
    ├─ Extract imagePath từ furnitureData.imagePath hoặc default
    ├─ Extract rotation từ transform matrix (nếu có)
    ├─ Tạo Konva Group từ createGroup():
    │  └─ DrawingHelper.createGroup() → createStairGroup() [line 328]
    │     └─ createStairGroup(options) [line 328]
    │        ├─ Tính scaledX = x / scale
    │        ├─ Tính scaledY = -y / scale (invert Y)
    │        ├─ Tạo Konva.Group với:
    │        │  x: scaledX,
    │        │  y: scaledY,
    │        │  scaleX: 1/scale,
    │        │  scaleY: -1/scale,
    │        │  name: 'stair-group',
    │        │  id: identifier
    │        ├─ Tạo temporary rect (stair-rect-temp) để hiển thị trước khi image load
    │        ├─ Load image (async):
    │        │  ├─ img.onload:
    │        │  │  ├─ Tính baseWidth = imgWidth / 2
    │        │  │  ├─ Tính baseHeight = imgHeight / 2
    │        │  │  ├─ Tạo backgroundRect (transparent với red border)
    │        │  │  ├─ Tạo stairImage với actual dimensions
    │        │  │  ├─ Remove temp rect
    │        │  │  ├─ Add vào group
    │        │  │  └─ Emit 'stair-image-loaded' event
    │        │  └─ img.onerror:
    │        │     └─ Add text fallback '🪜'
    │        └─ Return group
    ├─ Apply rotation nếu có (từ transform matrix)
    ├─ Set attributes:
    │  ├─ id: stair.identifier || stair.id
    │  ├─ listening: true
    │  └─ draggable: true
    ├─ Add event handlers:
    │  ├─ 'click' → emit 'furniture-selected' event
    │  └─ 'dragend' → emit 'furniture-dragged' event với new position
    └─ Add group vào this.konvaGroup
```

**Files:**
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:261-279`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts:328-462`

**Important Notes:**
- Coordinate conversion: `x / scale` và `-y / scale` (invert Y-axis)
- Scale: `scaleX: 1/scale`, `scaleY: -1/scale` (invert Y)
- Image dimensions: `baseWidth = imgWidth / 2`, `baseHeight = imgHeight / 2`
- Rotation: Extracted from transform matrix using `Math.atan2(transform[8], transform[10])`

---

## Data Flow Summary

```
StairType (from Sidebar)
    ↓
handleDrawEquipment() → enableEquipmentDrawing()
    ↓
enableStairDrawing() → createStairConfig() → config with createDataCallback
    ↓
PlaceableDrawingHelper → User clicks canvas
    ↓
createDataCallback(pos) → stairData
    ↓
Event 'furniture-created' → payload.element = stairData
    ↓
handleFurnitureCreated() → floorPlan.addStair(stairData)
    ↓
floorPlan.getFlattenedActiveElementsForViewer() → furniture array
    ↓
FurnitureRenderer.drawFurnitureItem() → case 'stair' → createStairGroup()
    ↓
Konva.Group on canvas
```

---

## Key Components

### StairType Interface
**Location:** `src/FloorPlan/types/StairType.ts`

```typescript
export interface StairType {
  id?: number;        // Optional ID for UI selection
  key: string;        // Unique key identifier (must start with 'stair_')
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

1. **furniture-created**: Emitted when user clicks canvas to place stair (unified event for all furniture types)
   - **Payload:** `{ element: StairData, elementType: PlaceableConfig }`
   - **Handler:** `handleFurnitureCreated()` in `page.tsx`

2. **furniture-selected**: Emitted when user clicks on existing stair (unified event)
   - **Payload:** `{ id: string, type: string }`
   - **Handler:** Selection logic in `page.tsx`

3. **furniture-dragged**: Emitted when user drags stair to new position (unified event)
   - **Payload:** `{ id: string, type: string, x: number, y: number }`
   - **Handler:** Update position in FloorPlan model

4. **stair-image-loaded**: Custom event emitted when stair image finishes loading
   - **Payload:** `{ identifier: string, group: Konva.Group }`
   - **Handler:** Update transformer size if stair is selected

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

1. **Unified Flow:** Stair drawing now uses the unified `enableEquipmentDrawing()` method, shared with door, bim, pillar, and wall drawing
2. **Event Name:** Uses `'furniture-created'` event instead of `'stair-created'` for consistency
3. **Handler:** Uses unified `handleFurnitureCreated()` handler that routes based on `furnitureData.type`
4. **Stair Storage:** Stairs are stored in `FloorPlan.stairs` array, not in rooms
5. **Rendering:** All stairs are rendered by `FurnitureRenderer` through `furniture` array
6. **Selection:** Stair selection uses unified `'furniture-selected'` event
7. **Image Loading:** Stair images are loaded asynchronously, fallback to text if fails
8. **Default Dimensions:** If `width`/`height` not provided, defaults to 200x300 pixels
9. **Rotation Support:** Rotation is extracted from transform matrix and applied to the group
10. **Key Requirement:** Stair type key must start with `'stair_'` to be routed correctly in `enableEquipmentDrawing()`

---

## Migration Notes

### Deprecated Methods
- `enableStairDrawing()` - Now called internally by `enableEquipmentDrawing()`
- `handleDrawStair()` - Deprecated, use `handleDrawEquipment()` instead
- `'stair-created'` event - Replaced by unified `'furniture-created'` event

### Backward Compatibility
- Old `handleDrawStair()` still works but internally calls `handleDrawEquipment()`
- Old `onDrawStair` callback still supported but `onDrawEquipment` is preferred
