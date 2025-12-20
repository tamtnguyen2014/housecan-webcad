# Phân tích: Tại sao không xóa được ArchitecturalElement và RoomElements

## Tổng quan

`ArchitecturalElement` và `RoomElements` vẫn đang được sử dụng rộng rãi trong codebase, đặc biệt là trong `FloorPlan.ts` và các file liên quan. Đây là **legacy code** chưa được migrate sang Entity system mới.

---

## 1. Arrays trong FloorPlan.ts

```typescript
// src/FloorPlan/domain/models/FloorPlan.ts
openings: ArchitecturalElement[];  // Standalone openings (doors, windows)
stairs: StairElement[];              // Stairs
bims: any[];                         // BIM (dầm)
pillars: any[];                       // Pillars (cột)
walls: any[];                         // Standalone walls
```

**Số lượng sử dụng:**
- `openings`: 5 chỗ (addOpening, deleteOpening, updateOpeningRotation, FloorPlanViewer, ...)
- `stairs`: 3 chỗ (addStair, deleteStair, ...)
- `bims`: 2 chỗ (addBim, page.tsx drag handler)
- `pillars`: 2 chỗ (addPillar, page.tsx drag handler)
- `walls`: 2 chỗ (addStandaloneWall, page.tsx drag handler)

---

## 2. Methods tạo ArchitecturalElement (5 chỗ)

### 2.1. `addOpening()` (line 688-760)
```typescript
addOpening(opening: ArchitecturalElement | any): void {
  if (opening instanceof ArchitecturalElement) {
    this.openings.push(opening);
  } else {
    // Convert raw data to ArchitecturalElement
    const elementData = { /* ... */ };
    const architecturalElement = new ArchitecturalElement(elementData); // ❌
    this.openings.push(architecturalElement);
  }
}
```

### 2.2. `addStair()` (line 765-813)
```typescript
addStair(stair: any): void {
  if (stair instanceof StairElement) {
    this.stairs.push(stair);
  } else {
    const elementData: ElementData = { /* ... */ };
    const stairElement = new StairElement(elementData); // ❌
    this.stairs.push(stairElement);
  }
}
```

### 2.3. `addPillar()` (line 854-898)
```typescript
addPillar(pillar: any): void {
  if (pillar instanceof ArchitecturalElement) {
    this.pillars.push(pillar);
  } else {
    const elementData: ElementData = { /* ... */ };
    const pillarElement = new ArchitecturalElement(elementData); // ❌
    this.pillars.push(pillarElement);
  }
}
```

### 2.4. `addStandaloneWall()` (line 903-947)
```typescript
addStandaloneWall(wall: any): void {
  if (wall instanceof ArchitecturalElement) {
    this.walls.push(wall);
  } else {
    const elementData: ElementData = { /* ... */ };
    const wallElement = new ArchitecturalElement(elementData); // ❌
    this.walls.push(wallElement);
  }
}
```

### 2.5. `addEntityFromPayload()` (line 1681-1698)
```typescript
addEntityFromPayload(entity?: BaseEntity, rawFacilityData?: any): { entity?: BaseEntity } {
  if (entity) {
    this.entities.add(entity); // ✅ Flow mới
  } else if (rawFacilityData) {
    // ⚠️ FALLBACK: Flow cũ
    const newOpening = new ArchitecturalElement( // ❌
      FloorPlan.convertToElementData(rawFacilityData as any)
    );
    this.openings.push(newOpening);
  }
}
```

---

## 3. Methods sử dụng ArchitecturalElement

### 3.1. `updateOpeningRotation()` (line 1215-1224)
```typescript
const standaloneOpening = this.openings.find((o) => o.id === openingId);
if (standaloneOpening) {
  standaloneOpening.rotate(rotation); // ❌ Gọi method của ArchitecturalElement
  return true;
}
```

### 3.2. `rotateArchitecturalElement()` (line 1234-1251)
```typescript
private rotateArchitecturalElement(
  element: ArchitecturalElement, // ❌
  furnitureId: string,
  furnitureType: string,
  rotation: number
): boolean {
  if (element instanceof ArchitecturalElement) {
    ArchitecturalElement.prototype.rotate.call(element, rotation); // ❌
  }
}
```

### 3.3. `convertToElementData()` (line 576-593)
```typescript
private static convertToElementData(item: NewFormatItem): ElementData { // ❌
  // Returns ElementData interface (from ArchitecturalElement.ts)
}
```

