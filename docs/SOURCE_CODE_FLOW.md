# 📊 Source Code Flow - WebCAD Application

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Vue.js Frontend                          │
├─────────────────────────────────────────────────────────────────┤
│  App.vue → Router → Views (2D.vue, 3D.vue, HomeView.vue)        │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                    FloorPlan Module                             │
├─────────────────────────────────────────────────────────────────┤
│  FloorPlanViewer → Models → Renderers → Helpers → Utils         │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Konva.js Canvas                           │
├─────────────────────────────────────────────────────────────────┤
│  Stage → Layers → Groups → Shapes (Rooms, Walls, Doors, etc.)   │
└─────────────────────────────────────────────────────────────────┘
```

## 🔄 Main Application Flow

### 1. Application Startup
```
index.html
    │
    ▼
main.ts (Vue App Bootstrap)
    │
    ▼
App.vue
    │
    ▼
Router (index.ts)
    │
    ▼
Views (2D.vue, 3D.vue, HomeView.vue)
```

### 2. 2D View Initialization Flow
```
2D.vue (onMounted)
    │
    ├── Load BIM.json data
    │   │
    │   ▼
    │   FloorPlan.fromJson(jsonData)
    │       │
    │       ▼
    │   Create Room instances
    │       │
    │       ▼
    │   Parse walls, doors, windows, floors
    │
    ├── Create FloorPlanViewer
    │   │
    │   ▼
    │   Initialize Konva Stage
    │       │
    │       ▼
    │   Create Layers & Groups
    │       │
    │       ▼
    │   Setup Event Listeners
    │
    └── Render Initial Data
            │
            ▼
        getFlattenedActiveElementsForViewer()
            │
            ▼
        RoomRenderer.drawAll()
            │
            ▼
        Konva Shapes rendered on Canvas
```

## 🎨 Rendering Pipeline

### Room Rendering Flow
```
RoomRenderer.drawAll()
    │
    ├── Clear existing shapes
    │
    ├── For each room in data:
    │   │
    │   ▼
    │   drawSingleRoom(room)
    │       │
    │       ├── Calculate position from polygon center
    │       │
    │       ├── Create Konva.Group
    │       │
    │       ├── Create room shape (Konva.Line)
    │       │
    │       ├── Draw room walls
    │       │
    │       ├── Add room label
    │       │
    │       └── Attach event listeners
    │
    └── Apply highlights & batch draw
```

### Data Flow: JSON → Model → Renderer
```
BIM.json
    │
    ├── rooms[]
    │   │
    │   ├── walls[] → Wall instances
    │   ├── doors[] → Door instances  
    │   ├── windows[] → Window instances
    │   ├── floors[] → Floor instances
    │   └── sections[] → Room metadata
    │
    ▼
FloorPlan.fromJson()
    │
    ▼
Room instances (OOP Model)
    │
    ▼
getFlattenedActiveElementsForViewer()
    │
    ├── Extract room polygons
    ├── Extract wall transforms
    ├── Extract door/window positions
    └── Flatten to renderer format
    │
    ▼
RoomRenderer.drawAll()
    │
    ▼
Konva Canvas Shapes
```

## 🖱️ Event Handling Flow

### Room Dragging Flow
```
User drags room on canvas
    │
    ▼
Konva drag events fired
    │
    ├── dragstart → handleRoomDragStart()
    ├── dragmove → handleRoomDragMove()  
    └── dragend → handleRoomDragEnd()
            │
            ▼
        Calculate delta (finalPos - originalPos)
            │
            ▼
        Emit 'rooms-dragged' event
            │
            ▼
    2D.vue event listener receives event
            │
            ▼
        FloorPlan.moveRoom(roomId, delta)
            │
            ▼
        Room.move(deltaVector)
            │
            ├── Move all elements (walls, doors, etc.)
            ├── Update displayPolygon
            └── Update floor transform matrix
            │
            ▼
        Watch function triggers (Vue reactivity)
            │
            ▼
        viewer.updateData(flattenedData)
            │
            ▼
        RoomRenderer.drawAll() → Re-render
```

### Event Bus Communication
```
FloorPlanViewer
    │
    ├── EventBus (Singleton)
    │
    ├── RoomRenderer → Emits: 'room-selected', 'rooms-dragged'
    ├── WallRenderer → Emits: 'wall-clicked'
    ├── DimensionHelper → Emits: 'dimension-updated'
    └── EventManager → Emits: 'stage:wheel', 'stage:click'
            │
            ▼
        2D.vue listeners
            │
            ├── 'room-selected' → Update UI state
            ├── 'rooms-dragged' → Update FloorPlan model
            ├── 'wall-clicked' → Handle wall operations
            └── 'room-context-menu' → Show context menu
