# FLOW VẼ CỬA THEO FUNCTION

## Tổng quan
Flow vẽ cửa sử dụng architecture mới với `DoorHelper` và `PlaceableDrawingHelper` để thực hiện click-to-place pattern.

---

## 1. UI TRIGGER - Chọn loại cửa

**Location:** `src/views/2D.vue:510-527`

```typescript
handleChooseObject(type)
├── Find doorType from menus.doorTypes
├── Set state.selectedDoorType = doorType
├── Set state.isDrawingDoor = true
├── Set state.activeMenu = 'door-drawing'
└── viewer.enableDoorDrawing({
      name: doorType.name,      // "Single Door (1 cánh)" hoặc "Double Door (2 cánh)"
      width: doorType.width,    // 200 hoặc 400
      height: doorType.height,  // 40
      thickness: doorType.thickness // 4
    })
```

**Function:** `handleChooseObject(type)`

---

## 2. FLOOR PLAN VIEWER - Enable Door Drawing

**Location:** `src/FloorPlan/presentation/FloorPlanViewer.ts:831-876`

```typescript
enableDoorDrawing(doorType?: any)
├── [Lazy Init] Nếu chưa có doorHelper:
│   ├── new DoorHelper(stage, mainLayer, floorPlanGroup, eventBus, scale)
│   └── defectBus.on('door-created', handleDoorCreated)
│
├── [Disable Others]
│   ├── roomDrawHelper.disable()
│   ├── stage.draggable(false)
│   └── roomRenderer.disableRoomDragging()
│
└── [Enable Door Drawing]
    └── doorHelper.enable(doorType)
```

**Function:** `FloorPlanViewer.enableDoorDrawing(doorType)`

---

## 3. DOOR HELPER - Setup Drawing

**Location:** `src/FloorPlan/presentation/drawing/DoorHelper.ts:358-432`

```typescript
DoorHelper.enable(doorType: DoorType)
├── [Determine Door Type]
│   ├── nameLower = doorType.name.toLowerCase()
│   └── doorTypeValue = nameLower.includes('double') ? 'double' : 'single'
│
├── [Get Dimensions]
│   ├── getDoorDimensions(doorType) → { width, height }
│   └── thickness = doorType.thickness || 10
│
├── [Create Config]
│   └── PlaceableConfig {
│         name: doorType.name,
│         width: width,        // 200 hoặc 400
│         height: height,      // 40
│         eventName: 'door-created',
│         createDataCallback: (pos: Point) => {
│           // Tạo doorData object
│           return {
│             identifier: `door_${Date.now()}_${random}`,
│             name: doorType.name,
│             type: 'opening',
│             dimensions: [width, thickness, height],
│             transform: Matrix4.setPosition(pos.x, 0, pos.y).toArray(),
│             x: pos.x,
│             y: pos.y,
│             doorType: doorTypeValue // 'single' | 'double'
│           }
│         }
│       }
│
├── [Create Preview Group]
│   └── previewGroup = createDoorGroup({
│         x: 0,
│         y: 0,
│         width: width,
│         height: height,
│         type: doorTypeValue,
│         scale: undefined  // Không scale cho preview
│       })
│
└── [Enable Placeable Helper]
    └── placeableHelper.enable(config, previewGroup)
```

**Functions:**
- `DoorHelper.enable(doorType)`
- `getDoorDimensions(doorType)` → Returns default dimensions based on door type
- `createDoorGroup(options)` → Creates Konva.Group with rect and arc(s)

---

## 4. CREATE DOOR GROUP - Preview/Render Function

**Location:** `src/FloorPlan/presentation/drawing/DoorHelper.ts:62-160`

