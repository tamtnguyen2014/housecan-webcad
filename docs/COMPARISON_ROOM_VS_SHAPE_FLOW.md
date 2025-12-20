# So Sánh Flow Event Handler: Vẽ Room vs Vẽ Shape

## Tổng Quan

Tài liệu này so sánh flow xử lý event handler khi vẽ **Room** và **Shape** để đánh giá cái nào ngắn gọn và chuẩn hơn.

---

## 1. Flow Vẽ Room

### 1.1. FloorPlanViewer.handleRoomDrawn()

**File**: `src/FloorPlan/presentation/FloorPlanViewer.ts:1393-1411`

```typescript
private handleRoomDrawn(payload: CreatedRoomPayload): void {
  // Validate payload
  if (!payload.roomEntity && !payload.rawRoomData) {
    console.error('[FLOORPLANVIEWER] ERROR: Payload missing both roomEntity and rawRoomData!');
    return;
  }

  // Chỉ emit event, không xử lý logic
  this.eventBus.emit('room-created', payload);
}
```

**Đặc điểm:**
- ✅ Rất ngắn gọn (18 dòng)
- ✅ Chỉ validate và emit event
- ✅ Không xử lý logic business
- ❌ Logic được đẩy xuống Page2D (tách biệt)

### 1.2. Page2D.handleRoomCreated()

**File**: `demo-webcad/app/2d/page.tsx:487-569`

```typescript
const handleRoomCreated = (payload: CreatedRoomPayload) => {
  const currentFloorPlan = floorPlanRef.current;
  if (!currentFloorPlan || !viewerRef.current) return;
  
  // 1. Thêm room vào FloorPlan model
  const result = currentFloorPlan.addRoomFromPayload(
    payload.roomEntity,
    payload.rawRoomData
  );
  
  // 2. Setup RoomHandler context (nếu chưa có)
  if (result.roomEntity) {
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler.isContextReady()) {
      const roomsGroup = viewerRef.current.getRoomsGroup();
      const mainLayer = viewerRef.current.getMainLayer();
      const eventBus = EventBus.getInstance();
      const scale = viewerRef.current.getScale();
      
      roomHandler.setRenderingContext(
        eventBus,
        scale,
        roomsGroup,
        mainLayer
      );
    }
    
    // 3. Sync TẤT CẢ entities từ FloorPlan vào RoomHandler
    const roomEntities = currentFloorPlan.getRoomEntities();
    const handlerEntities = (roomHandler as any).entities;
    if (handlerEntities) {
      roomEntities.forEach((roomEntity) => {
        const existingRoom = handlerEntities.items?.find(
          (r: any) => r.identifier === roomEntity.identifier
        );
        if (!existingRoom) {
          roomHandler.addEntity(roomEntity);
        }
      });
    }
    
    // 4. Render tất cả rooms
    roomHandler.renderAll();
    
    // 5. Select room
    setSelectedRoomId(result.roomEntity.identifier);
  } 
  // FALLBACK: Flow cũ với rawRoomData
  else if (result.room) {
    const flattenedData = currentFloorPlan.getFlattenedActiveElementsForViewer();
    viewerRef.current.loadData(flattenedData);
    viewerRef.current.render(true);
    setSelectedRoomId(result.room.id);
  }
};
```

**Đặc điểm:**
- ❌ Rất dài (82 dòng)
- ❌ Xử lý nhiều logic business trong React component
- ❌ Phải setup context, sync entities, render
- ❌ Có fallback cho flow cũ (phức tạp)
- ❌ Phụ thuộc vào viewerRef, floorPlanRef

---

## 2. Flow Vẽ Shape

### 2.1. FloorPlanViewer.handleShapeDrawn()

**File**: `src/FloorPlan/presentation/FloorPlanViewer.ts:1609-1635`

```typescript
private handleShapeDrawn(shapeData: ShapeData): void {
  if (!this.floorPlan) {
    console.warn('FloorPlan not initialized');
    return;
  }

  // 1. Thêm shape vào floor plan data
  if (!this.floorPlan.shapes) {
    this.floorPlan.shapes = [];
  }
  this.floorPlan.shapes.push(shapeData);

  // 2. Tạo entity trực tiếp (không cần conversion)
  ShapeHandler.getInstance().createEntity(shapeData);
 
  // 3. Emit event for React component
  this.eventBus.emit('shape-created', {
    shapeData: convertShapeDataToJson(shapeData),
    floorPlan: this.floorPlan,
  });

  // 4. Re-render với isUpdate=true để không gọi fitToScreen
  this.render(true);
}
```

