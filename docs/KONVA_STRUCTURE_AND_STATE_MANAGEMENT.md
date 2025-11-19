# Konva Structure & State Management

## Overview
Tài liệu này mô tả cấu trúc Konva (Stage, Layer, Groups) và cách quản lý state trong FloorPlan application.

---

## Konva Structure Hierarchy

### Complete Tree Structure

```
Konva.Stage
└─ Konva.Layer (mainLayer)
   ├─ Konva.Group (dimensionGroup) - Không bị scaleY=-1
   ├─ Konva.Group (floorPlanGroup) - Scale: X=100, Y=-100
   │  ├─ Konva.Group (roomsGroup)
   │  │  └─ Konva.Group (roomContainerGroup per room)
   │  │     ├─ Konva.Line (roomShape)
   │  │     ├─ Konva.Line[] (walls)
   │  │     ├─ Konva.Circle[] (wallNodes)
   │  │     └─ Konva.Text (roomLabel)
   │  ├─ Konva.Group (wallsGroup)
   │  │  └─ Konva shapes cho standalone walls
   │  ├─ Konva.Group (doorsGroup)
   │  │  └─ Konva shapes cho doors (legacy)
   │  ├─ Konva.Group (windowsGroup)
   │  │  └─ Konva shapes cho windows
   │  ├─ Konva.Group (openingsGroup)
   │  │  └─ Konva.Group[] (openingGroups)
   │  │     └─ Konva shapes cho doors/openings
   │  └─ Konva.Group (furnitureGroup)
   │     └─ Konva.Group[] (furnitureGroups)
   │        └─ Konva shapes cho furniture/stairs
   └─ Konva.Group (aiDetectGroup)
      └─ Konva.Group (AIDetectGroup)
         └─ Konva shapes cho AI detection results
```

---

## Stage Configuration

### Initialization

```typescript
// FloorPlanViewer.ts:188-200
private init(): void {
  const stageConfig: StageConfig = {
    width: this.container.clientWidth,
    height: this.container.clientHeight,
    draggable: true,
  };

  const stage = new Stage(this.container.id, stageConfig);
  this.stage = stage.getStage();
  
  this.mainLayer = new Konva.Layer({ name: 'mainLayer' });
  this.stage.add(this.mainLayer);
}
```

### Stage Properties

- **Container**: HTML element với id từ container
- **Width/Height**: Tự động resize theo container (ResizeObserver)
- **Draggable**: `true` (có thể pan stage)
- **Scale**: Được quản lý bởi zoom (MIN_SCALE → MAX_SCALE)

**File:** `src/FloorPlan/core/Stage.ts`

---

## Layers

### Main Layer

```typescript
// FloorPlanViewer.ts:199
this.mainLayer = new Konva.Layer({ name: 'mainLayer' });
```

**Properties:**
- Single main layer chứa tất cả groups
- Được thêm vào stage đầu tiên
- Xử lý tất cả rendering và events

**Note:** Application chỉ sử dụng 1 layer duy nhất để đơn giản hóa rendering.

---

## Groups Hierarchy

### 1. FloorPlanGroup (Main Container)

```typescript
// FloorPlanViewer.ts:202-206
this.floorPlanGroup = new Konva.Group({
  name: 'floorPlanGroup',
  scaleX: this.scale,      // 100 (METERS_TO_PIXELS)
  scaleY: -this.scale,     // -100 (invert Y-axis)
});
```

**Purpose:**
- Container chính cho tất cả floor plan elements
- Coordinate transformation: 1 meter = 100 pixels
- Y-axis inversion để match CAD coordinate system (Y tăng lên trên)

**Contains:**
- roomsGroup
- wallsGroup
- doorsGroup (legacy)
- windowsGroup
- openingsGroup
- furnitureGroup

---

### 2. DimensionGroup

```typescript
// FloorPlanViewer.ts:232
this.mainLayer.add(this.groups.dimension);
```

