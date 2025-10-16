# Flow Khi Drag Room

## 📋 Tổng Quan

Tài liệu này mô tả chi tiết flow (luồng hoạt động) khi người dùng drag (kéo) một room trong ứng dụng WebCAD 2D.

---

## 🔄 Flow Diagram

```
1. User bắt đầu drag room
   ↓
2. handleRoomDragStart() được gọi
   ↓
3. Room được select và highlight
   ↓
4. User kéo room (drag move)
   ↓
5. handleRoomDragMove() được gọi
   ↓
6. User thả chuột (drag end)
   ↓
7. handleRoomDragEnd() được gọi
   ↓
8. Tính toán delta (thay đổi vị trí)
   ↓
9. Reset position trong Konva
   ↓
10. Cập nhật data model
    ↓
11. Emit event 'room-dragged'
    ↓
12. 2D.vue nhận event và cập nhật FloorPlan
    ↓
13. FloorPlan.moveRoom() cập nhật transform
    ↓
14. Watch effect trigger re-render
    ↓
15. Room hiển thị ở vị trí mới
```

---

## 🎯 Chi Tiết Từng Bước

### **1. Drag Start - `handleRoomDragStart()`**

**File**: `src/FloorPlan/renderers/RoomRenderer.ts:402-410`

```typescript
private handleRoomDragStart(e: Konva.KonvaEventObject<DragEvent>, roomData: RoomData): void {
  e.cancelBubble = true
  if (!this.selectedIds.has(roomData.id)) {
    this.clearSelection()                    // Clear selection cũ
    this.selectedIds.add(roomData.id)        // Add room vào selection
    this._applyHighlight(roomData.id)        // Highlight room
    this.eventBus.emit('room-selection-changed', Array.from(this.selectedIds))
  }
}
```

**Chức năng**:
- Ngăn event bubbling
- Select room nếu chưa được select
- Clear selection cũ
- Highlight room được chọn
- Emit event selection changed

### **2. Drag Move - `handleRoomDragMove()`**

**File**: `src/FloorPlan/renderers/RoomRenderer.ts:233-246`

```typescript
private handleRoomDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
  // Move tất cả selected rooms cùng nhau
  this.selectedIds.forEach(roomId => {
    const roomGroup = this.konvaGroup.findOne(`#${roomId}`) as Konva.Group
    if (roomGroup) {
      // Room sẽ di chuyển theo mouse trong real-time
    }
  })
}
```

**Chức năng**:
- Di chuyển tất cả rooms đã select
- Real-time visual feedback
- Không cập nhật data model (chỉ visual)

### **3. Drag End - `handleRoomDragEnd()`**

**File**: `src/FloorPlan/renderers/RoomRenderer.ts:248-284`

```typescript
private handleRoomDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
  const draggedGroup = e.target as Konva.Group;
  const finalPos = draggedGroup.position();           // Vị trí cuối
  const roomId = draggedGroup.id();
  const roomData = this.data.find(r => r.id === roomId);

  if (!roomData) return;

  // Lấy vị trí gốc từ data model
  const originalPos = { x: roomData.transform[12], y: roomData.transform[14] };

  // Tính delta (thay đổi vị trí)
  const delta = {
    x: finalPos.x - originalPos.x,
    y: finalPos.y - originalPos.y
  };

  if (delta.x === 0 && delta.y === 0) return; // Không có thay đổi

  // Reset position trong Konva về vị trí gốc
  draggedGroup.position(originalPos);

  // Cập nhật position cho tất cả selected rooms
  this.selectedIds.forEach(selectedRoomId => {
    this.updateRoomPosition(selectedRoomId, delta);
  });

  this.drawAll(); // Redraw

  // Chuẩn bị payload cho data model
  const deltaForModel: Point = { x: delta.x, y: -delta.y }; // Invert Y
  const roomsDraggedPayload: RoomDraggedPayload[] = Array.from(this.selectedIds).map(id => ({
    roomId: id,
    delta: deltaForModel,
  }));

  // Emit event để cập nhật data model
  this.eventBus.emit('rooms-dragged', roomsDraggedPayload);
}
```

**Chức năng**:
- Lấy vị trí cuối và vị trí gốc
- Tính delta (thay đổi vị trí)
- Reset Konva position về gốc
- Cập nhật position trong renderer
- Emit event với delta

### **4. Event Listener trong 2D.vue**

**File**: `src/views/2D.vue:90-94`

```typescript
viewer.eventBus.on('room-dragged', (roomId, delta) => {
  if (state.floorPlan) {
    state.floorPlan.moveRoom(roomId, delta);  // Cập nhật FloorPlan model
  }
});
```

**Chức năng**:
- Nhận event 'room-dragged'
- Gọi `state.floorPlan.moveRoom()` để cập nhật data model

### **5. FloorPlan.moveRoom()**

**File**: `src/FloorPlan/models/FloorPlan.ts` (method moveRoom)

```typescript
public moveRoom(roomId: string, delta: Point): void {
  const room = this.rooms.find(r => r.id === roomId);
  if (!room) return;

  // Cập nhật tất cả elements trong room
  room.getAllElements().forEach(element => {
    element.move(new THREE.Vector3(delta.x, 0, delta.y));
  });

  // Cập nhật displayPolygon
  room.displayPolygon = room.displayPolygon.map(point => ({
    x: point.x + delta.x,
    y: point.y + delta.y
  }));

  // Cập nhật floors
  room.floors.forEach(floor => {
    floor.move(new THREE.Vector3(delta.x, 0, delta.y));
  });
}
```

**Chức năng**:
- Tìm room theo ID
- Cập nhật transform của tất cả elements
- Cập nhật displayPolygon
- Cập nhật floors

### **6. Watch Effect Re-render**

**File**: `src/views/2D.vue:64-69`

```typescript
watch(() => state.floorPlan, (newPlan) => {
  if (viewer && newPlan) {
    const flattenedData = newPlan.getFlattenedActiveElementsForViewer();
    viewer.updateData(flattenedData);  // Re-render với data mới
  }
}, { deep: true });
```

**Chức năng**:
- Watch FloorPlan model changes
- Convert OOP model thành flattened data
- Update viewer với data mới
- Trigger re-render

---

## 🎨 Visual Flow

### **Phase 1: Drag Start**
```
User click + drag room
    ↓
