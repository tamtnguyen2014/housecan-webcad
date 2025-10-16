# Tài Liệu Tính Năng Grid và Zoom

## 📋 Tổng Quan

Tài liệu này mô tả chi tiết về hai tính năng chính trong ứng dụng WebCAD 2D:
- **Grid System**: Hệ thống lưới với đơn vị đo có thể cấu hình
- **Zoom System**: Hệ thống phóng to/thu nhỏ với điều khiển UI

---

## 🔲 Tính Năng Grid System

### **Khái Niệm**

Grid System cho phép người dùng điều chỉnh đơn vị đo của lưới mà không thay đổi kích thước visual của các ô lưới trên màn hình.

### **Cấu Hình**

```typescript
// src/FloorPlan/constants/ViewerConfig.ts
export interface GridConfig {
  readonly SIZE: number;              // Kích thước visual cố định (pixels)
  readonly AVAILABLE_UNITS: readonly number[]; // Các đơn vị đo khả dụng
  readonly DEFAULT_UNIT: number;      // Đơn vị mặc định
}

public static get GRID(): GridConfig {
  return {
    SIZE: 50,                    // 50 pixels per cell (cố định)
    AVAILABLE_UNITS: [900, 910, 1000], // 900mm, 910mm, 1000mm per cell
    DEFAULT_UNIT: 910,           // Mặc định 910mm per cell
  };
}
```

### **Đặc Điểm**

- **Kích thước visual**: Cố định 50 pixels mỗi ô lưới
- **Đơn vị đo**: Có thể chọn 900mm, 910mm, hoặc 1000mm mỗi ô
- **Mặc định**: 910mm mỗi ô lưới
- **Hiển thị**: Chỉ ảnh hưởng đến giá trị đo lường, không ảnh hưởng kích thước hiển thị

### **Ví Dụ Tính Toán**

```
Với đơn vị 910mm/cell:
- 5 ô lưới = 5 × 910mm = 4,550mm = 4.55m

Với đơn vị 1000mm/cell:
- 5 ô lưới = 5 × 1000mm = 5,000mm = 5m
```

---

## 🔍 Tính Năng Zoom System

### **Khái Niệm**

Zoom System cung cấp nhiều cách để phóng to/thu nhỏ canvas với các điều khiển UI trực quan.

### **Cấu Hình**

```typescript
// src/FloorPlan/constants/ViewerConfig.ts
export interface ZoomConfig {
  readonly MIN_SCALE: number;    // Tỷ lệ zoom tối thiểu
  readonly MAX_SCALE: number;    // Tỷ lệ zoom tối đa
  readonly FACTOR: number;       // Hệ số zoom mỗi lần cuộn chuột
  readonly SPEED: number;        // Tốc độ zoom
}

public static get ZOOM(): ZoomConfig {
  return {
    MIN_SCALE: 0.3,              // 30% (zoom out tối đa)
    MAX_SCALE: 3,                // 300% (zoom in tối đa)
    FACTOR: 1.05,                // 5% mỗi lần cuộn chuột
    SPEED: 0.1,                  // Tốc độ zoom
  };
}
```

### **Các Chế Độ Zoom**

1. **Mouse Wheel Zoom**: Cuộn chuột để zoom (đã có sẵn)
2. **UI Buttons**: Các nút điều khiển zoom
3. **Zoom Reset**: Về tỷ lệ 1:1 (100%)
4. **Fit to Screen**: Tự động điều chỉnh để vừa màn hình

---

## 🏗️ Cách Tích Hợp

### **1. Grid System Integration**

#### **A. Cấu Hình Constants**

```typescript
// src/FloorPlan/constants/ViewerConfig.ts
export class ViewerConfig {
  public static get GRID(): GridConfig {
    return {
      SIZE: 50,                    // Kích thước visual cố định
      AVAILABLE_UNITS: [900, 910, 1000], // Đơn vị đo
      DEFAULT_UNIT: 910,           // Mặc định
    };
  }
}
```

#### **B. GridHelper Class**

```typescript
// src/FloorPlan/helpers/GridHelper.ts
export class GridHelper {
  private gridVisualSize: number;  // Kích thước visual cố định
  private gridUnit: number;        // Đơn vị đo có thể thay đổi

  constructor(stage: Konva.Stage, gridUnit?: number) {
    this.gridVisualSize = ViewerConfig.GRID.SIZE;     // 50px cố định
    this.gridUnit = gridUnit || ViewerConfig.GRID.DEFAULT_UNIT; // 910mm mặc định
  }

  public setGridUnit(unit: number): void {
    this.gridUnit = unit;
    // Không cần redraw vì visual size không đổi
  }

  public drawGrid(): void {
    // Vẽ lưới với kích thước visual cố định (50px)
    const gridSize = this.gridVisualSize; // Không đổi
    // ... logic vẽ lưới
  }
}
```