**Properties:**
- **Không nằm trong floorPlanGroup** → không bị ảnh hưởng bởi scaleY=-1
- Được add trực tiếp vào mainLayer
- Dùng để vẽ dimension lines (không bị biến dạng khi zoom/pan)

**Why separate?**
- Dimension lines cần hiển thị ở screen space (không bị scale/rotate)
- Đảm bảo dimension text luôn readable

---

### 3. AIDetectGroup

```typescript
// FloorPlanViewer.ts:208, 229
this.aiDetectGroup = new Konva.Group({ name: 'aiDetectGroup' });
this.aiDetectGroup.add(this.groups.AIDetect);
```

**Purpose:**
- Container cho AI detection results
- Separate từ floorPlanGroup để dễ quản lý

---

### 4. Element Groups

```typescript
// FloorPlanViewer.ts:211-220
this.groups = {
  rooms: new Konva.Group({ name: 'roomsGroup', listening: true }),
  walls: new Konva.Group({ name: 'wallsGroup' }),
  doors: new Konva.Group({ name: 'doorsGroup' }),
  windows: new Konva.Group({ name: 'windowsGroup' }),
  openings: new Konva.Group({ name: 'openingsGroup' }),
  furniture: new Konva.Group({ name: 'furnitureGroup' }),
  dimension: new Konva.Group({ name: 'dimensionGroup' }),
  AIDetect: new Konva.Group({ name: 'AIDetectGroup' }),
};
```

**Group Hierarchy:**
- **roomsGroup** → Chứa tất cả rooms (roomContainerGroup per room)
- **wallsGroup** → Chứa standalone walls
- **doorsGroup** → Legacy door rendering
- **windowsGroup** → Chứa windows
- **openingsGroup** → Chứa doors/openings (modern approach)
- **furnitureGroup** → Chứa furniture, stairs, BIM objects
- **dimensionGroup** → Dimension lines (trong mainLayer, không trong floorPlanGroup)
- **AIDetectGroup** → AI detection results

---

## Coordinate System

### Scale Configuration

```typescript
// FloorPlanViewer.ts:41
const METERS_TO_PIXELS = 100; // 1 mét = 100 pixels

// FloorPlanViewer.ts:173
this.scale = METERS_TO_PIXELS;
```

### FloorPlanGroup Transformation

```typescript
// FloorPlanViewer.ts:202-206
this.floorPlanGroup = new Konva.Group({
  scaleX: 100,   // 1 meter → 100 pixels (X-axis)
  scaleY: -100,  // 1 meter → -100 pixels (Y-axis inverted)
});
```

**Coordinate Conversion:**
- **World Coordinates** (meters): Polygon points, room centers
- **Screen Coordinates** (pixels): Mouse position, canvas rendering
- **Local Coordinates**: Relative to floorPlanGroup (đã apply scale)

### Coordinate Transformation Flow

```
User clicks screen
    ↓
Screen coordinates (pixels)
    ↓
getCanvasPosition() [BaseDrawingHelper.ts]
    ↓
Invert floorPlanGroup transform
    ↓
Local coordinates (meters, relative to floorPlanGroup)
    ↓
Apply to polygon/data
    ↓
Render with scaleX=100, scaleY=-100
```

**Key Method:**
```typescript
// BaseDrawingHelper.ts:54
protected getCanvasPosition(e: MouseEvent): Point {
  const pointer = this.stage.getPointerPosition();
  const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
  const localPos = transform.point(pointer);
  return { x: localPos.x, y: localPos.y };
}
```

---

## Renderer Pattern

### BaseRenderer Architecture

```typescript
// BaseRenderer.ts
export abstract class BaseRenderer<TData extends IBaseData> {
  data: TData[];                    // Data array
  konvaGroup: Konva.Group;          // Reference to element group
  eventBus: EventBus;               // Event bus instance
  scale: number;                    // Scale factor
  protected selectedIds: Set<string>; // Selected items
  protected transformer: Konva.Transformer | null; // Selection transformer
}
```