```typescript
createDoorGroup(options: DoorGroupOptions): Konva.Group
├── [Apply Scale] (if scale provided)
│   ├── scaledWidth = width / scale
│   ├── scaledHeight = height / scale
│   ├── scaledX = x / scale
│   └── scaledY = -y / scale  // Đảo dấu Y cho Konva
│
├── [Create Group]
│   └── group = new Konva.Group({
│         x: scaledX,
│         y: scaledY,
│         width: scaledWidth,
│         height: scaledHeight,
│         name: 'door-single-group' | 'door-double-group',
│         listening: true
│       })
│
├── [Create Rect] (door body)
│   └── rect = new Konva.Rect({
│         x: 0,
│         y: 0,
│         width: scaledWidth,
│         height: scaledHeight,
│         fill: 'rgba(255, 0, 0, 0.2)',
│         stroke: '#9ca3af',
│         strokeWidth: scale ? 0.02 : 2,
│         name: 'opening-rect',
│         listening: true
│       })
│
├── [Create Arc(s)] (door swing)
│   └── if (type === 'single'):
│         └── arc = new Konva.Arc({
│               x: 0,
│               y: scaledHeight,
│               outerRadius: scaledWidth,
│               angle: 90,
│               clockwise: false,
│               rotation: scale ? 0 : 180
│             })
│       else if (type === 'double'):
│         ├── arc1 = new Konva.Arc({ ... }) // Left arc
│         └── arc2 = new Konva.Arc({ ... }) // Right arc (clockwise: true)
│
└── [Return]
    └── return group (contains rect + arc(s))
```

**Function:** `createDoorGroup(options)` - Factory function cho door rendering

---

## 5. PLACEABLE DRAWING HELPER - Handle Events

**Location:** `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts:30-173`

```typescript
PlaceableDrawingHelper.enable(config, previewGroup?)
├── [Setup]
│   ├── this.config = config
│   ├── this.isEnabled = true
│   └── this.previewGroup = previewGroup (if provided)
│
├── [Create Preview]
│   └── createPreview()
│       ├── If previewGroup provided:
│       │   ├── Set position to current mouse position
│       │   └── Add to layer (if not already added)
│       └── Else: Create basic preview group
│
└── [Setup Listeners]
    └── setupListeners()
        ├── stage.on('mousedown', handleMouseDown)
        └── stage.on('mousemove', handleMouseMove)
```

### Mouse Events:

```typescript
handleMouseMove(e)
├── Get stage position
└── updatePreviewPosition(pos)
    └── previewGroup.position(pos)

handleMouseDown(e)
├── Stop event propagation
├── Get stage position
└── placeElement(pos)
    ├── elementData = config.createDataCallback(pos)
    └── eventBus.emit(config.eventName, {
          element: elementData,
          elementType: config
        })
```

**Functions:**
- `PlaceableDrawingHelper.enable(config, previewGroup?)`
- `handleMouseMove(e)` → Updates preview position
- `handleMouseDown(e)` → Places element and emits event

---

## 6. EVENT EMISSION - Door Created

**Event:** `door-created`

**Payload:**
```typescript
{
  element: {
    identifier: string,
    name: string,
    type: 'opening',
    dimensions: [width, thickness, height],
    transform: number[16],
    x: number,
    y: number,
    doorType: 'single' | 'double',
   <｜place▁holder▁no▁627｜>
  },
  elementType: PlaceableConfig
}
```

**Location:** `PlaceableDrawingHelper.placeElement()` emits this event

---

## 7. EVENT HANDLER - FloorPlanViewer

**Location:** `src/FloorPlan/presentation/FloorPlanViewer.ts:1066-1071`

```typescript
handleDoorCreated(payload: CreatedDoorPayload)
└── this.render(true)  // Re-render to show new door
```

**Function:** `FloorPlanViewer.handleDoorCreated(payload)`

---

## 8. EVENT HANDLER - 2D.vue Component

**Location:** `src/views/2D.vue:730-755`

```typescript
handleDoorCreated(payload)
├── [Extract Data]
│   └── doorData = payload.door || payload.element
│
├── [Create Opening Instance]
│   └── newOpening = new Opening(doorData)
│
├── [Add to FloorPlan]
│   └── state.floorPlan.addOpening(newOpening)
│
├── [Update & Render]
│   ├── flattenedData = state.floorPlan.getFlattenedActiveElementsForViewer()
│   ├── viewer.updateData(flattenedData)
│   └── viewer.render(true)
└── [Result]
    └── Door được render bởi OpeningRenderer
```

**Function:** `handleDoorCreated(payload)` in 2D.vue

---

## 9. OPENING RENDERER - Render Door

**Location:** `src/FloorPlan/presentation/renderers/OpeningRenderer.ts`

