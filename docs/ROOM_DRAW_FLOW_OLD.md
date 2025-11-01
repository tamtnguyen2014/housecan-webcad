# Room Drawing Flow - OLD VERSION (fbd40b6)

## Overview
Flow vẽ phòng version cũ sử dụng `RoomDrawHelper` class chứa toàn bộ logic drag + point drawing.

## Complete Function Flow

### 1. Enable Room Drawing
```
enableRoomDrawing(mode, roomType)
├─ FloorPlanViewer.ts:739
├─ Khởi tạo RoomDrawHelper (nếu chưa có):
│  └─ RoomDrawHelper(stage, mainLayer, floorPlanGroup, eventBus, scale=100)
│     └─ DrawGroup = floorPlanGroup (scaleX=100, scaleY=-100)
│
├─ Set room type:
│  └─ roomDrawHelper.setRoomType(roomType)
│
└─ enable(mode):
   └─ RoomDrawHelper.enable(mode)
      ├─ Set cursor to 'crosshair'
      ├─ Add event listeners: mousedown, mousemove, mouseup, dblclick
      └─ Clear preview
```

### 2. RoomDrawHelper Class Structure

**Properties:**
- `stage, layer, drawGroup, eventBus, scale`
- `config: RoomDrawConfig` (fillColor, strokeColor, strokeWidth, previewOpacity, pointRadius, pointColor, minPoints)
- Drawing state: `currentMode, isDrawing, startPoint, points[], previewShape, pointShapes[]`
- `selectedRoomType`

**Methods:**
- `enable(mode), disable()`
- `handleMouseDown, handleMouseMove, handleMouseUp, handleDblClick`
- `getCanvasPosition(e)`
- DRAG: `startDragMode, updateDragPreview, completeDragMode`
- POINT: `addPoint, updatePointPreview, completePointMode`
- `completeDrawing(polygon), convertToRawRoomData(polygon), createWallsFromPolygon(polygon)`

### 3. Handle Mouse Down
```
handleMouseDown(e)
├─ RoomDrawHelper.ts:131
├─ Stop event propagation
├─ getCanvasPosition(e) → Point {x, y}
│  └─ RoomDrawHelper.ts:192
│     ├─ stage.getPointerPosition() → pointer
│     ├─ drawGroup.getAbsoluteTransform().copy().invert()
│     └─ transform.point(pointer) → local coords trong floorPlanGroup
│
└─ Route to mode:
   ├─ DRAG mode: startDragMode(pos)
   └─ POINT mode: addPoint(pos)
```

### 4. DRAG Mode Flow

**startDragMode(pos):** Lines 216-239
```
startDragMode(pos)
├─ isDrawing = true
├─ startPoint = pos
└─ Create Konva.Rect preview:
   └─ new Konva.Rect({
        x: pos.x,
        y: pos.y,
        width: 0,
        height: 0,
        fill: config.fillColor,
        stroke: config.strokeColor,
        strokeWidth: config.strokeWidth / scale,
        opacity: config.previewOpacity
      })
   └─ drawGroup.add(previewShape)
   └─ layer.batchDraw()
```

**handleMouseMove:** Lines 154-169
```
handleMouseMove(e)
├─ getCanvasPosition(e) → currentPos
└─ if DRAG mode && isDrawing:
   └─ updateDragPreview(currentPos)
      ├─ width = currentPos.x - startPoint.x
      ├─ height = currentPos.y - startPoint.y
      ├─ previewShape.width(width)
      ├─ previewShape.height(height)
      └─ layer.batchDraw()
```

**handleMouseUp:** Lines 174-178
```
handleMouseUp()
└─ if DRAG mode && isDrawing:
   └─ completeDragMode()
```

**completeDragMode:** Lines 261-276
```
completeDragMode()
├─ Get rect from previewShape
├─ Convert rect to polygon:
│  └─ polygon = [
│       { x: rect.x(), y: rect.y() },
│       { x: rect.x() + rect.width(), y: rect.y() },
│       { x: rect.x() + rect.width(), y: rect.y() + rect.height() },
│       { x: rect.x(), y: rect.y() + rect.height() }
│     ]
│
└─ completeDrawing(polygon)
```

### 5. Complete Drawing

**completeDrawing(polygon):** Lines 348-378
```
completeDrawing(polygon)
├─ convertToRawRoomData(polygon)
│  └─ Return rawRoomData
│
├─ Create payload:
│  └─ { mode: currentMode, polygon, rawRoomData }
│
├─ eventBus.emit('room-drawn', payload)
│  └─ Listeners in FloorPlanViewer → handleRoomDrawn → emit 'room-created'
│
├─ Clear drawing state:
│  ├─ clearPreview()
│  ├─ points = []
│  ├─ isDrawing = false
│  └─ startPoint = null
```