**Renderer Hierarchy:**
- `BaseRenderer<TData>` - Abstract base class
  - `RoomRenderer` - Renders rooms
  - `WallRenderer` - Renders walls
  - `OpeningRenderer` - Renders doors/openings
  - `WindowRenderer` - Renders windows
  - `FurnitureRenderer` - Renders furniture/stairs

### Renderer Initialization

```typescript
// FloorPlanViewer.ts:350-380 (render method)
render(isUpdate = false): void {
  if (!this.data) return;

  // Initialize renderers
  if (!this.roomRenderer) {
    this.roomRenderer = new RoomRenderer(
      this.data.rooms || [],
      this.groups.rooms,
      this.eventBus,
      this.scale,
      this.floorPlan
    );
  }

  // ... other renderers

  // Draw all
  this.roomRenderer.drawAll();
  this.wallRenderer?.drawAll();
  // ...
}
```

### Renderer Lifecycle

1. **Initialization**: Renderer được tạo khi `render()` được gọi lần đầu
2. **Data Update**: `renderer.updateData(newData)` khi data thay đổi
3. **Drawing**: `renderer.drawAll()` vẽ tất cả elements
4. **Cleanup**: Renderer được reset khi `updateData()` được gọi

---

## State Management

### 1. EventBus (Global State Communication)

**Singleton Pattern:**
```typescript
// EventBus.ts:144
public static getInstance(): EventBus {
  if (!EventBus.instance) {
    EventBus.instance = new EventBus();
  }
  return EventBus.instance;
}
```

**Features:**
- Pub/Sub pattern
- Priority-based listener execution
- Namespace support
- Async/Sync event emission
- Event history tracking

**Usage:**
```typescript
// Subscribe
eventBus.on('room-created', (payload) => {
  // Handle event
});

// Emit
eventBus.emit('room-created', payload);
```

**Common Events:**
- `room-created`, `room-drawn`, `room-deleted`
- `room-selection-changed`, `rooms-dragged`, `room-resized`
- `door-created`, `opening-created`
- `wall-clicked`, `zoom-changed`
- `grid-module-changed`, `selection-changed`

**File:** `src/FloorPlan/core/EventBus.ts`

---

### 2. FloorPlanViewer State

**Private Properties:**
```typescript
// FloorPlanViewer.ts:122-150
private eventBus: EventBus;
private container: HTMLElement;
private stage: Konva.Stage | null;
private data: FloorPlanData | null;        // Current data state
private floorPlan: FloorPlan | null;       // Domain model reference
private currentScale: number;              // Zoom scale
private scale: number;                     // Base scale (100)
private selectedElementId: string | null;  // Selected element ID
private selectedElementType: 'room' | 'door' | 'stair' | null;
```

**State Updates:**
```typescript
// Load data
loadData(flattenedData: FloorPlanData): void {
  this.data = flattenedData;
}

// Update data
updateData(newData: FloorPlanData): void {
  this.data = newData;
  // Clear and re-render
  Object.values(this.groups).forEach((group) => {
    group.destroyChildren();
  });
  // Reset renderers
  this.roomRenderer = null;
  // ...
}
```

---

### 3. Renderer State

**Data State:**
```typescript
// BaseRenderer.ts
data: TData[];                    // Current data array
selectedIds: Set<string>;         // Selected item IDs
transformer: Konva.Transformer;   // Selection transformer
```

**State Updates:**
```typescript
// Update data
updateData(newData: TData[]): void {
  this.data = newData;
}

// Selection state
clearSelection(): void {
  this.selectedIds.clear();
  // Remove highlights, transformer
}
```

---

### 4. React Component State (Frontend)

