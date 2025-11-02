# Furniture Drawing Flow - Unified Implementation

## Overview
Flow vẽ furniture (stair, door, bim, pillar, wall) sử dụng React/Next.js frontend và FloorPlanViewer backend. Tất cả furniture types sử dụng cùng một flow thống nhất với unified events (`furniture-created`, `furniture-dragged`, `furniture-selected`). Furniture được vẽ bằng cách click vào canvas (click-to-place).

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

### 1. UI Trigger - User chọn loại furniture

```
SidebarLeft.tsx (React Component)
    ↓
User click vào furniture type button trong sidebar
    ├─ Stair: handleStairClick(stairType: StairType)
    ├─ Door: handleDoorClick(doorType: DoorType)
    └─ Equipment: handleEquipmentClick(equipmentType: EquipmentType)
       ↓
Page2D.tsx: Handler functions
    ├─ handleDrawStair(stairType: StairType | null)
    ├─ handleDrawDoor(doorType: DoorType | null)
    └─ handleDrawEquipment(equipmentType: EquipmentType | null)
       ↓
FloorPlanViewer methods
    ├─ enableStairDrawing(stairType)
    ├─ enableDoorDrawing(doorType)
    └─ enableEquipmentDrawing(equipmentType)
       └─ Routes to: enableBimDrawing() | enablePillarDrawing() | enableWallDrawing()
```

**Files:**
- `demo-webcad/app/2d/components/SidebarLeft.tsx`
- `demo-webcad/app/2d/page.tsx`
- `src/FloorPlan/presentation/FloorPlanViewer.ts`

**Type Interfaces:**

```typescript
// StairType
interface StairType {
  id?: number;
  key: string;        // Unique key (e.g., 'straight', 'u_turn')
  name: string;
  imagePath?: string;
  width?: number;     // Optional (default: 200)
  height?: number;    // Optional (default: 300)
}

// DoorType
interface DoorType {
  id: number;
  key: string;        // Unique key (e.g., 'door_western_single_hinged')
  name: string;
  image: string;      // Legacy, should be imagePath
}

// EquipmentType
interface EquipmentType {
  id?: number;
  key: string;        // Unique key ('bim', 'pillar', 'wall')
  name: string;
  width?: number;
  height?: number;
  size?: number;      // For pillar
  thickness?: number; // For wall
  imagePath?: string;
}
```

---

### 2. Kích hoạt chế độ vẽ furniture

```
FloorPlanViewer.enable*Drawing(type)
    ├─ Kiểm tra stage/layers sẵn sàng
    ├─ Khởi tạo PlaceableDrawingHelper nếu chưa có
    ├─ Disable room drawing mode
    ├─ Disable stage dragging
    ├─ Disable room dragging
    ├─ Tạo config từ create*Config(type)
    │  └─ DrawingHelper.create*Config(type)
    │     ├─ Extract dimensions từ type
    │     └─ Tạo createDataCallback để tạo furniture data khi click
    ├─ Tạo PlaceableConfig với eventName: 'furniture-created'
    ├─ Tạo previewGroup từ createGroup() với preview shape
    └─ Enable PlaceableDrawingHelper với config và previewGroup
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts`
- `src/FloorPlan/presentation/drawing/DrawingHelper.ts`

**Config Factories:**

```typescript
// createStairConfig
{
  type: 'stair',
  name: string,
  imagePath?: string,
  width: number,
  height: number,
  createDataCallback: (pos: Point) => StairData
}

// createDoorConfig
{
  type: 'door',
  name: string,
  width: number,
  height: number,
  thickness: number,
  doorType: string,  // doorType.key
  createDataCallback: (pos: Point) => DoorData
}

// createBimConfig / createPillarConfig / createWallConfig
{
  type: 'bim' | 'pillar' | 'wall',
  name: string,
  width: number,
  height: number,
  createDataCallback: (pos: Point) => FurnitureData
}
```

---

### 3. User click vào canvas để đặt furniture