#### **C. FloorPlanViewer Integration**

```typescript
// src/FloorPlan/FloorPlanViewer.ts
export class FloorPlanViewer {
  private gridHelper: GridHelper | null = null;

  public setGridUnit(unit: number): void {
    this.gridHelper?.setGridUnit(unit);
  }

  public getGridUnit(): number {
    return this.gridHelper?.getGridUnit() || ViewerConfig.GRID.DEFAULT_UNIT;
  }
}
```

#### **D. UI Integration trong 2D.vue**

```vue
<!-- src/views/2D.vue -->
<template>
  <!-- Grid Unit Control trong header -->
  <el-dropdown trigger="click">
    <el-button size="small" type="info">
      Đơn Vị Lưới: {{ state.availableGridUnits.find(u => u.value === state.gridUnit)?.label }}
      <el-icon class="el-icon--right"><ArrowDown /></el-icon>
    </el-button>
    <template #dropdown>
      <el-dropdown-menu>
        <el-dropdown-item
          v-for="unit in state.availableGridUnits"
          :key="unit.value"
          @click="handleGridUnitChange(unit.value)"
        >
          {{ unit.label }}
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
const state = reactive({
  gridUnit: 910, // Mặc định 910mm per cell
  availableGridUnits: [
    { value: 900, label: '900mm' },
    { value: 910, label: '910mm' },
    { value: 1000, label: '1000mm' }
  ],
});

const handleGridUnitChange = (unit) => {
  state.gridUnit = unit;
  if (viewer) {
    viewer.setGridUnit(unit);
  }
};
</script>
```

### **2. Zoom System Integration**

#### **A. Zoom Methods trong FloorPlanViewer**

```typescript
// src/FloorPlan/FloorPlanViewer.ts
export class FloorPlanViewer {
  private stage: Konva.Stage | null = null;

  public zoomIn(): void {
    if (!this.stage) return;
    const newScale = Math.min(this.stage.scaleX() * ViewerConfig.ZOOM.FACTOR, ViewerConfig.ZOOM.MAX_SCALE);
    this.setZoom(newScale);
  }

  public zoomOut(): void {
    if (!this.stage) return;
    const newScale = Math.max(this.stage.scaleX() / ViewerConfig.ZOOM.FACTOR, ViewerConfig.ZOOM.MIN_SCALE);
    this.setZoom(newScale);
  }

  public zoomReset(): void {
    this.setZoom(1.0); // Reset về 100%
  }

  public setZoom(scale: number): void {
    if (!this.stage) return;
    const clampedScale = Math.max(ViewerConfig.ZOOM.MIN_SCALE, Math.min(scale, ViewerConfig.ZOOM.MAX_SCALE));
    this.stage.scaleX(clampedScale);
    this.stage.scaleY(clampedScale);
    this.gridHelper?.drawGrid(); // Redraw grid với scale mới
    this.stage.batchDraw();
  }

  public getZoom(): number {
    return this.stage?.scaleX() || 1.0;
  }
}
```

#### **B. UI Controls trong 2D.vue**

```vue
<!-- src/views/2D.vue -->
<template>
  <!-- Zoom Controls Panel -->
  <div class="absolute bottom-4 right-4 flex flex-col space-y-2 bg-white p-3 rounded-lg shadow-lg pointer-events-auto" style="z-index: 1000;">
    <!-- Zoom In Button -->
    <el-button size="large" circle @click="handleZoomIn" title="Zoom In (Phóng To)">
      <span class="text-lg font-bold">+</span>
    </el-button>
    
    <!-- Zoom Level Indicator -->
    <div class="text-center py-1 px-2 bg-gray-100 rounded text-xs font-semibold">
      {{ Math.round(state.currentZoom * 100) }}%
    </div>
    
    <!-- Zoom Out Button -->
    <el-button size="large" circle @click="handleZoomOut" title="Zoom Out (Thu Nhỏ)">
      <span class="text-lg font-bold">−</span>
    </el-button>
    
    <div class="border-t border-gray-300 my-1"></div>
    
    <!-- Zoom Reset Button -->
    <el-button size="small" @click="handleZoomReset" title="Reset Zoom (100%)">
      1:1
    </el-button>
    
    <!-- Fit to Screen Button -->
    <el-button size="small" @click="handleZoomToFit" title="Fit to Screen">
      <span>⤢</span>
    </el-button>
  </div>
</template>

<script setup>
const state = reactive({
  currentZoom: 1.0,
});

// Zoom handlers
const handleZoomIn = () => {
  if (viewer) {
    viewer.zoomIn();
    state.currentZoom = viewer.getZoom();
  }
};

const handleZoomOut = () => {
  if (viewer) {
    viewer.zoomOut();
    state.currentZoom = viewer.getZoom();
  }
};

const handleZoomReset = () => {
  if (viewer) {
    viewer.zoomReset();
    state.currentZoom = viewer.getZoom();
  }
};

const handleZoomToFit = () => {
  if (viewer) {
    viewer.fitToScreen();
    state.currentZoom = viewer.getZoom();
  }
};
</script>
```

