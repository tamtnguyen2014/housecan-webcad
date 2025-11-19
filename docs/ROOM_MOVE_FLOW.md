# Room Move Flow - Luồng Dữ Liệu Khi Di Chuyển Room

## Tổng Quan

Tài liệu này mô tả chi tiết luồng dữ liệu khi thực hiện thao tác di chuyển room, từ bước select room cho đến khi room được di chuyển sang vị trí mới.

---

## Các Bước Thực Hiện

### **Bước 1: Select Room (Click vào Room)**

#### 1.1. User Click vào Room
- **Event:** `click` trên `roomContainerGroup` (Konva.Group)
- **Handler:** `handleRoomClick(e: Konva.KonvaEventObject<MouseEvent>, roomData: RoomData)`

#### 1.2. Logic Selection (`RoomRenderer.ts:543-595`)
```typescript
// Xử lý multi-select với Ctrl key
const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

if (!isCtrlPressed) {
  // Nếu không nhấn Ctrl và room chưa được chọn, clear selection cũ
  if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
    this.clearSelection();
  }
}

// Toggle selection
if (this.selectedIds.has(id)) {
  // Deselect: xóa khỏi selectedIds, remove highlight
  this.selectedIds.delete(id);
  this._removeHighlight(id);
} else {
  // Select: thêm vào selectedIds, apply highlight
  this.selectedIds.add(id);
  this._applyHighlight(id);
}
```

#### 1.3. Update Transformer
```typescript
this._updateTransformer(); // Chỉ hiển thị transformer khi có đúng 1 room được chọn
```

**Logic Transformer (`RoomRenderer.ts:709-751`):**
- Nếu `selectedIds.size === 1`: Tạo `Konva.Transformer` attach vào room group
- Transformer có:
  - `borderDash: [3, 3]` (nét đứt)
  - `rotateEnabled: false`
  - `keepRatio: false`
  - Snap-aware anchors (nếu snap active)

#### 1.4. Emit Selection Event
```typescript
this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds));
// Payload: string[] - Array of selected room IDs
```

#### 1.5. Handler trong `page.tsx` (`page.tsx:70-76`)
```typescript
const handleRoomSelected = (selectedRoomIds: string[]) => {
  const roomId = selectedRoomIds.length > 0 ? selectedRoomIds[0] : null;
  setSelectedRoomId(roomId);
  setSelectedElementId(roomId);
  setSelectedElementType(roomId ? 'room' : null);
};
```

**Kết quả:**
- ✅ Selection box (transformer) xuất hiện quanh room
- ✅ Room được highlight
- ✅ State trong `page.tsx` được cập nhật

---

### **Bước 2: Nhấn Giữ Chuột và Di Chuyển (Drag)**

#### 2.1. Drag Start
- **Event:** `dragstart` trên `roomContainerGroup`
- **Handler:** `handleRoomDragStart(e: Konva.KonvaEventObject<DragEvent>, roomData: RoomData)`

**Logic (`RoomRenderer.ts:672-686`):**
```typescript
e.cancelBubble = true;

// Tự động select room nếu chưa được chọn khi bắt đầu drag
if (!this.selectedIds.has(roomData.id)) {
  this.clearSelection();
  this.selectedIds.add(roomData.id);
  this._applyHighlight(roomData.id);
  this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds));
}
```

**Kết quả:**
- ✅ Room được select nếu chưa select
- ✅ Highlight và transformer được apply

#### 2.2. Drag Move (Di chuyển trong khi drag)
- **Event:** `dragmove` trên `roomContainerGroup`
- **Handler:** `handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>)`

**Logic (`RoomRenderer.ts:485-499`):**
```typescript
const draggedGroup = e.target;
const draggedGroupPos = draggedGroup.position(); // Vị trí hiện tại của group đang được kéo
const draggedGroupId = draggedGroup.id();

// Đồng bộ vị trí cho tất cả các room được chọn (multi-select)
this.selectedIds.forEach((roomId) => {
  if (roomId !== draggedGroupId) {
    const otherGroup = this.konvaGroup.findOne(roomId);
    if (otherGroup) {
      otherGroup.position(draggedGroupPos); // Sync position
    }
  }
});
```

**Kết quả:**
- ✅ Tất cả các room được chọn di chuyển cùng nhau
- ✅ Chỉ update visual (Konva), chưa update model

---

### **Bước 3: Thả Chuột (Drag End)**

#### 3.1. Drag End Event
- **Event:** `dragend` trên `roomContainerGroup`
- **Handler:** `handleRoomDragEnd(e: Konva.KonvaEventObject<DragEvent>)`

