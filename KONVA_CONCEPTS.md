# KONVA.JS CONCEPTS - STAGE, LAYER, GROUP

## 📊 CẤU TRÚC HỆ THỐNG HIEARCHY

```
Stage (Container - Canvas)
│
├── Layer 1 (Drawing surface 1)
│   ├── Group (doors-group)
│   │   ├── Rect (door-1)
│   │   └── Rect (door-2)
│   ├── Group (stairs-group)
│   │   ├── Image (stair-1)
│   │   └── Image (stair-2)
│   └── Rect (drawing-preview)
│
├── Layer 2 (Drawing surface 2)
│   ├── Group (rooms-group)
│   │   ├── Group (room-1)
│   │   │   ├── Rect (background)
│   │   │   └── Text (label)
│   │   └── Group (room-2)
│   └── Group (walls-group)
│
└── Layer 3 (UI overlay layer)
    └── Group (dimensions-group)
```

---

## 🎭 STAGE (Container)

**Định nghĩa:** Container chứa tất cả các layer, tương tự HTML5 `<canvas>` element.

### Đặc điểm:
- **1 Stage = 1 Canvas DOM element**
- Quản lý tất cả layers
- Handle events (mousedown, mousemove, click...)
- Quản lý zoom, pan, drag
- Transform coordinates

### Tương tự:
```html
<canvas id="myCanvas" width="800" height="600"></canvas>
```

```typescript
const stage = new Konva.Stage({
  container: 'myCanvas',
  width: 800,
  height: 600
})
```

### Vai trò trong project:
```typescript
// FloorPlanViewer.ts
private stage: Konva.Stage
this.stage = new Konva.Stage({
  container: 'floorplan-viewer',
  width: window.innerWidth,
  height: window.innerHeight
})
```

**Stage quản lý:**
- Container cho tất cả layers
- Mouse/touch events
- Zoom, pan
- Coordinate transformation

---

## 🖼️ LAYER (Drawing Surface)

**Định nghĩa:** Surface để vẽ, mỗi layer có 1 canvas DOM element riêng.

### Đặc điểm:
- **1 Layer = 1 Canvas element**
- Tách biệt các nhóm elements khác nhau
- Nhiều layers để control rendering order
- Layers có thể bật/tắt, opacity
- Hiệu năng tốt khi tách riêng (batch draw)

### Tương tự:
```javascript
const ctx = document.getElementById('canvas').getContext('2d')
// Tương đương với 1 Layer
```

```typescript
const layer = new Konva.Layer()
stage.add(layer)
```

### Vai trò trong project:
```typescript
// FloorPlanViewer.ts
private mainLayer: Konva.Layer  // Main drawing surface
private drawLayer: Konva.Layer  // Preview layer
private gridLayer: Konva.Layer  // Grid layer

mainLayer = new Konva.Layer()
stage.add(mainLayer)
```

**Chúng ta có 3 layers:**
1. **mainLayer**: Chứa rooms, doors, stairs đã vẽ
2. **drawLayer**: Chứa preview khi đang vẽ (transient)
3. **gridLayer**: Chứa grid lines

**Tại sao tách ra?**
- **Performance**: Khi update chỉ cần redraw 1 layer
- **Separation**: Preview tách biệt với content
- **Control**: Có thể ẩn/hiện từng layer

---

## 👥 GROUP (Container cho shapes)

**Định nghĩa:** Container nhóm các shapes, dùng để transform/nested.

### Đặc điểm:
- **Group KHÔNG phải canvas element**, chỉ là container
- Có thể chứa shapes hoặc groups khác (nested)
- Transform toàn bộ group (move, scale, rotate)
- Event listeners cho cả group
- Tổ chức và gom các shapes liên quan

### Tương tự:
```html
<div class="room-group">
  <div class="background"></div>
  <div class="label"></div>
</div>
```

```typescript
const roomGroup = new Konva.Group({
  x: 100,
  y: 100,
  draggable: true
})

const rect = new Konva.Rect({ width: 200, height: 300 })
const text = new Konva.Text({ text: 'Bedroom' })

roomGroup.add(rect)
roomGroup.add(text)

layer.add(roomGroup)
```

### Vai trò trong project:
```typescript
// FloorPlanViewer.ts
this.floorPlanGroup = new Konva.Group({ 
  name: 'floorplan-group',
  draggable: false 
})

const doorGroup = new Konva.Group({
  name: 'door-group'
})

const stairGroup = new Konva.Group({
  name: 'stair-group'
})

floorPlanGroup.add(doorGroup)
floorPlanGroup.add(stairGroup)
```