**Đặc điểm:**
- ✅ Ngắn gọn (26 dòng)
- ✅ Xử lý logic business trong FloorPlanViewer (đúng chỗ)
- ✅ Tự quản lý floorPlan, không cần ref
- ✅ Tạo entity trực tiếp, không cần sync
- ✅ Render ngay sau khi tạo

### 2.2. Page2D.handleShapeCreated()

**File**: `demo-webcad/app/2d/page.tsx:344-347`

```typescript
const handleShapeCreated = (payload: any) => {
  console.log('Shape created:', payload);
  // Update floor plan state if needed
};
```

**Đặc điểm:**
- ✅ Rất ngắn (3 dòng)
- ✅ Chỉ log, không xử lý logic
- ✅ Logic đã được xử lý trong FloorPlanViewer

---

## 3. So Sánh Chi Tiết

| Tiêu chí | Room Flow | Shape Flow | Winner |
|----------|-----------|------------|--------|
| **Độ dài FloorPlanViewer handler** | 18 dòng | 26 dòng | Room (ngắn hơn) |
| **Độ dài Page2D handler** | 82 dòng | 3 dòng | **Shape** (ngắn hơn nhiều) |
| **Tổng độ dài** | 100 dòng | 29 dòng | **Shape** (ngắn hơn 71%) |
| **Logic trong FloorPlanViewer** | Chỉ emit | Xử lý đầy đủ | **Shape** (tập trung) |
| **Logic trong Page2D** | Nhiều logic | Chỉ log | **Shape** (tách biệt) |
| **Setup context** | Trong Page2D | Trong FloorPlanViewer | **Shape** (tự quản lý) |
| **Sync entities** | Phải sync thủ công | Tự động | **Shape** (tự động) |
| **Render** | Phải gọi renderAll() | Tự động render() | **Shape** (tự động) |
| **Phụ thuộc refs** | Cần viewerRef, floorPlanRef | Không cần | **Shape** (độc lập) |
| **Fallback flow cũ** | Có (phức tạp) | Không có | **Shape** (đơn giản) |

---

## 4. Đánh Giá

### 4.1. Room Flow

**Ưu điểm:**
- FloorPlanViewer handler rất ngắn gọn
- Tách biệt logic (nhưng không đúng chỗ)

**Nhược điểm:**
- ❌ Logic business nằm trong React component (Page2D)
- ❌ Phải setup context, sync entities thủ công
- ❌ Phụ thuộc vào refs (viewerRef, floorPlanRef)
- ❌ Có fallback cho flow cũ (phức tạp)
- ❌ Handler trong Page2D quá dài (82 dòng)

### 4.2. Shape Flow

**Ưu điểm:**
- ✅ Logic business nằm trong FloorPlanViewer (đúng chỗ)
- ✅ Tự quản lý floorPlan, không cần refs
- ✅ Tạo entity trực tiếp, không cần sync
- ✅ Render tự động
- ✅ Handler trong Page2D rất ngắn (3 dòng)
- ✅ Không có fallback (đơn giản)

**Nhược điểm:**
- FloorPlanViewer handler hơi dài hơn Room (26 vs 18 dòng)

---

## 5. Kết Luận

### **Shape Flow là chuẩn hơn và ngắn gọn hơn**

**Lý do:**

1. **Tổng độ dài:** Shape flow ngắn hơn 71% (29 dòng vs 100 dòng)

2. **Separation of Concerns:**
   - ✅ Shape: Logic business trong FloorPlanViewer, Page2D chỉ log
   - ❌ Room: Logic business trong Page2D (React component)

3. **Tự quản lý:**
   - ✅ Shape: FloorPlanViewer tự quản lý floorPlan, không cần refs
   - ❌ Room: Phải dùng refs và setup context thủ công

4. **Đơn giản:**
   - ✅ Shape: Không có fallback, flow đơn giản
   - ❌ Room: Có fallback cho flow cũ, phức tạp

5. **Tự động:**
   - ✅ Shape: Tự động render, không cần sync
   - ❌ Room: Phải gọi renderAll(), sync entities thủ công

### Khuyến Nghị

**Nên áp dụng pattern của Shape Flow cho Room Flow:**

1. Di chuyển logic từ `Page2D.handleRoomCreated()` vào `FloorPlanViewer.handleRoomDrawn()`
2. Setup RoomHandler context trong FloorPlanViewer (lazy init)
3. Tự động sync entities trong FloorPlanViewer
4. Tự động render trong FloorPlanViewer
5. Page2D chỉ cần log hoặc update state nếu cần

**Kết quả mong đợi:**
- Giảm độ dài code từ 100 dòng xuống ~30 dòng
- Tách biệt logic đúng chỗ (business logic trong FloorPlanViewer)
- Đơn giản hóa Page2D component
- Dễ maintain và test hơn