#### 3.2. Tính Delta (`RoomRenderer.ts:501-514`)
```typescript
const draggedGroup = e.target as Konva.Group;
let finalPos = draggedGroup.position(); // Vị trí cuối cùng sau khi drag
const roomId = draggedGroup.id();
const roomData = this.data.find((r) => r.id === roomId);

// Tính delta (thay đổi vị trí)
const delta = {
  x: finalPos.x,  // Konva coordinates (đã scale)
  y: -finalPos.y, // Flip Y axis (Konva Y ngược với model Y)
};

// Check nếu không có drag thực sự (chỉ click)
if (delta.x === 0 && delta.y === 0) return;
```

**Lưu ý:**
- Delta được tính từ `finalPos` (vị trí tuyệt đối trong Konva)
- Không tính relative từ vị trí ban đầu
- `y` bị flip vì Konva có `scaleY: -1`

#### 3.3. Rotate Delta Theo Room Rotation (`RoomRenderer.ts:516-524`)
```typescript
const transformData = MathUtils.extractTransformData(roomData.transform);
const radians = (transformData.rotation * Math.PI) / 180;
const cos = Math.cos(radians);
const sin = Math.sin(radians);

// Rotate delta để tính toán đúng trong hệ tọa độ của room
const deltaForModel: Point = {
  x: delta.x * cos - delta.y * sin,
  y: delta.x * sin + delta.y * cos,
};
```

**Mục đích:**
- Room có thể bị rotate, cần rotate delta về hệ tọa độ model

#### 3.4. Update Room Position trong Renderer Data (`RoomRenderer.ts:526-528`)
```typescript
this.selectedIds.forEach((selectedRoomId) => {
  this.updateRoomPosition(selectedRoomId, deltaForModel);
});
```

**Logic `updateRoomPosition` (`RoomRenderer.ts:640-657`):**
```typescript
private updateRoomPosition(roomId: string, delta: Point): void {
  const room = this.data.find((r) => r.id === roomId);
  if (!room) return;

  // Update transform matrix (primary method)
  if (room.transform && room.transform.length === 16) {
    room.transform[12] += delta.x; // X position trong transform matrix
    room.transform[14] += delta.y; // Y position trong transform matrix (z trong 3D)
  } else {
    // Fallback: update center và polygon nếu không có transform
    room.center.x += delta.x;
    room.center.y += delta.y;
    room.polygon = room.polygon.map((p) => ({
      x: p.x + delta.x,
      y: p.y + delta.y,
    }));
  }
}
```

**Lưu ý:**
- Transform matrix là 4x4 (16 elements)
- Index 12 = X translation
- Index 14 = Z translation (Y trong 2D model)

#### 3.5. Re-render (`RoomRenderer.ts:530`)
```typescript
this.drawAll(); // Re-draw tất cả rooms với data đã được update
```

#### 3.6. Emit Event để Update Model (`RoomRenderer.ts:532-540`)
```typescript
const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(
  this.selectedIds
).map((id) => ({
  roomId: id,
  delta: deltaForModel, // Delta đã được rotate
}));

this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
```

**Payload Structure:**
```typescript
type RoomDraggedPayload = {
  roomId: string;
  delta: { x: number; y: number }; // Delta trong model coordinates
}
```

#### 3.7. Handler trong `page.tsx` (`page.tsx:102-113`)
```typescript
const handleRoomsDragged = (payload: Array<{ roomId: string; delta: { x: number; y: number } }>) => {
  payload.forEach(({ roomId, delta }) => {
    const room = floorPlanRef.current.getRoomById(roomId);
    if (room && room.floors.length > 0) {
      const transform = room.floors[0].transform; // THREE.Matrix4
      const currentTransform = transform.toArray(); // Convert to array
      
      // Update position trong transform matrix
      currentTransform[12] += delta.x; // X translation
      currentTransform[14] += delta.y; // Z translation (Y in 2D)
      
      // Apply lại transform
      transform.fromArray(currentTransform);
    }
  });
};
```

**Kết quả:**
- ✅ FloorPlan model được update
- ✅ Transform matrix trong Room.floors[0].transform được cập nhật
- ✅ Dữ liệu persistent được lưu

---

## Sơ Đồ Luồng Dữ Liệu

