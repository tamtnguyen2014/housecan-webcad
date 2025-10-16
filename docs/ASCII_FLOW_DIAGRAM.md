# 🎯 ASCII Flow Diagram - WebCAD Source Code

## 📱 Frontend Flow
```
┌─────────────────────────────────────────────────────────────┐
│                    Vue.js Application                       │
├─────────────────────────────────────────────────────────────┤
│  index.html                                                 │
│      │                                                      │
│      ▼                                                      │
│  main.ts (Vue Bootstrap)                                    │
│      │                                                      │
│      ▼                                                      │
│  App.vue                                                    │
│      │                                                      │
│      ▼                                                      │
│  Router → Views (2D.vue, 3D.vue, HomeView.vue)             │
└─────────────────────────────────────────────────────────────┘
                                │
                                ▼
```

## 🏗️ 2D View Initialization
```
2D.vue (onMounted)
    │
    ├── fetch('/BIM.json')
    │   │
    │   ▼
    │   JSON Data
    │       │
    │       ▼
    │   FloorPlan.fromJson()
    │       │
    │       ▼
    │   Room instances created
    │
    ├── new FloorPlanViewer(container)
    │   │
    │   ▼
    │   Konva Stage initialized
    │       │
    │       ▼
    │   Layers & Groups created
    │
    └── viewer.render()
            │
            ▼
        RoomRenderer.drawAll()
            │
            ▼
        Konva shapes on canvas
```

## 🎨 Rendering Pipeline
```
JSON Data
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
FloorPlan Model (OOP)
    │
    ▼
getFlattenedActiveElementsForViewer()
    │
    ├── Extract room polygons
    ├── Convert transforms
    ├── Flatten structures
    └── Prepare renderer format
    │
    ▼
FlattenedData
    │
    ▼
RoomRenderer.drawAll()
    │
    ├── Clear existing shapes
    ├── For each room:
    │   │
    │   ├── Calculate position
    │   ├── Create Konva.Group
    │   ├── Create room shape
    │   ├── Draw walls
    │   ├── Add label
    │   └── Attach events
    │
    └── Apply highlights & draw
```

## 🖱️ Room Dragging Flow
```
User drags room
    │
    ▼
Konva drag events
    │
    ├── dragstart → handleRoomDragStart()
    ├── dragmove → handleRoomDragMove()
    └── dragend → handleRoomDragEnd()
            │
            ▼
        Calculate delta
            │
            ▼
        Emit 'rooms-dragged'
            │
            ▼
    2D.vue listener
            │
            ▼
        FloorPlan.moveRoom()
            │
            ▼
        Room.move()
            │
            ├── Move elements
            ├── Update polygon
            └── Update transform
            │
            ▼
        Vue watch triggers
            │
            ▼
        Re-render canvas
```

## 🔄 Event Communication
```
┌─────────────────────────────────────────────────────────────┐
│                    EventBus (Singleton)                     │
├─────────────────────────────────────────────────────────────┤
│  RoomRenderer ──┐                                           │
│  WallRenderer ──┼──→ Emit events ──┐                       │
│  DimensionHelper ──┘                 │                       │
│  EventManager ──────────┘             │                       │
└─────────────────────────────────────────────────────────────┘
                                │
                                ▼
                        ┌─────────────────┐
                        │   2D.vue        │
                        │  Event Listeners│
                        └─────────────────┘
                                │
                                ▼
                        ┌─────────────────┐
                        │ Update UI State │
                        │ Update Models   │
                        └─────────────────┘
```

## 📁 File Structure
```
src/
├── App.vue                    # Main Vue component
├── main.ts                    # Bootstrap
├── router/index.ts            # Routing
│
├── views/
│   ├── 2D.vue                # 2D floor plan
│   ├── 3D.vue                # 3D view
│   └── HomeView.vue          # Home page
│
└── FloorPlan/                # Core module
    ├── FloorPlanViewer.ts    # Main controller
    │
    ├── models/               # Data models
    │   ├── FloorPlan.ts      # Container
    │   ├── Room.ts           # Room model
    │   └── RoomElements.ts   # Wall, Door, etc.
    │
    ├── renderers/            # Canvas rendering
    │   ├── RoomRenderer.ts   # Room rendering
    │   ├── WallRenderer.ts   # Wall rendering
    │   └── BaseRenderer.ts   # Base class
    │
    ├── helpers/              # Utilities
    │   ├── GridHelper.ts     # Grid
    │   ├── DimensionHelper.ts # Dimensions
    │   └── RoomDrawHelper.ts # Drawing
    │
    ├── core/                 # Infrastructure
    │   ├── EventBus.ts       # Events
    │   ├── EventManager.ts   # Event handling
    │   └── Stage.ts          # Konva wrapper
    │
    └── constants/            # Config
        └── ViewerConfig.ts
```

## 🎯 Key Data Flow
```
BIM.json
    │
    ▼
FloorPlan.fromJson()
    │
    ▼
Room instances
    │
    ▼
getFlattenedActiveElementsForViewer()
    │
    ▼
FlattenedData
    │
    ▼
RoomRenderer.drawAll()
    │
    ▼
Konva Canvas
```

## 🔧 Design Patterns Used
```
1. MVC Pattern:
   Model: FloorPlan, Room
   View: RoomRenderer, WallRenderer
   Controller: FloorPlanViewer

2. Observer Pattern:
   EventBus → Event Listeners

3. Factory Pattern:
   RendererFactory → Create renderers

4. Strategy Pattern:
   BaseRenderer → Different strategies
```

## 🚀 Performance Features
```
1. Lazy Loading:
   RoomDrawHelper initialized on demand

2. Event Delegation:
   Konva events on groups

3. Batch Operations:
   Konva.batchDraw()

4. Memory Management:
   Event cleanup in destroy()
```

---

*This ASCII diagram provides a simplified view of the WebCAD application flow and architecture.*