**Page2D Component:**
```typescript
// demo-webcad/app/2d/page.tsx
const [gridUnit, setGridUnit] = useState<number>(900);
const [currentZoom, setCurrentZoom] = useState<number>(1);
const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
const [wallEditMode, setWallEditMode] = useState<'add' | 'remove' | null>(null);
const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
const [selectedElementType, setSelectedElementType] = useState<'room' | 'door' | 'stair' | null>(null);
```

**FloorPlan Model:**
```typescript
// demo-webcad/app/2d/page.tsx:27
const floorPlanRef = useRef<FloorPlan>(new FloorPlan());
```

**State Sync:**
- React state → UI updates
- EventBus events → React state updates
- FloorPlan model → Data source of truth

---

## Data Flow & State Sync

### Data Flow Diagram

```
User Action (Click, Drag, etc.)
    ↓
Konva Event Handler
    ↓
EventBus.emit(eventName, payload)
    ↓
EventBus Listeners (React components, FloorPlanViewer)
    ↓
Update State (React state, FloorPlanViewer.data, FloorPlan model)
    ↓
Call render() or updateData()
    ↓
Renderer.drawAll()
    ↓
Update Konva shapes
    ↓
Stage.batchDraw()
```

### Example: Room Creation Flow

```
1. User drags to draw room
   └─ DragDrawingHelper emits 'room-drawn'

2. FloorPlanViewer.handleRoomDrawn()
   └─ Emits 'room-created'

3. Page2D.handleRoomCreated()
   ├─ Creates Room instance
   ├─ floorPlan.rooms.push(newRoom)
   ├─ Updates React state
   └─ Calls viewer.loadData() & render()

4. RoomRenderer.drawAll()
   ├─ Clears existing shapes
   ├─ Draws all rooms from data
   └─ Updates Konva.Group

5. Stage.batchDraw()
   └─ Renders to canvas
```

---

## Zoom & Pan Management

### Zoom Implementation

```typescript
// FloorPlanViewer.ts:249-295
private setupWheelEvent(): void {
  this.stage?.on('wheel', (e) => {
    // Calculate new scale
    let newScale = e.evt.deltaY > 0 ? oldScale * factor : oldScale / factor;
    
    // Apply limits
    newScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, newScale));
    
    // Update stage scale
    this.stage!.scale({ x: newScale, y: newScale });
    
    // Update position to zoom at mouse point
    this.stage!.position(newPos);
    
    // Redraw grid & dimensions
    this.gridHelper?.drawGrid();
    this.dimensionHelper?.updateDimensionScale(newScale);
    
    // Emit event
    this.eventBus.emit('zoom-changed', { scale: newScale });
  });
}
```

### Pan Implementation

```typescript
// Stage is draggable by default
this.stage = new Konva.Stage({
  draggable: true,
});
```

**Note:** Stage dragging được disable khi đang vẽ (`enableRoomDrawing()`, `enableDoorDrawing()`).

---

## Resize Handling

### ResizeObserver

```typescript
// FloorPlanViewer.ts:307-326
private setupResizeObserver(): void {
  this.resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const { width, height } = entry.contentRect;
      if (this.stage && width > 0 && height > 0) {
        this.stage.size({ width, height });
        this.stage.batchDraw();
        this.gridHelper?.drawGrid();
      }
    }
  });
  
  this.resizeObserver.observe(this.container);
}
```

---

## Selection Management

### Multi-Selection Pattern

```typescript
// BaseRenderer.ts
protected selectedIds: Set<string> = new Set();

// Add to selection
this.selectedIds.add(id);
this.applyHighlight(id);

// Remove from selection
this.selectedIds.delete(id);
this.removeHighlight(id);

// Clear all
this.selectedIds.clear();
```

### Transformer (Selection Handle)

```typescript
// BaseRenderer.ts:78-80
protected updateTransformer(): void {
  if (this.selectedIds.size === 1) {
    this.transformer = new Konva.Transformer({
      nodes: [selectedNode],
      // ... config
    });
  }
}
```