```typescript
OpeningRenderer.drawAll()
├── [For each opening]
│   ├── if (opening.x && opening.y): // User-drawn door
│   │   ├── doorType = opening.doorType || determineFromName(opening.name)
│   │   ├── { width, height } = getDoorDimensions({ name: doorType })
│   │   └── doorGroup = createDoorGroup({
│   │         x: opening.x,
│   │         y: opening.y,
│   │         width: width,
│   │         height: height,
│   │         type: doorType,
│   │         scale: this.scale  // Có scale cho final rendering
│   │       })
│   │
│   └── [Add Event Listeners]
│       ├── doorGroup.on('click', ...)
│       ├── doorGroup.on('dragstart', ...)
│       ├── doorGroup.on('dragmove', ...)
│       └── doorGroup.on('dragend', ...)
│
└── [Add to Layer]
    └── this.konvaGroup.add(doorGroup)
```

**Function:** `OpeningRenderer.drawAll()` uses `createDoorGroup()` for rendering

---

## FLOW SUMMARY - Sequence Diagram

```
User Click Door Type
  │
  ▼
2D.vue: handleChooseObject()
  │
  ▼
FloorPlanViewer: enableDoorDrawing()
  │
  ▼
DoorHelper: enable()
  │
  ├─► getDoorDimensions() → { width, height }
  ├─► createDoorGroup() → previewGroup (no scale)
  │
  ▼
PlaceableDrawingHelper: enable(config, previewGroup)
  │
  ├─► createPreview() → Add previewGroup to layer
  ├─► setupListeners() → mousemove, mousedown
  │
  │ [User moves mouse]
  ▼
PlaceableDrawingHelper: handleMouseMove()
  └─► updatePreviewPosition() → Preview follows mouse
  
  │ [User clicks]
  ▼
PlaceableDrawingHelper: handleMouseDown()
  │
  ├─► config.createDataCallback(pos) → doorData
  └─► eventBus.emit('door-created', { element: doorData })
      │
      ├─► FloorPlanViewer: handleDoorCreated()
      │   └─► render(true)
      │
      └─► 2D.vue: handleDoorCreated()
          ├─► new Opening(doorData)
          ├─► floorPlan.addOpening(newOpening)
          ├─► getFlattenedActiveElementsForViewer()
          ├─► viewer.updateData(flattenedData)
          └─► viewer.render(true)
              │
              ▼
          OpeningRenderer: drawAll()
              │
              └─► createDoorGroup(...) → Final door render (with scale)
```

---

## KEY FUNCTIONS SUMMARY

| Function | Location | Purpose |
|----------|----------|---------|
| `handleChooseObject()` | `2D.vue:446` | UI trigger khi chọn door type |
| `enableDoorDrawing()` | `FloorPlanViewer.ts:831` | Initialize và enable door drawing |
| `DoorHelper.enable()` | `DoorHelper.ts:358` | Setup door drawing với config |
| `getDoorDimensions()` | `DoorHelper.ts:32` | Get default dimensions theo door type |
| `createDoorGroup()` | `DoorHelper.ts:62` | Factory function tạo door Konva.Group |
| `PlaceableDrawingHelper.enable()` | `PlaceableDrawingHelper.ts:30` | Setup preview và event listeners |
| `handleMouseMove()` | `PlaceableDrawingHelper.ts:74` | Update preview position |
| `handleMouseDown()` | `PlaceableDrawingHelper.ts:66` | Place element và emit event |
| `handleDoorCreated()` | `2D.vue:730` | Add door to floorPlan và re-render |
| `OpeningRenderer.drawAll()` | `OpeningRenderer.ts` | Render final door với `createDoorGroup` |

---

## KEY DIFFERENCES FROM OLD FLOW

1. **New Architecture**: Sử dụng `DoorHelper` + `PlaceableDrawingHelper` thay vì `DoorDrawHelper`
2. **Preview Group**: Created were by `createDoorGroup()` trước khi pass vào `PlaceableDrawingHelper`
3. **Reusable Function**: `createDoorGroup()` được dùng cho cả preview và final rendering
4. **Event-Driven**: Sử dụng EventBus pattern để communicate giữa components
5. **Scale Handling**: Preview không scale, final render có scale từ `this.scale`