```
User click vào canvas
    ↓
PlaceableDrawingHelper.handleMouseDown() [line 78]
    ├─ Lấy position từ getStagePosition()
    └─ Gọi placeElement(pos)
       ↓
PlaceableDrawingHelper.placeElement(pos) [line 101]
    ├─ Gọi config.createDataCallback(pos) để tạo furniture data
    │  └─ createDataCallback(pos: Point) returns FurnitureData
    └─ Emit event 'furniture-created' với payload:
       {
         element: furnitureData,  // Data từ createDataCallback
         elementType: config       // PlaceableConfig
       }
```

**Files:**
- `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts:101-110`

**Payload Structure:**

```typescript
// furniture-created event payload
{
  element: {
    identifier: string,    // Unique ID (e.g., 'door_1234567890_abc123')
    name: string,          // Furniture name
    type: 'stair' | 'door' | 'bim' | 'pillar' | 'wall',
    x: number,             // X position in meters
    y: number,             // Y position in meters
    width?: number,        // Width (for door, bim, wall)
    height?: number,       // Height (for door, bim, wall)
    size?: number,         // Size (for pillar)
    thickness?: number,    // Thickness (for wall)
    imagePath?: string,    // Image path (for stair)
    doorType?: string,     // Door type key (for door)
    dimensions?: number[], // Dimensions array (for door)
    transform: number[],   // 16-element transform matrix
    // ... other properties specific to type
  },
  elementType: PlaceableConfig  // Config used to create this element
}
```

---

### 4. Xử lý furniture-created event

```
EventBus emits 'furniture-created' event
    ↓
Page2D.tsx: handleFurnitureCreated(payload) [line 189]
    ├─ Extract furnitureData = payload.element
    ├─ Determine furnitureType = furnitureData.type
    ├─ Add furniture to FloorPlan model based on type:
    │  ├─ type === 'stair' → currentFloorPlan.addStair(furnitureData)
    │  ├─ type === 'door' → currentFloorPlan.addOpening(furnitureData)
    │  ├─ type === 'bim' → currentFloorPlan.addBim(furnitureData)
    │  ├─ type === 'pillar' → currentFloorPlan.addPillar(furnitureData)
    │  └─ type === 'wall' → currentFloorPlan.addStandaloneWall(furnitureData)
    ├─ Reload data: getFlattenedActiveElementsForViewer()
    ├─ Load data vào viewer: viewerRef.current.loadData(flattenedData)
    └─ Render: viewerRef.current.render(true)
```

**Files:**
- `demo-webcad/app/2d/page.tsx:189-224`
- `src/FloorPlan/domain/models/FloorPlan.ts`

**State Management:**

```typescript
// FloorPlan Model State
floorPlan.stairs: StairData[]      // Stairs array
floorPlan.openings: ArchitecturalElement[]  // Doors (with doorType property)
floorPlan.bims: FurnitureData[]    // BIMs array
floorPlan.pillars: FurnitureData[] // Pillars array
floorPlan.walls: FurnitureData[]   // Standalone walls array
```

---

### 5. Chuyển đổi dữ liệu cho rendering

```
FloorPlan.getFlattenedActiveElementsForViewer()
    ├─ Iterate through stairs → push to flattenedData.furniture
    ├─ Iterate through bims → push to flattenedData.furniture
    ├─ Iterate through pillars → push to flattenedData.furniture
    ├─ Iterate through walls → push to flattenedData.furniture
    └─ Iterate through openings (doors) → push to flattenedData.furniture
       ↓
flattenedData.furniture: FurnitureData[]
    [
      { type: 'stair', ...stairData },
      { type: 'door', ...doorData },
      { type: 'bim', ...bimData },
      { type: 'pillar', ...pillarData },
      { type: 'wall', ...wallData }
    ]
```

**Files:**
- `src/FloorPlan/domain/models/FloorPlan.ts:538-598`

**FlattenedData Structure:**

```typescript
interface FlattenedData {
  rooms: RoomData[];
  walls: any[];
  doors: any[];
  windows: any[];
  openings: any[];
  objects: any[];
  furniture: FurnitureData[];  // Unified array for all furniture types
}
```

---

### 6. Render furniture lên canvas

