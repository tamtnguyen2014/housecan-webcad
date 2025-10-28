# FLOW VẼ CỬA HIỆN TẠI

## 1. UI TRIGGER (2D.vue)

```
User click door type
├── handleChooseObject('single' hoặc 'double') - line 470-487
├── Find door type from menus.doorTypes
├── Set state.selectedDoorType = doorType
├── Set state.isDrawingDoor = true
├── Set state.activeMenu = 'door-drawing'
└── viewer.enableDoorDrawing(doorType) - line 479
```

**Vị trí:** `src/views/2D.vue:470-487`

---

## 2. FLOOR PLAN VIEWER

```typescript
enableDoorDrawing(doorType?: any) - line 826
├── Lazy init DoorDrawHelper (nếu chưa có)
├── Listen for 'door-created' event → handleDoorCreated()
├── Disable room drawing
├── Disable stage dragging
├── Disable room dragging
└── doorDrawHelper.enableDoorDrawing(doorType) - line 866
```

**Vị trí:** `src/FloorPlan/presentation/FloorPlanViewer.ts:826-869`

---

## 3. DOOR DRAW HELPER

### Enable (line 59-89)
```typescript
enableDoorDrawing(doorType)
├── Set isEnabled = true
├── Set doorType (default hoặc từ config)
├── Create preview door immediately - createPreviewDoor()
├── Move preview to current mouse position
└── Setup listeners:
    ├── mousemove → handleMouseMove
    └── mousedown → handleMouseDown
```

### Create Preview Door (line 199-283)
```typescript
createPreviewDoor()
├── Clear existing preview
├── Get current mouse position
├── Create previewDoor Group
│   ├── x, y: từ mouse position
│   ├── rotation: 180
│   ├── width: 50
│   └── height: 10
├── Create rect (door body)
│   ├── fill: rgba(255,0,0,0.2)
│   ├── stroke: '#9ca3af'
│   └── size: 50 x 10
├── Create arc (door swing)
│   ├── innerRadius: 0
│   ├── outerRadius: 48
│   └── angle: 30
├── Add rect + arc to previewDoor
├── Add previewDoor to mainLayer
└── batchDraw()
```

**Vị trí:** `src/FloorPlan/presentation/helpers/DoorDrawHelper.ts:59-283`

---

## 4. MOUSE EVENTS

### Mouse Move (line 155-162)
```typescript
handleMouseMove(e)
├── Check isEnabled && previewDoor
├── Get position from stage
│   └── getCanvasPosition(e.evt)
└── updatePreviewPosition(pos)
    └── previewDoor.position(pos)
```

### Mouse Down (line 136-150)
```typescript
handleMouseDown(e)
├── Check isEnabled && doorType
├── Stop event propagation
├── Get position from stage
└── placeDoor(pos)
```

---

## 5. PLACE DOOR

```typescript
placeDoor(pos) - line 299-329
├── convertToRawDoorData(pos)
│   └── Create door data:
│       ├── identifier: door_timestamp_random
│       ├── name: doorType.name
│       ├── type: 'opening'
│       ├── dimensions: [width/100, thickness/100, height/100]
│       ├── transform: Matrix4.setPosition(x, 0, y).toArray()
│       ├── x: pos.x (stage coordinates)
│       ├── y: pos.y (stage coordinates)
│       └── category: { opening: { isOpen: false, swingAngle: 0 } }
├── Create Opening instance
│   └── const door = new Opening(doorData)
└── emit 'door-created' event
    └── { door, doorType }
```

**Vị trí:** `src/FloorPlan/presentation/helpers/DoorDrawHelper.ts:299-362`

---

## 6. EVENT HANDLERS

### FloorPlanViewer (line 893-898)
```typescript
handleDoorCreated(payload)
└── this.render(true)
    └── Re-render to show new door
```

### 2D.vue (line 672-686)
```typescript
handleDoorCreated(payload)
├── Get door instance từ payload
├── state.floorPlan.addOpening(door)
├── Get flattened data
│   └── state.floorPlan.getFlattenedActiveElementsForViewer()
├── viewer.updateData(flattenedData)
└── viewer.render(true)
```

**Vị trí:** 
- `src/FloorPlan/presentation/FloorPlanViewer.ts:893-898`
- `src/views/2D.vue:672-686`

---

## FLOW TÓM TẮT

```
1. UI (2D.vue)
   └── User click door type → enableDoorDrawing()

2. FloorPlanViewer
   └── enableDoorDrawing() → doorDrawHelper.enableDoorDrawing()

3. DoorDrawHelper
   ├── Create preview door ngay lập tức
   ├── Setup mouse listeners (mousemove, mousedown)
   └── Preview follows mouse

4. Mouse Events
   ├── mousemove → Update preview position
   └── mousedown → placeDoor()

5. Place Door
   ├── convertToRawDoorData(pos)
   ├── Create Opening instance
   └── emit 'door-created' event

6. Event Handlers
   ├── FloorPlanViewer: render()
   └── 2D.vue: addOpening() → updateData() → render()
```

---

## ĐẶC ĐIỂM DOOR DRAWING

| Đặc điểm | Mô tả |
|---|---|
| **Mode** | Click-to-place |
| **Preview** | Có preview theo chuột (rect + arc) |
| **Coordinate** | Stage coordinates |
| **Transform** | Matrix4 (Three.js) |
| **Event** | 'door-created' |
| **Data** | Opening instance |
| **Update** | Add to floorPlan → flatten → render |

---

## SO SÁNH DOOR vs ROOM

| | Door | Room |
|---|---|---|
| **Mode** | Click-to-place | Drag hoặc Point |
| **Preview** | Preview ngay khi enable | Preview khi drawing |
| **Mouse** | mousemove + mousedown | mousedown → mousemove → mouseup/dblclick |
| **Finish** | mousedown | mouseup (drag) / dblclick (point) |
| **Data** | Opening | Room |
| **Polygon** | Không (rectangle preset) | Có (polygon tự do) |

---

## KHÁC BIỆT SO VỚI STAIR

Giống nhau:
- ✅ Click-to-place mode
- ✅ Có preview theo chuột
- ✅ Dùng stage coordinates
- ✅ Setup listeners: mousemove + mousedown

Khác nhau:
- ❌ Door: preview là rect + arc
- ❌ Stair: preview là rect + image
- ❌ Door: tạo Opening instance
- ❌ Stair: tạo raw stair data