**Tại sao cần group?**
1. **Tổ chức code**: Gom door vào 1 nhóm, stair vào 1 nhóm
2. **Transform chung**: Scale/rotate toàn bộ door elements
3. **Event handling**: Click on group → select all children
4. **Performance**: Batch operations trên group

**Ví dụ thực tế:**
```typescript
// door-group chứa tất cả doors
doors.forEach(door => {
  const doorGroup = new Konva.Group({ id: door.id })
  doorGroup.add(rect)  // Rectangle
  doorGroup.add(arc)   // Door swing arc
  doorGroup.add(text)  // Door label
  
  // Add to layer
  doorGroupLayer.add(doorGroup)
})

// Toàn bộ room-group chứa polygon
const roomGroup = new Konva.Group({ id: room.id })
polygon.forEach(point => {
  roomGroup.add(createPointShape(point))
})
roomLayer.add(roomGroup)
```

---

## 📐 COORDINATE SYSTEMS

### Stage Coordinates
```
┌─────────────────┐
│  (0,0)          │
│      (100,100)  │
│                 │
└─────────────────┘
   Stage coordinates
   (Pixel coordinates)
```

### Layer Coordinates
```
Làm việc với stage coordinates
Layer không có coordinate system riêng
```

### Group Coordinates
```
Group có local coordinate system

┌─────────────┐
│(0,0)   group│
│  ┌────┐     │
│  │rect│ ← local (x,y) trong group
│  └────┘     │
└─────────────┘
  group.worldPosition (x,y)
```

### Transform
```typescript
// Stage coordinates → Layer coordinates
const pointer = stage.getPointerPosition()
// pointer = { x: 500, y: 300 } (stage coordinates)

// Stage → Group coordinates
const transform = doorGroup.getAbsoluteTransform().invert()
const localPos = transform.point(pointer)
// localPos = { x: 250, y: 150 } (group-local coordinates)
```

**Tại sao cần transform?**
- Click vào stage → cần biết vị trí trong group
- Drag group → update vị trí local
- Render shapes → vẽ ở group-local coordinates

---

## 🎯 VÍ DỤ TRONG PROJECT

### Drawing Flow
```typescript
// 1. User click on stage
stage.on('click', () => {
  // 2. Get stage coordinates
  const pointer = stage.getPointerPosition()
  
  // 3. Transform to group coordinates
  const transform = drawGroup.getAbsoluteTransform().invert()
  const localPos = transform.point(pointer)
  
  // 4. Create shape at local position
  const rect = new Konva.Rect({
    x: localPos.x,  // ← Group-local coordinates
    y: localPos.y
  })
  
  // 5. Add to group
  drawGroup.add(rect)
  
  // 6. Layer renders it
  layer.batchDraw()
})
```

### Nested Groups
```typescript
// Main group
const floorPlanGroup = new Konva.Group({ name: 'floorplan' })

// Rooms group
const roomsGroup = new Konva.Group({ name: 'rooms' })

// Each room is a group
const room1 = new Konva.Group({ name: 'room-1' })
room1.add(new Konva.Rect())  // Background
room1.add(new Konva.Text())  // Label

roomsGroup.add(room1)
floorPlanGroup.add(roomsGroup)
layer.add(floorPlanGroup)

// Hierarchy:
// Layer → floorPlanGroup → roomsGroup → room1 → [rect, text]
```

---

## 🔍 TÓM TẮT

| | Stage | Layer | Group |
|---|---|---|---|
| **Type** | Container | Canvas | Container |
| **Count** | 1 | Nhiều | Nhiều |
| **DOM** | Canvas element | Canvas element | ❌ No DOM |
| **Purpose** | Quản lý canvas | Drawing surface | Tổ chức shapes |
| **Hierarchy** | Top level | Stage → Layer | Layer → Group → Shapes |
| **Transform** | Zoom, pan | None | Yes |
| **Events** | Mouse/touch | Forward | Forward |

**Quan hệ:**
```
Stage (1)
  └── Layer (N) - nhiều layers để tách biệt rendering
      └── Group (N) - nhiều groups để tổ chức
          └── Shapes (N) - rect, circle, text, image...
```

**Trong project của bạn:**
```typescript
Stage
  ├── mainLayer (rooms, doors, stairs đã vẽ)
  │   └── floorPlanGroup
  │       ├── roomsGroup → nhiều room-groups
  │       ├── doorsGroup → nhiều door-groups
  │       └── stairsGroup → nhiều stair-groups
  ├── drawLayer (preview khi đang vẽ)
  │   └── previewGroup
  └── gridLayer (grid lines)
```

