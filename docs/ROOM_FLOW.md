# FLOW TẠO PHÒNG HIỆN TẠI

## 1. UI TRIGGER (2D.vue)

```
User click room type
├── handleChooseObject(room.key) - line 490-509
├── Find room type from menus.room
├── Create roomTypeData { id, name, color, icon }
├── Set state.selectedRoomType
└── viewer.enableRoomDrawing(state.drawMode, state.selectedRoomType) - line 504
```

**Vị trí:** `src/views/2D.vue:490-509`

## 2. FLOOR PLAN VIEWER

```typescript
enableRoomDrawing(mode: DrawMode, roomType?: any) - line 739
├── Lazy init RoomDrawHelper (nếu chưa có)
├── Set room type vào RoomDrawHelper
├── Disable stage dragging
├── Disable room dragging
└── roomDrawHelper.enable(mode) - line 778
```

**Vị trí:** `src/FloorPlan/presentation/FloorPlanViewer.ts:739-778`

## 3. ROOM DRAW HELPER

### Enable (line 80-102)
```typescript
enable(mode: DrawMode)
├── Set currentMode
├── Reset state (isDrawing, startPoint, points)
├── Set cursor = 'crosshair'
├── Clear preview
└── Add event listeners:
    ├── mousedown -> handleMouseDown
    ├── mousemove -> handleMouseMove
    ├── mouseup -> handleMouseUp
    └── dblclick -> handleDblClick
```

### Handle Mouse Events

#### DRAG MODE (line 144-177)
```
handleMouseDown (line 131)
└── startDragMode(pos)
    ├── Set isDrawing = true
    ├── Set startPoint = pos
    └── Create preview rectangle

handleMouseMove (line 154-169)
└── updateDragPreview(currentPos)
    └── Update rectangle size

handleMouseUp (line 174-177)
└── completeDragMode()
    ├── Calculate final rectangle
    ├── completeDrawing()
    └── emit 'room-drawn' event
```

#### POINT MODE (line 147, 167-168, 183-186)
```
handleMouseDown (line 131)
└── addPoint(pos)
    ├── Add point to array
    ├── Create point marker (circle)
    └── Update preview line

handleMouseMove (line 154-169)
└── updatePointPreview(pos)
    └── Update preview polygon line

handleDblClick (line 183-186)
└── completePointMode()
    ├── Check minPoints >= 3
    ├── completeDrawing()
    └── emit 'room-drawn' event
```

### Complete Drawing (line ~275-355)
```typescript
completeDrawing()
├── Create Room instance
├── Set room type, polygon, center
├── Add room to floorPlan model
└── emit 'room-drawn' event
```

**Vị trí:** `src/FloorPlan/presentation/helpers/RoomDrawHelper.ts`

## 4. EVENT HANDLER (FloorPlanViewer)

```typescript
handleRoomDrawn(payload) - line 758-780
├── Create Room instance
├── Add room to floorPlan model
├── Update viewer's data
├── Render room
└── Re-enable dragging
```

**Vị trí:** `src/FloorPlan/presentation/FloorPlanViewer.ts:758-780`

---

## FLOW TÓM TẮT

```
1. UI (2D.vue)
   └── User click room type → enableRoomDrawing(mode, roomType)

2. FloorPlanViewer
   └── enableRoomDrawing() → roomDrawHelper.enable(mode)

3. RoomDrawHelper
   ├── Enable mode (DRAG hoặc POINT)
   ├── Setup event listeners
   └── Handle mouse events

4. Drawing Events
   ├── DRAG: mousedown → mousemove → mouseup → complete
   └── POINT: mousedown → mousemove → dblclick → complete

5. Complete Drawing
   ├── Create Room instance
   ├── Add to floorPlan
   └── emit 'room-drawn' event

6. Event Handler (FloorPlanViewer)
   ├── handleRoomDrawn()
   ├── Render room
   └── Re-enable dragging
```

---

## CÁC ENUM VÀ TYPES

```typescript
// RoomDrawHelper.ts
enum DrawMode {
  NONE = 'none',
  DRAG = 'drag',
  POINT = 'point'
}

interface CreatedRoomPayload {
  mode: DrawMode
  polygon: Point[]
  rawRoomData: any
}

interface RoomDrawConfig {
  fillColor: string
  strokeColor: string
  strokeWidth: number
  previewOpacity: number
  pointRadius: number
  pointColor: string
  minPoints: number
}
```

---

## ĐIỂM KHÁC BIỆT DRAG vs POINT

| | DRAG Mode | POINT Mode |
|---|---|---|
| **Trigger** | mousedown → mouseup | mousedown → dblclick |
| **Shape** | Rectangle | Polygon |
| **Points** | 4 points (auto) | Unlimited |
| **Finish** | mouseup | dblclick |
| **Min points** | N/A | 3 |
| **Preview** | Rectangle | Polygon line + markers |