```
FloorPlanViewer.loadData(flattenedData)
    ├─ Store flattenedData.furniture to this.data.furniture
    └─ Call render()
       ↓
FloorPlanViewer.render()
    ├─ Update furnitureRenderer with new data
    └─ furnitureRenderer.updateFurniture(this.data.furniture)
       ↓
FurnitureRenderer.updateFurniture(furniture: FurnitureData[])
    └─ this.furniture = furniture
       ↓
FurnitureRenderer.drawAll()
    ├─ Clear existing furniture groups (bim, pillar, stair, wall, door)
    ├─ Iterate through this.furniture
    └─ For each item: this.drawFurnitureItem(item)
       ↓
FurnitureRenderer.drawFurnitureItem(furnitureData)
    ├─ Determine type from furnitureData.type
    ├─ Create Konva.Group based on type:
    │  ├─ 'stair' → createGroup({ type: 'stair', ... })
    │  ├─ 'door' → createDoorGroup({ ... })
    │  ├─ 'bim' → createGroup({ type: 'bim', ... })
    │  ├─ 'pillar' → createGroup({ type: 'pillar', ... })
    │  └─ 'wall' → createGroup({ type: 'wall', ... })
    ├─ Set attributes: id, listening: true, draggable: true
    ├─ Add click handler → emit 'furniture-selected' event
    ├─ Add dragend handler → emit 'furniture-dragged' event
    └─ Add group to konvaGroup
```

**Files:**
- `src/FloorPlan/presentation/FloorPlanViewer.ts:332-412`
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts`

---

## Event Flow - Unified Events

### furniture-created Event

**Emitted when:** User clicks canvas to place furniture

**Emitter:** `PlaceableDrawingHelper.placeElement()`

**Payload:**
```typescript
{
  element: {
    identifier: string,
    name: string,
    type: 'stair' | 'door' | 'bim' | 'pillar' | 'wall',
    x: number,
    y: number,
    // ... type-specific properties
  },
  elementType: PlaceableConfig
}
```

**Handler:** `page.tsx: handleFurnitureCreated()`

**Flow:**
```
furniture-created event
    ↓
handleFurnitureCreated(payload)
    ├─ Extract furnitureData = payload.element
    ├─ Determine type = furnitureData.type
    ├─ Add to FloorPlan model (stairs/openings/bims/pillars/walls)
    ├─ Reload flattenedData
    ├─ Load into viewer
    └─ Render
```

---

### furniture-dragged Event

**Emitted when:** User drags furniture to new position

**Emitter:** `FurnitureRenderer.drawFurnitureItem() -> dragend handler`

**Payload:**
```typescript
{
  id: string,        // Furniture identifier
  x: number,         // New X position (in meters, converted from canvas)
  y: number          // New Y position (in meters, converted from canvas)
}
```

**Handler:** `page.tsx: handleFurnitureDragged()`

**Flow:**
```
User drags furniture
    ↓
Konva.Group dragend event
    ↓
Calculate new position: x * 100, -y * 100 (convert from canvas to meters)
    ↓
Emit 'furniture-dragged' { id, x, y }
    ↓
handleFurnitureDragged(payload)
    ├─ Find furniture in flattenedData.furniture by id
    ├─ Get furnitureType from furniture item
    ├─ Find item in FloorPlan model array (stairs/openings/bims/pillars/walls)
    ├─ Update position: item.x = payload.x, item.y = payload.y
    ├─ Reload flattenedData
    ├─ Load into viewer
    └─ Render
```

---

### furniture-selected Event

**Emitted when:** User clicks on existing furniture

**Emitter:** `FurnitureRenderer.drawFurnitureItem() -> click handler`

**Payload:**
```typescript
{
  id: string,        // Furniture identifier
  type: string       // Furniture type ('stair' | 'door' | 'bim' | 'pillar' | 'wall')
}
```

**Handler:** `page.tsx: handleFurnitureSelected()`

**Flow:**
```
User clicks furniture
    ↓
Konva.Group click event
    ↓
Emit 'furniture-selected' { id, type }
    ↓
handleFurnitureSelected(payload)
    ├─ Set selectedElementId = payload.id
    ├─ Set selectedElementType = payload.type
    └─ Clear selectedRoomId
```

---

## Data Flow - Complete Lifecycle

### Creation Flow

```
1. User selects furniture type in SidebarLeft
   └─ State: selectedStairType | selectedDoorType | selectedEquipmentType
   