---

## 4. Sử dụng trong code khác

### 4.1. `FloorPlanViewer.ts` (line 1894-1902)
```typescript
const opening = this.floorPlan.openings.find( // ❌
  (o) => o.id === payload.doorId || (o as any).identifier === payload.doorId
);
if (opening) {
  (opening as any).x = payload.x; // Update position
  (opening as any).y = payload.y;
}
```

### 4.2. `page.tsx` (lines 658-684)
```typescript
// Handle furniture drag - update position in FloorPlan model
if (furnitureType === 'bim') {
  const bim = currentFloorPlan.bims.find( // ❌
    (b: any) => b.identifier === payload.id || b.id === payload.id
  );
  if (bim) {
    bim.x = payload.x;
    bim.y = payload.y;
  }
} else if (furnitureType === 'pillar') {
  const pillar = currentFloorPlan.pillars.find( // ❌
    (p: any) => p.identifier === payload.id || p.id === payload.id
  );
  if (pillar) {
    pillar.x = payload.x;
    pillar.y = payload.y;
  }
} else if (furnitureType === 'wall') {
  const wall = currentFloorPlan.walls.find( // ❌
    (w: any) => w.identifier === payload.id || w.id === payload.id
  );
  if (wall) {
    wall.x = payload.x;
    wall.y = payload.y;
  }
}
```

---

## 5. Vấn đề chính

### 5.1. **Legacy Code**
- Các arrays (`openings`, `stairs`, `bims`, `pillars`, `walls`) là phần của **flow cũ**
- Chưa được migrate sang Entity system mới (`entities: EntityCollection<IEntity>`)

### 5.2. **Dual System**
Hiện tại đang có **2 hệ thống song song**:

**Flow mới (Entity System):**
```typescript
entities: EntityCollection<IEntity>
  ├─ RoomEntity
  ├─ WallEntity
  ├─ FittingEntity
  ├─ StairEntity
  ├─ StructureEntity
  └─ ...
```

**Flow cũ (ArchitecturalElement):**
```typescript
openings: ArchitecturalElement[]
stairs: StairElement[]
bims: any[]
pillars: any[]
walls: any[]
```

### 5.3. **getFlattenedActiveElementsForViewer()**
Hiện tại method này trả về **empty arrays**, nhưng theo documentation (`docs/FURNITURE_DRAW_FLOW.md`), nó phải:
- Iterate qua `stairs` → push to `flattenedData.furniture`
- Iterate qua `bims` → push to `flattenedData.furniture`
- Iterate qua `pillars` → push to `flattenedData.furniture`
- Iterate qua `walls` → push to `flattenedData.furniture`
- Iterate qua `openings` → push to `flattenedData.furniture`

---

## 6. Kết luận

### ❌ **Không thể xóa** vì:

1. **Arrays vẫn đang được sử dụng** trong code cũ (legacy)
2. **Methods vẫn tạo `ArchitecturalElement`** thay vì Entity classes
3. **Code khác** (FloorPlanViewer, page.tsx) vẫn truy cập các arrays này
4. **Chưa có migration path** từ ArchitecturalElement sang Entity classes

### ✅ **Giải pháp:**

**Option 1: Giữ lại (Khuyến nghị)**
- Vì vẫn cần thiết cho legacy code
- Không phá vỡ code hiện tại
- Có thể migrate dần dần sau

**Option 2: Refactor toàn bộ**
- Migrate tất cả sang Entity system
- Thay thế `ArchitecturalElement` bằng Entity classes tương ứng:
  - `openings` → `FittingEntity[]` hoặc `WindowEntity[]`
  - `stairs` → `StairEntity[]`
  - `bims` → `StructureEntity[]`
  - `pillars` → `StructureEntity[]`
  - `walls` → `WallEntity[]` hoặc `StructureEntity[]`
- Công việc lớn, có thể phá vỡ code

---

## 7. Thống kê sử dụng

| Component | Số lượng sử dụng |
|-----------|------------------|
| `openings` | 5 chỗ |
| `stairs` | 3 chỗ |
| `bims` | 2 chỗ |
| `pillars` | 2 chỗ |
| `walls` | 2 chỗ |
| `new ArchitecturalElement()` | 4 chỗ |
| `new StairElement()` | 1 chỗ |
| `ArchitecturalElement` type | 3 chỗ |
| `ElementData` interface | 5 chỗ |

**Tổng cộng: ~27 chỗ sử dụng**