```
┌─────────────────────────────────────────────────────────────────┐
│                    USER ACTION: Click Room                      │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  RoomRenderer.handleRoomClick()                                 │
│  - Update selectedIds Set                                       │
│  - Apply/Remove Highlight                                       │
│  - Call _updateTransformer()                                    │
│  - Emit 'room-selection-changed' event                         │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  Transformer Created (Selection Box)                            │
│  - Konva.Transformer với room group                             │
│  - Border dash, no rotation                                     │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  page.tsx: handleRoomSelected()                                 │
│  - Update selectedRoomId state                                  │
│  - Update selectedElementId, selectedElementType                │
└─────────────────────────────────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────┐
│              USER ACTION: Nhấn Giữ & Di Chuyển                  │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  RoomRenderer.handleRoomDragStart()                             │
│  - Auto-select nếu chưa select                                  │
│  - Emit 'room-selection-changed'                                │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  RoomRenderer.handleRoomDragMove()                              │
│  - Lấy position của group đang được kéo                         │
│  - Sync position cho tất cả selected rooms                      │
│  - Chỉ update visual (Konva), chưa update model                 │
└─────────────────────────────────────────────────────────────────┘


┌─────────────────────────────────────────────────────────────────┐
│                  USER ACTION: Thả Chuột                         │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  RoomRenderer.handleRoomDragEnd()                               │
│  ├─ Tính delta từ finalPos                                     │
│  ├─ Rotate delta theo room rotation                            │
│  ├─ Update room.transform trong RoomRenderer.data               │
│  ├─ Call drawAll() để re-render                                │
│  └─ Emit 'rooms-dragged' event                                 │
└─────────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│  page.tsx: handleRoomsDragged()                                 │
│  - Lấy Room từ FloorPlan model                                  │
│  - Update room.floors[0].transform (THREE.Matrix4)              │
│  - Persistent data được lưu                                     │
└─────────────────────────────────────────────────────────────────┘
```

---

## Các Điểm Quan Trọng

### 1. **Coordinate System Conversion**
- **Konva Coordinates:** `(x, y)` với `scaleY: -1` (Y ngược)
- **Model Coordinates:** `(x, y)` với Y dương hướng lên
- **Conversion:** `delta.y = -finalPos.y` khi convert từ Konva sang Model

### 2. **Transform Matrix**
- Room position được lưu trong `transform` matrix (4x4)
- Index 12 = X translation
- Index 14 = Z translation (Y trong 2D)
- Cần rotate delta nếu room bị rotate

### 3. **Multi-Select Support**
- Có thể select nhiều rooms với Ctrl+Click
- Khi drag, tất cả selected rooms di chuyển cùng nhau
- Delta được apply cho tất cả selected rooms

### 4. **Data Flow**
1. **Visual Update (Konva):** Trong `dragmove` - real-time
2. **Renderer Data Update:** Trong `dragend` - update `RoomRenderer.data`
3. **Model Update:** Trong `handleRoomsDragged` - update `FloorPlan` model

### 5. **Transformer (Selection Box)**
- Chỉ hiển thị khi có đúng 1 room selected
- Tự động destroy/recreate khi selection thay đổi
- Có snap-aware anchors nếu snap active

---

## File References

### Key Files:
- `src/FloorPlan/presentation/renderers/RoomRenderer.ts`
  - `handleRoomClick()`: Line 543-595
  - `handleRoomDragStart()`: Line 672-686
  - `handleRoomDragMove()`: Line 485-499
  - `handleRoomDragEnd()`: Line 501-541
  - `updateRoomPosition()`: Line 640-657
  - `_updateTransformer()`: Line 709-751

- `demo-webcad/app/2d/page.tsx`
  - `handleRoomSelected()`: Line 70-76
  - `handleRoomsDragged()`: Line 102-113

- `src/FloorPlan/domain/models/FloorPlan.ts`
  - `getRoomById()`: Method để lấy Room từ model

---

## Event Bus Events

### Emitted Events:
1. **`room-selection-changed`**
   - **Payload:** `string[]` - Array of selected room IDs
   - **Emitted by:** `RoomRenderer.handleRoomClick()`, `handleRoomDragStart()`
   - **Handler:** `page.tsx: handleRoomSelected()`

2. **`rooms-dragged`**
   - **Payload:** `RoomDraggedPayload[]`
   ```typescript
   type RoomDraggedPayload = {
     roomId: string;
     delta: { x: number; y: number };
   }
   ```
   - **Emitted by:** `RoomRenderer.handleRoomDragEnd()`
   - **Handler:** `page.tsx: handleRoomsDragged()`

---

## Tóm Tắt

1. **Select:** Click → `handleRoomClick` → Update selection → Create transformer → Emit `room-selection-changed`
2. **Drag Start:** Nhấn giữ → `handleRoomDragStart` → Auto-select nếu cần
3. **Drag Move:** Di chuyển → `handleRoomDragMove` → Sync visual cho all selected rooms
4. **Drag End:** Thả chuột → `handleRoomDragEnd` → Tính delta → Update renderer data → Emit `rooms-dragged`
5. **Model Update:** `handleRoomsDragged` → Update FloorPlan model → Persistent data