**Transformer Features:**
- Resize handles
- Rotation handles (if enabled)
- Snap to grid (if snap active)
- Drag bound functions

---

## Drawing Helpers State

### DragDrawingHelper

```typescript
// DragDrawingHelper.ts
private previewRect: Konva.Rect | null = null;
private config: DragConfig | null = null;
private startPoint: Point | null = null;
private isEnabled: boolean = false;
```

**State Lifecycle:**
1. `enable(config)` → Set isEnabled=true, store config
2. Mouse events → Update previewRect
3. `disable()` → Clear preview, reset state

### PointDrawingHelper

```typescript
// PointDrawingHelper.ts
private points: Point[] = [];
private previewShape: Konva.Line | null = null;
private pointShapes: Konva.Circle[] = [];
private config: PointConfig | null = null;
private isEnabled: boolean = false;
```

---

## Performance Considerations

### Batch Drawing

```typescript
// Always use batchDraw() after multiple changes
this.stage.batchDraw();
this.mainLayer.batchDraw();
this.konvaGroup.getLayer()?.batchDraw();
```

### Efficient Updates

```typescript
// Update single element instead of redrawing all
renderer.drawSingleRoom(room);

// Or update specific shape
roomShape.points(newPoints);
roomShape.getLayer()?.batchDraw();
```

### Memory Management

```typescript
// Clean up when removing elements
group.destroyChildren();  // Destroy all children
shape.destroy();          // Destroy single shape
transformer.destroy();    // Destroy transformer
```

---

## Key Files Reference

### Core Structure
- `src/FloorPlan/presentation/FloorPlanViewer.ts` - Main viewer class
- `src/FloorPlan/core/Stage.ts` - Stage wrapper
- `src/FloorPlan/core/EventBus.ts` - Event management
- `src/FloorPlan/core/EventManager.ts` - Event handling utilities

### Renderers
- `src/FloorPlan/presentation/renderers/BaseRenderer.ts` - Base renderer class
- `src/FloorPlan/presentation/renderers/RoomRenderer.ts` - Room rendering
- `src/FloorPlan/presentation/renderers/WallRenderer.ts` - Wall rendering
- `src/FloorPlan/presentation/renderers/OpeningRenderer.ts` - Door/opening rendering
- `src/FloorPlan/presentation/renderers/WindowRenderer.ts` - Window rendering
- `src/FloorPlan/presentation/renderers/FurnitureRenderer.ts` - Furniture rendering

### Drawing Helpers
- `src/FloorPlan/presentation/drawing/BaseDrawingHelper.ts` - Base drawing helper
- `src/FloorPlan/presentation/drawing/DragDrawingHelper.ts` - Drag mode
- `src/FloorPlan/presentation/drawing/PointDrawingHelper.ts` - Point mode
- `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts` - Placeable objects

### Frontend (React)
- `demo-webcad/app/2d/page.tsx` - Main React component
- `demo-webcad/app/2d/components/SidebarLeft.tsx` - Sidebar UI

---

## Summary

### Konva Structure
- **1 Stage** → **1 Layer** → **Multiple Groups** → **Multiple Shapes**
- `floorPlanGroup` với scaleX=100, scaleY=-100 cho coordinate transformation
- Separate groups cho từng element type
- Dimension group nằm ngoài floorPlanGroup để không bị scale

### State Management
- **EventBus**: Global pub/sub communication (Singleton)
- **FloorPlanViewer**: Local state (data, selection, scale)
- **Renderers**: Element-specific state (data, selection)
- **React Components**: UI state (selectedRoomId, zoom, etc.)
- **FloorPlan Model**: Domain model (source of truth)

### Coordinate System
- World coordinates: Meters
- Screen coordinates: Pixels
- Local coordinates: Relative to floorPlanGroup (scaled)
- Transformation: scaleX=100, scaleY=-100 (invert Y-axis)

---

*Last updated: Based on current source code implementation*