2. Handler calls FloorPlanViewer.enable*Drawing(type)
   └─ State: PlaceableDrawingHelper.config = PlaceableConfig
   
3. User clicks canvas
   └─ createDataCallback(pos) → furnitureData
   └─ Emit 'furniture-created' { element: furnitureData, elementType: config }
   
4. handleFurnitureCreated(payload)
   └─ Add furnitureData to FloorPlan model array
   └─ State: floorPlan.stairs/openings/bims/pillars/walls updated
   
5. getFlattenedActiveElementsForViewer()
   └─ Convert model arrays to flattenedData.furniture[]
   
6. viewer.loadData(flattenedData)
   └─ State: FloorPlanViewer.data.furniture = flattenedData.furniture
   
7. furnitureRenderer.updateFurniture(furniture)
   └─ State: FurnitureRenderer.furniture = furniture
   
8. furnitureRenderer.drawAll()
   └─ Create Konva.Groups for each furniture item
   └─ Add to konvaGroup (rendered on canvas)
```

### Drag Flow

```
1. User drags furniture on canvas
   └─ Konva.Group position changes
   
2. dragend event fires
   └─ Calculate new position: x * 100, -y * 100
   └─ Emit 'furniture-dragged' { id, x, y }
   
3. handleFurnitureDragged(payload)
   └─ Find furniture in flattenedData.furniture → get type
   └─ Find item in FloorPlan model array
   └─ Update: item.x = payload.x, item.y = payload.y
   └─ State: FloorPlan model updated
   
4. Reload flattenedData
   └─ Updated position included in furniture list
   
5. Reload and render
   └─ Furniture re-rendered at new position
```

### Selection Flow

```
1. User clicks furniture on canvas
   └─ Konva.Group click event fires
   
2. Emit 'furniture-selected' { id, type }
   
3. handleFurnitureSelected(payload)
   └─ State: selectedElementId = payload.id
   └─ State: selectedElementType = payload.type
```

---

## State Management

### React State (page.tsx)

```typescript
const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
const [selectedElementType, setSelectedElementType] = useState<string | null>(null);
const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

// Sidebar state
const [selectedStairType, setSelectedStairType] = useState<StairType | null>(null);
const [selectedDoorType, setSelectedDoorType] = useState<DoorType | null>(null);
const [selectedEquipmentType, setSelectedEquipmentType] = useState<EquipmentType | null>(null);
```

### FloorPlan Model State

```typescript
class FloorPlan {
  stairs: StairData[] = [];
  openings: ArchitecturalElement[] = [];  // Contains doors with doorType
  bims: FurnitureData[] = [];
  pillars: FurnitureData[] = [];
  walls: FurnitureData[] = [];
}
```

### FloorPlanViewer State

```typescript
class FloorPlanViewer {
  private data: FloorPlanData = {
    furniture: FurnitureData[]  // Flattened furniture list for rendering
  };
  
  private placeableHelper: PlaceableDrawingHelper | null = null;
  private furnitureRenderer: FurnitureRenderer | null = null;
}
```

### FurnitureRenderer State

```typescript
class FurnitureRenderer {
  private furniture: FurnitureData[] = [];  // Furniture list to render
  private konvaGroup: Konva.Group;          // Konva group containing all furniture
}
```

---

## Payload Transmission

### furniture-created Payload

**From:** `PlaceableDrawingHelper.placeElement()`

**To:** `page.tsx: handleFurnitureCreated()`

**Payload Structure:**
```typescript
{
  element: {
    // Generated by createDataCallback(pos)
    identifier: string,
    name: string,
    type: 'stair' | 'door' | 'bim' | 'pillar' | 'wall',
    x: number,           // Position in meters
    y: number,           // Position in meters
    transform: number[], // 16-element matrix
    // Type-specific properties:
    // Stair: imagePath, width?, height?
    // Door: dimensions, doorType, category, story, parentIdentifier
    // BIM/Pillar/Wall: width, height, size? (pillar)
  },
  elementType: PlaceableConfig  // Config used to create element
}
```

**Usage in Handler:**
```typescript
const furnitureData = payload.element;  // Extract data
const furnitureType = furnitureData.type;  // Get type
// Add to appropriate FloorPlan model array
```

---

### furniture-dragged Payload

**From:** `FurnitureRenderer.drawFurnitureItem() -> dragend handler`

**To:** `page.tsx: handleFurnitureDragged()`

**Payload Structure:**
```typescript
{
  id: string,   // Furniture identifier (from furnitureData.identifier)
  x: number,    // New X position in meters (converted from canvas: group.x() * 100)
  y: number     // New Y position in meters (converted from canvas: -group.y() * 100)
}
```

**Position Conversion:**
```typescript
// Canvas to Model coordinates
const newX = group.x() * 100;  // Canvas pixels → meters (scale factor 100)
const newY = -group.y() * 100; // Invert Y-axis (Konva Y-down, Model Y-up)
```

**Usage in Handler:**
```typescript
// 1. Find furniture in flattened list to get type
const furnitureItem = flattenedData.furniture.find(item => item.id === payload.id);
const furnitureType = furnitureItem.type;