---

## 🎯 Luồng Hoạt Động

### **Grid Unit Flow**

```
1. User chọn đơn vị từ dropdown
   ↓
2. handleGridUnitChange() được gọi
   ↓
3. viewer.setGridUnit(unit) cập nhật GridHelper
   ↓
4. GridHelper.setGridUnit() lưu đơn vị mới
   ↓
5. Grid vẫn hiển thị với kích thước 50px nhưng đơn vị đo thay đổi
```

### **Zoom Flow**

```
1. User click nút zoom hoặc cuộn chuột
   ↓
2. Handler function được gọi (handleZoomIn/Out/Reset)
   ↓
3. FloorPlanViewer zoom method được thực thi
   ↓
4. Stage scale được cập nhật với giới hạn MIN/MAX
   ↓
5. Grid được redraw với scale mới
   ↓
6. UI zoom indicator được cập nhật
```

---

## 📁 File Structure

```
src/
├── FloorPlan/
│   ├── constants/
│   │   └── ViewerConfig.ts          # Cấu hình grid và zoom
│   ├── helpers/
│   │   └── GridHelper.ts            # Logic vẽ và quản lý grid
│   └── FloorPlanViewer.ts           # Main viewer với zoom/grid methods
├── views/
│   └── 2D.vue                       # UI components cho grid và zoom
└── docs/
    └── GRID_AND_ZOOM_FEATURES.md    # Tài liệu này
```

---

## 🔧 Cách Sử Dụng

### **Grid Unit Selection**

1. Click dropdown "Đơn Vị Lưới" trong header
2. Chọn đơn vị mong muốn: 900mm, 910mm, hoặc 1000mm
3. Đơn vị đo sẽ thay đổi ngay lập tức
4. Kích thước visual của grid không đổi (vẫn 50px per cell)

### **Zoom Controls**

1. **Zoom In**: Click nút "+" hoặc cuộn chuột lên
2. **Zoom Out**: Click nút "−" hoặc cuộn chuột xuống
3. **Reset**: Click "1:1" để về 100%
4. **Fit to Screen**: Click "⤢" để tự động điều chỉnh vừa màn hình
5. **Zoom Level**: Xem tỷ lệ hiện tại ở giữa panel zoom

---

## 🎨 UI Design

### **Grid Unit Control**
- **Location**: Header bar, bên phải
- **Style**: Dropdown button với icon mũi tên
- **Color**: Info (xanh nhạt)
- **Behavior**: Click để mở dropdown, chọn đơn vị

### **Zoom Control Panel**
- **Location**: Bottom-right corner
- **Style**: Floating panel với shadow
- **Components**: 
  - Zoom In button (circle, +)
  - Zoom level indicator (percentage)
  - Zoom Out button (circle, −)
  - Reset button (1:1)
  - Fit button (⤢)
- **Color**: White background với gray accents

---

## 🚀 Lợi Ích

### **Grid System**
- **Linh hoạt**: Có thể thay đổi đơn vị đo theo nhu cầu
- **Nhất quán**: Kích thước visual không đổi, tránh nhầm lẫn
- **Chính xác**: Phù hợp với các tiêu chuẩn xây dựng khác nhau

### **Zoom System**
- **Đa dạng**: Nhiều cách zoom (mouse wheel, UI buttons)
- **Trực quan**: Hiển thị mức zoom hiện tại
- **Giới hạn**: Tránh zoom quá mức gây lag
- **Tiện lợi**: Reset và fit-to-screen nhanh chóng

---

## 🔮 Tương Lai

### **Potential Enhancements**

1. **Grid Customization**:
   - Cho phép nhập đơn vị tùy chỉnh
   - Lưu đơn vị ưa thích
   - Grid color customization

2. **Zoom Enhancements**:
   - Zoom to specific area
   - Zoom history (undo/redo)
   - Zoom presets (25%, 50%, 100%, 200%)

3. **Integration**:
   - Sync grid unit với dimension display
   - Export settings
   - Keyboard shortcuts

---

**Tài liệu này cung cấp hướng dẫn đầy đủ về cách tích hợp và sử dụng tính năng Grid và Zoom trong ứng dụng WebCAD 2D.**