Room được highlight (màu vàng)
    ↓
Room được select
```

### **Phase 2: Drag Move**
```
User kéo mouse
    ↓
Room di chuyển theo mouse (real-time)
    ↓
Visual feedback ngay lập tức
```

### **Phase 3: Drag End**
```
User thả chuột
    ↓
Room "nhảy" về vị trí gốc (tạm thời)
    ↓
Data model được cập nhật
    ↓
Room được redraw ở vị trí mới
```

---

## 🔧 Event Flow

### **Events Emitted:**

1. **`room-selection-changed`** (từ RoomRenderer)
   - Khi room được select
   - Payload: Array of selected room IDs

2. **`rooms-dragged`** (từ RoomRenderer)
   - Khi drag hoàn thành
   - Payload: Array of {roomId, delta}

### **Event Listeners:**

1. **2D.vue** listens for:
   - `room-selected` → Update selectedRoomId
   - `room-deselected` → Clear selectedRoomId
   - `room-dragged` → Call floorPlan.moveRoom()
   - `room-context-menu` → Show context menu

---

## 📊 Data Flow

### **Konva Layer (Visual)**
```
Konva.Group (roomContainerGroup)
    ↓ draggable: true
    ↓ on('dragstart', handleRoomDragStart)
    ↓ on('dragmove', handleRoomDragMove)
    ↓ on('dragend', handleRoomDragEnd)
```

### **Data Model Layer (OOP)**
```
FloorPlan.rooms[]
    ↓ Room instance
    ↓ Room.getAllElements() (walls, doors, etc.)
    ↓ Each element has transform matrix
```

### **Flattened Data Layer (Renderer)**
```
FlattenedData.rooms[]
    ↓ RoomData interface
    ↓ transform: number[16]
    ↓ polygon: Point[]
```

---

## ⚠️ Lưu Ý Quan Trọng

### **1. Position Reset**
- Sau khi drag, Konva position được reset về gốc
- Vị trí mới được tính từ data model
- Tránh conflict giữa Konva position và data model

### **2. Y-axis Inversion**
```typescript
const deltaForModel: Point = { x: delta.x, y: -delta.y };
```
- Y-axis bị invert khi emit event
- Do sự khác biệt giữa Konva (Y down) và BIM (Y up)

### **3. Multiple Selection**
- Có thể drag nhiều rooms cùng lúc
- Tất cả selected rooms di chuyển cùng delta
- Chỉ room được drag trực tiếp trigger event

### **4. Transform Matrix**
- Vị trí gốc lấy từ `transform[12]` (X) và `transform[14]` (Z)
- Transform matrix là 4x4, column-major order
- Index 12, 13, 14 là translation X, Y, Z

---

## 🚀 Performance Considerations

### **Optimizations:**
1. **Batch Updates**: `this.drawAll()` sau khi cập nhật tất cả
2. **Event Batching**: Chỉ emit event khi drag hoàn thành
3. **Deep Watch**: Watch FloorPlan với `{ deep: true }`
4. **Single Source of Truth**: Data model là source of truth

### **Potential Issues:**
1. **Double Update**: Có thể xảy ra conflict giữa renderer và model
2. **Memory Leaks**: Event listeners cần được cleanup
3. **Performance**: Deep watch có thể chậm với data lớn

---

**Flow drag room đã được mô tả chi tiết với các bước, code examples, và lưu ý quan trọng!** 🎯