**convertToRawRoomData(polygon):** Lines 383-417
```
convertToRawRoomData(polygon)
├─ Create transform matrix:
│  └─ THREE.Matrix4().setPosition(0, 0, 0) → identity at origin
│  └─ transformArray = [identity matrix]
│
├─ createWallsFromPolygon(polygon)
│  └─ Return walls array
│
└─ Return:
   {
     identifier: `room_${Date.now()}`,
     name: selectedRoomType?.name || 'New Room',
     transform: transformArray,
     walls: walls,
     floors: [...]
   }
```

**createWallsFromPolygon(polygon):** Lines 422-458
```
createWallsFromPolygon(polygon)
└─ For each polygon edge:
   ├─ Calculate wall center: centerX, centerY
   ├─ Calculate wall length: Math.sqrt((end.x - start.x)² + (end.y - start.y)²)
   ├─ Calculate rotation angle: Math.atan2(end.y - start.y, end.x - start.x)
   ├─ Create wall transform matrix:
   │  └─ THREE.Matrix4().setPosition(centerX, 0, centerY).makeRotationY(angle)
   └─ Return:
      {
        identifier: `wall_${Date.now()}_${i}`,
        transform: wallTransformArray,
        dimensions: [length, 3000, 200]
      }
```

### 6. POINT Mode Flow (Alternative)

**handleDblClick:** Lines 183-187
```
handleDblClick()
└─ if POINT mode && points.length >= minPoints:
   └─ completePointMode()
      └─ completeDrawing(points)
```

**addPoint(pos):** Lines 283-304
```
addPoint(pos)
├─ points.push(pos)
├─ Create point visual indicator (Konva.Circle)
├─ drawGroup.add(pointShape)
└─ updatePointPreview(pos)
```

**updatePointPreview(currentPos):** Lines 309-336
```
updatePointPreview(currentPos)
├─ Clear existing preview
├─ Create preview polygon (Konva.Line)
│  └─ points = [...this.points, currentPos]
├─ drawGroup.add(previewShape)
└─ layer.batchDraw()
```

### 7. Render Room (Same as New Version)

**drawSingleRoom:** RoomRenderer.ts:135
```
drawSingleRoom(room)
├─ _applyTransform(room.polygon, room.transform)
│  └─ Extract transform data, apply rotation + translation
│
├─ Konva.Line với transformPoints
├─ drawRoomWalls(room, containerGroup)
├─ Konva.Text label
└─ Add containerGroup vào groups.rooms
```

## Key Coordinate Flow

### Mouse → Preview → Render
```
1. Mouse click
   ↓
2. getCanvasPosition(e)
   ├─ stage.getPointerPosition() → pointer (stage coords)
   ├─ drawGroup.getAbsoluteTransform().copy().invert() → invert transform
   └─ transform.point(pointer) → local coords trong floorPlanGroup
   ↓
3. Preview rect
   ├─ rect.x = pos.x (local coord)
   ├─ rect.y = pos.y (local coord)
   ├─ Preview added to drawGroup (floorPlanGroup)
   └─ floorPlanGroup has scaleY = -100 → display correctly
   ↓
4. completeDragMode → polygon
   ├─ polygon = [rect corners] → local coords trong floorPlanGroup
   └─ All coords are in floorPlanGroup space
   ↓
5. convertToRawRoomData(polygon)
   ├─ transform = identity matrix at (0,0,0)
   ├─ polygon points = local coords (not transformed)
   └─ walls created with polygon coords
   ↓
6. Render
   ├─ _applyTransform(polygon, transform)
   │  └─ transform = identity → no translation/rotation
   │  └─ polygon → transformPoints (same coords)
   ├─ Konva.Line created with transformPoints
   ├─ Line added to groups.rooms
   └─ groups.rooms is child of floorPlanGroup → same scale
   ↓
7. Display
   └─ floorPlanGroup.scaleY = -100 → correct display
```

## Differences from New Version

### Old Version (fbd40b6)
- **Architecture**: Single `RoomDrawHelper` class with all logic
- **Preview**: Added to `drawGroup` (floorPlanGroup)
- **Polygon**: Created from rect.x(), rect.y(), rect.width(), rect.height()
- **Config**: Has config object with styling

### New Version (after refactor)
- **Architecture**: Split into `DragDrawingHelper`, `PointDrawingHelper` classes + helper functions
- **Preview**: Added to `drawGroup` (floorPlanGroup) - SAME
- **Polygon**: Created from rect.x, rect.y, rect.width, rect.height - SAME
- **Config**: Config passed to helpers

## Conclusion

**Both versions have IDENTICAL coordinate flow:**
1. Preview và render đều dùng floorPlanGroup (scaleY=-100)
2. Polygon coords đều là local trong floorPlanGroup
3. Transform đều là identity tại (0,0,0)
4. Render đều dùng _applyTransform với identity transform

**Vậy tại sao new version bị lỗi?**
- Cần check xem có gì khác trong quá trình convert hay render không
- Có thể là bug trong _applyTransform hoặc groups.rooms setup