// 2. Find in FloorPlan model array
const item = floorPlan[arrayName].find(item => item.id === payload.id);

// 3. Update position
item.x = payload.x;
item.y = payload.y;
```

---

### furniture-selected Payload

**From:** `FurnitureRenderer.drawFurnitureItem() -> click handler`

**To:** `page.tsx: handleFurnitureSelected()`

**Payload Structure:**
```typescript
{
  id: string,   // Furniture identifier
  type: string  // Furniture type ('stair' | 'door' | 'bim' | 'pillar' | 'wall')
}
```

**Usage in Handler:**
```typescript
setSelectedElementId(payload.id);
setSelectedElementType(payload.type);
```

---

## Coordinate System

### Model Coordinates (FloorPlan)
- **Unit:** Meters
- **Y-axis:** Up (positive Y = up)
- **Origin:** Center or defined point

### Canvas Coordinates (Konva)
- **Unit:** Pixels
- **Y-axis:** Down (positive Y = down, like screen coordinates)
- **Origin:** Top-left corner

### Conversion

**Model → Canvas (for rendering):**
```typescript
const scaledX = x / scale;      // meters → pixels
const scaledY = -y / scale;     // Invert Y-axis
const scaleX = 1 / scale;
const scaleY = -1 / scale;      // Invert Y scaling
```

**Canvas → Model (for drag):**
```typescript
const modelX = canvasX * 100;   // pixels → meters (scale factor 100)
const modelY = -canvasY * 100;  // Invert Y-axis
```

---

## Data Structures

### FurnitureData (Base)

```typescript
interface FurnitureData {
  id?: string;
  identifier: string;
  name: string;
  type: 'stair' | 'door' | 'bim' | 'pillar' | 'wall';
  x: number;
  y: number;
  width?: number;
  height?: number;
  size?: number;        // For pillar
  thickness?: number;   // For wall
  transform?: number[]; // 16-element transform matrix
  [key: string]: any;
}
```

### StairData

```typescript
interface StairData extends FurnitureData {
  type: 'stair';
  imagePath?: string;
  width?: number;  // Optional (default: 200)
  height?: number; // Optional (default: 300)
}
```

### DoorData

```typescript
interface DoorData extends FurnitureData {
  type: 'door';
  doorType: string;  // Door type key (e.g., 'door_western_single_hinged')
  dimensions: [number, number, number]; // [width, thickness, height]
  category: { opening: { isOpen: boolean; swingAngle: number } };
  story: string;
  parentIdentifier: string | null;
}
```

### EquipmentData (BIM, Pillar, Wall)

```typescript
interface EquipmentData extends FurnitureData {
  type: 'bim' | 'pillar' | 'wall';
  width: number;    // Required for BIM and Wall
  height: number;   // Required for BIM and Wall
  size?: number;    // For pillar (square)
  thickness?: number; // For wall
}
```

---

## Important Notes

### 1. Unified Event System

Tất cả furniture types sử dụng cùng 3 events:
- **furniture-created**: Khi tạo furniture mới
- **furniture-dragged**: Khi drag furniture
- **furniture-selected**: Khi click vào furniture

Điều này giúp code nhất quán và dễ maintain.

---

### 2. Storage in FloorPlan Model

Furniture được lưu trong các arrays riêng trong FloorPlan model:
- **Stairs**: `floorPlan.stairs[]`
- **Doors**: `floorPlan.openings[]` (có `doorType` property)
- **BIMs**: `floorPlan.bims[]`
- **Pillars**: `floorPlan.pillars[]`
- **Walls**: `floorPlan.walls[]`

Tất cả được flatten thành một array `flattenedData.furniture[]` để render.

---

### 3. Rendering

Tất cả furniture được render bởi `FurnitureRenderer` qua `furniture` array:
- `FurnitureRenderer.drawAll()` iterate qua `this.furniture`
- Gọi `drawFurnitureItem(item)` cho mỗi item
- `drawFurnitureItem()` dùng switch case dựa trên `item.type` để tạo Konva.Group phù hợp

---

### 4. Unified Drawing Function

`drawFurnitureItem()` là function duy nhất để vẽ tất cả furniture types:
- Switch case dựa trên `furnitureData.type`
- Tạo Konva.Group tương ứng
- Set common attributes và event handlers
- Emit unified events

---

### 5. Position Update Flow

Khi drag furniture:
1. Konva group position thay đổi
2. `dragend` event → emit `furniture-dragged` với position đã convert
3. Handler tìm furniture trong flattened list để lấy type
4. Tìm item trong FloorPlan model array tương ứng
5. Update position trong model
6. Reload và render lại

---

### 6. Type Determination

Type được xác định từ:
- **Creation**: `furnitureData.type` từ `createDataCallback`
- **Drag**: Tìm trong `flattenedData.furniture` để lấy type
- **Selection**: `payload.type` từ click handler

---

### 7. Door Type Property

Doors có `doorType` property chứa door type key (e.g., `door_western_single_hinged`):
- Được set trong `createDoorConfig` từ `doorType.key`
- Được lưu trong `doorData.doorType`
- Được dùng để xác định cách vẽ door trong `createDoorGroup`

---

## Summary

### Complete Data Flow

```
1. UI Selection (SidebarLeft)
   └─ Type selected → State updated

