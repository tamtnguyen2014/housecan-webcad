# InspectionIconLayer

Layer để hiển thị các icon inspection từ dữ liệu `data-inspection.json` lên Konva Stage.

## Tính năng

- Load icon từ dữ liệu inspection (định dạng JSON)
- Chỉ render các item có `annotation.type === 'icon'`
- Sử dụng cách tiếp cận tương tự FacilityHandler để đảm bảo tính nhất quán
- Display only (chưa có chức năng tương tác)
- Không ảnh hưởng source code hiện tại
- Dễ dàng tích hợp vào Konva Stage hiện tại

## Cấu trúc dữ liệu

### Input (data-inspection.json)

```json
{
  "success": true,
  "data": {
    "result_checklist": [
      {
        "id": 25,
        "name": "120 mm",
        "result": "120 mm",
        "annotation": "{\"type\": \"icon\", \"id\": \"10022-1767859999625\", \"x\": -0.074, \"y\": 2.094, \"iconPath\": \"https://...\", \"width\": 0.5, \"height\": 0.5, \"iconId\": 10022, \"valueAnswer\": \"120 mm\"}"
      }
    ]
  }
}
```

### Annotation type === "icon"

Cấu trúc annotation khi type là "icon":

| Field         | Type     | Mô tả                                           |
| ------------- | -------- | ----------------------------------------------- |
| `type`        | `"icon"` | Loại annotation                                 |
| `id`          | `string` | Unique identifier (e.g., "10022-1767859999625") |
| `x`           | `number` | Tọa độ X (đơn vị mét)                           |
| `y`           | `number` | Tọa độ Y (đơn vị mét)                           |
| `iconPath`    | `string` | URL tới icon SVG                                |
| `width`       | `number` | Chiều rộng (mét)                                |
| `height`      | `number` | Chiều cao (mét)                                 |
| `iconId`      | `number` | ID của icon master                              |
| `valueAnswer` | `string` | Giá trị kết quả                                 |

## Cách sử dụng

### 1. Import

```typescript
// Từ NPM package
import { FloorPlanViewer, InspectionIconLayer } from '@ota-vn/housecan-webcad';

// Hoặc từ project
import { InspectionIconLayer } from './src/FloorPlan/presentation/layers';
```

### 2. Khởi tạo và load data

```typescript
// Tạo FloorPlanViewer như bình thường
const container = document.getElementById('floor-plan-container')!;
const viewer = new FloorPlanViewer(container);

// Lấy floorPlanGroup từ viewer
const floorPlanGroup = viewer.getFloorPlanGroup();

// Tạo InspectionIconLayer
const inspectionLayer = new InspectionIconLayer({
  parentGroup: floorPlanGroup,
  scale: 100, // 1 mét = 100 pixels
  visible: true,
});

// Load dữ liệu từ URL
await inspectionLayer.loadDataFromUrl(
  '/assets/data-inspection/data-inspection.json'
);

// Render icons
inspectionLayer.render();
```

### 3. Toggle hiển thị

```typescript
// Toggle visibility
inspectionLayer.toggle();

// Hoặc show/hide riêng biệt
inspectionLayer.show();
inspectionLayer.hide();

// Kiểm tra trạng thái
const isVisible = inspectionLayer.getVisibility();
```

### 4. Truy cập dữ liệu icons

```typescript
// Lấy tất cả icons đã load
const icons = inspectionLayer.getIcons();

// Lấy số lượng icons
const count = inspectionLayer.getIconCount();

// Duyệt qua từng icon
for (const icon of icons) {
  console.log(`Icon: ${icon.id}`);
  console.log(`  Position: (${icon.x}, ${icon.y})`);
  console.log(`  Value: ${icon.valueAnswer}`);
}
```

### 5. Cleanup

```typescript
// Clear tất cả icons đã render (giữ layer)
inspectionLayer.clear();

// Hoàn toàn hủy layer
inspectionLayer.destroy();
```

## API Reference

### Constructor

```typescript
new InspectionIconLayer(config: InspectionIconLayerConfig)
```

**Config:**

| Option            | Type          | Default     | Mô tả                                |
| ----------------- | ------------- | ----------- | ------------------------------------ |
| `parentGroup`     | `Konva.Group` | _required_  | Group cha (thường là floorPlanGroup) |
| `scale`           | `number`      | `100`       | Hệ số scale (1 mét = scale pixels)   |
| `visible`         | `boolean`     | `true`      | Hiển thị ban đầu                     |
| `defaultIconSize` | `number`      | `0.5`       | Kích thước icon mặc định (mét)       |
| `zIndex`          | `number`      | `undefined` | Z-index của group                    |

### Methods

| Method                 | Return                   | Mô tả                      |
| ---------------------- | ------------------------ | -------------------------- |
| `loadData(data)`       | `void`                   | Load dữ liệu từ object     |
| `loadDataFromUrl(url)` | `Promise<void>`          | Load dữ liệu từ URL        |
| `render()`             | `void`                   | Render tất cả icons        |
| `clear()`              | `void`                   | Xóa tất cả icons đã render |
| `show()`               | `void`                   | Hiển thị layer             |
| `hide()`               | `void`                   | Ẩn layer                   |
| `toggle()`             | `void`                   | Toggle visibility          |
| `getVisibility()`      | `boolean`                | Lấy trạng thái hiển thị    |
| `getIconCount()`       | `number`                 | Lấy số lượng icons         |
| `getIcons()`           | `ParsedInspectionIcon[]` | Lấy tất cả icons           |
| `getGroup()`           | `Konva.Group`            | Lấy Konva group            |
| `destroy()`            | `void`                   | Hủy layer                  |

## Files

```
src/
├── FloorPlan/
│   ├── presentation/
│   │   └── layers/
│   │       ├── index.ts                   # Export module
│   │       └── InspectionIconLayer.ts     # Main layer class
│   └── types/
│       └── InspectionData.ts              # Type definitions
└── index.ts                               # Main exports
```

## Tích hợp với FloorPlanViewer

Đây là cách tích hợp khuyến nghị:

```typescript
class FloorPlanViewerWithInspection {
  private viewer: FloorPlanViewer;
  private inspectionLayer: InspectionIconLayer | null = null;

  constructor(container: HTMLElement) {
    this.viewer = new FloorPlanViewer(container);
  }

  async loadInspectionData(url: string): Promise<void> {
    if (!this.inspectionLayer) {
      this.inspectionLayer = new InspectionIconLayer({
        parentGroup: this.viewer.getFloorPlanGroup(),
        scale: this.viewer.getScale(),
      });
    }

    await this.inspectionLayer.loadDataFromUrl(url);
    this.inspectionLayer.render();
  }

  toggleInspectionIcons(): void {
    this.inspectionLayer?.toggle();
  }
}
```

## Lưu ý

1. **Scale**: InspectionIconLayer sử dụng cùng scale với FloorPlanViewer (mặc định 100 pixels/mét)
2. **Coordinate System**: Hệ tọa độ Y bị đảo ngược để khớp với Konva (Y hướng xuống)
3. **Cross-Origin**: Icon images cần có CORS headers phù hợp nếu load từ domain khác
4. **Performance**: Layer được thiết kế cho display only, chưa tối ưu cho tương tác