```

## 📁 File Structure & Responsibilities

### Core Components
```
src/
├── App.vue                    # Main Vue app component
├── main.ts                    # Vue app bootstrap
├── router/index.ts            # Vue Router configuration
│
├── views/
│   ├── 2D.vue                # 2D floor plan view
│   ├── 3D.vue                # 3D visualization view  
│   └── HomeView.vue          # Home page
│
└── FloorPlan/                # Core floor plan module
    ├── FloorPlanViewer.ts    # Main viewer controller
    │
    ├── models/               # Data models (OOP)
    │   ├── FloorPlan.ts      # Main floor plan container
    │   ├── Room.ts           # Room model
    │   ├── ArchitecturalElement.ts  # Base element
    │   └── RoomElements.ts   # Wall, Door, Window, etc.
    │
    ├── renderers/            # Canvas rendering
    │   ├── RoomRenderer.ts   # Room rendering logic
    │   ├── WallRenderer.ts   # Wall rendering logic
    │   ├── DoorRenderer.ts   # Door rendering logic
    │   └── BaseRenderer.ts   # Base renderer class
    │
    ├── helpers/              # Utility helpers
    │   ├── GridHelper.ts     # Grid visualization
    │   ├── DimensionHelper.ts # Dimension lines
    │   └── RoomDrawHelper.ts # Room drawing tools
    │
    ├── core/                 # Core infrastructure
    │   ├── EventBus.ts       # Event communication
    │   ├── EventManager.ts   # Event handling
    │   └── Stage.ts          # Konva stage wrapper
    │
    ├── factories/            # Object creation
    │   └── RendererFactory.ts
    │
    ├── managers/             # Data management
    │   └── ObjectManager.ts
    │
    ├── store/                # Data storage
    │   └── DataManager.ts
    │
    ├── utils/                # Utility functions
    │   └── MathUtils.ts
    │
    └── constants/            # Configuration
        └── ViewerConfig.ts
```

## 🔧 Key Design Patterns

### 1. Model-View-Controller (MVC)
```
Model: FloorPlan, Room, ArchitecturalElement
View: RoomRenderer, WallRenderer (Konva shapes)
Controller: FloorPlanViewer, EventManager
```

### 2. Observer Pattern
```
EventBus (Subject) ←→ Event Listeners (Observers)
FloorPlan model changes → Vue reactivity → UI updates
```

### 3. Factory Pattern
```
RendererFactory creates appropriate renderers
ObjectManager creates model instances
```

### 4. Strategy Pattern
```
BaseRenderer with different rendering strategies
RoomRenderer, WallRenderer implement specific strategies
```

## 🎯 Data Transformation Pipeline

### JSON to Model
```
Raw JSON Data
    │
    ▼
FloorPlan.fromJson()
    │
    ├── Parse rooms array
    ├── Create Room instances
    ├── Parse walls, doors, windows
    └── Create element instances
    │
    ▼
OOP Model (FloorPlan.rooms[])
```

### Model to Renderer
```
OOP Model
    │
    ▼
getFlattenedActiveElementsForViewer()
    │
    ├── Extract room polygons
    ├── Convert transforms to arrays
    ├── Flatten nested structures
    └── Prepare renderer format
    │
    ▼
FlattenedData interface
```

### Renderer to Canvas
```
FlattenedData
    │
    ▼
RoomRenderer.drawAll()
    │
    ├── Create Konva.Group for each room
    ├── Create Konva.Line for room shape
    ├── Create Konva.Text for labels
    └── Attach event listeners
    │
    ▼
Konva Canvas Shapes
```

## 🚀 Performance Optimizations

### 1. Lazy Loading
```
RoomDrawHelper: Initialized only when needed
Renderer instances: Created on first render
```

### 2. Event Delegation
```
Konva event listeners attached to groups
Bubble up events to parent handlers
```

### 3. Batch Operations
```
Konva.batchDraw() for multiple shape updates
Vue reactivity for efficient UI updates
```

### 4. Memory Management
```
Event listener cleanup in destroy()
Shape disposal in renderer cleanup
```

## 🔍 Debugging Flow

### Console Logging Points
```
1. Data Loading: 'Loaded scan data:', state.scanData
2. Room Creation: 'New room added to FloorPlan'
3. Rendering: 'RoomRenderer: drawAll() called'
4. Drag Events: 'RoomRenderer: handleRoomDragEnd called'
5. Model Updates: 'FloorPlan.moveRoom called'
6. Event Flow: 'rooms-dragged event received'
```

### Common Debug Scenarios
```
1. Room not rendering → Check polygon data
2. Drag not working → Check event listeners
3. Position jumping → Check coordinate system
4. Performance issues → Check batch operations
```

---

*This flow diagram shows the complete architecture and data flow of the WebCAD application. Each component has specific responsibilities and communicates through well-defined interfaces.*