2. Drawing Mode Enabled (FloorPlanViewer)
   └─ Config created → PlaceableHelper enabled

3. User Clicks Canvas
   └─ createDataCallback(pos) → furnitureData
   └─ Emit 'furniture-created' { element: furnitureData }

4. Model Update (page.tsx)
   └─ Add to FloorPlan model array
   └─ State: floorPlan updated

5. Data Flattening (FloorPlan)
   └─ Model arrays → flattenedData.furniture[]

6. Load to Viewer (FloorPlanViewer)
   └─ flattenedData → viewer.data.furniture

7. Render (FurnitureRenderer)
   └─ furniture[] → Konva.Groups → Canvas

8. User Interaction
   ├─ Click → 'furniture-selected' → Update selection state
   └─ Drag → 'furniture-dragged' → Update position in model → Re-render
```

---

## Key Files Reference

### Event Handlers
- **Creation**: `demo-webcad/app/2d/page.tsx:189-224` (`handleFurnitureCreated`)
- **Drag**: `demo-webcad/app/2d/page.tsx:228-305` (`handleFurnitureDragged`)
- **Selection**: `demo-webcad/app/2d/page.tsx:307-318` (`handleFurnitureSelected`)

### Drawing Configuration
- **Stair**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:397-418` (`createStairConfig`)
- **Door**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:420-446` (`createDoorConfig`)
- **BIM**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:448-467` (`createBimConfig`)
- **Pillar**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:469-487` (`createPillarConfig`)
- **Wall**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:489-506` (`createWallConfig`)

### Rendering
- **Unified Render**: `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts:89-208` (`drawFurnitureItem`)
- **Group Creation**: `src/FloorPlan/presentation/drawing/DrawingHelper.ts:511-522` (`createGroup`)

### Model Management
- **Data Flattening**: `src/FloorPlan/domain/models/FloorPlan.ts:450-598` (`getFlattenedActiveElementsForViewer`)
- **Add Methods**: `src/FloorPlan/domain/models/FloorPlan.ts` (addStair, addOpening, addBim, addPillar, addStandaloneWall)

