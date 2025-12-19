# Simple Floor Plan Viewer

Package đơn giản để hiển thị Wall, Room và Counting Objects từ dữ liệu JSON 2D.

## Tính năng

- ✅ Load dữ liệu từ file JSON
- ✅ Hiển thị Wall (tường) với màu đen
- ✅ Hiển thị Room (phòng) với polygon và label
- ✅ Hiển thị Counting Objects với icon từ S3
- ✅ Hỗ trợ zoom (scroll wheel)
- ✅ Hỗ trợ pan (kéo thả)
- ✅ Tự động center view
- ✅ Tooltip khi hover vào objects
- ✅ Cache icon để tăng performance
- ✅ Đơn giản, dễ hiểu, dễ tùy chỉnh

## So sánh với FloorPlanViewer đầy đủ

| Tính năng | SimpleFloorPlanViewer | FloorPlanViewer (Full) |
|-----------|----------------------|------------------------|
| Load Wall & Room | ✅ | ✅ |
| Zoom & Pan | ✅ | ✅ |
| Draw mode | ❌ | ✅ |
| Edit mode | ❌ | ✅ |
| Snap to grid | ❌ | ✅ |
| Rotation | ❌ | ✅ |
| Merge rooms | ❌ | ✅ |
| Window, Door, Objects | ❌ | ✅ |
| Event system | ❌ | ✅ |
| Kích thước code | ~300 dòng | ~5000+ dòng |

## Sử dụng

### 1. Import package

```typescript
import { SimpleFloorPlanViewer, FloorPlanDataItem } from '@housecan/hs-webcad';
```

### 2. Khởi tạo viewer

```typescript
const container = document.getElementById('viewer-container');
const viewer = new SimpleFloorPlanViewer(container);
```

### 3. Load dữ liệu

```typescript
// Load floor plan data (walls, rooms)
const response = await fetch('/assets/data.json');
const jsonData: FloorPlanDataItem[] = await response.json();
await viewer.loadData(jsonData);

// Load counting objects (optional)
const countingResponse = await fetch('/assets/object/counting.json');
const countingData: CountingObjectItem[] = await countingResponse.json();
await viewer.loadCountingObjects(countingData);
```

### 4. Các method khác

```typescript
// Reset zoom về fit content
viewer.resetZoom();

// Cleanup khi unmount
viewer.destroy();
```

## Cấu trúc dữ liệu JSON

### Floor Plan Data (data.json)

```json
[
  {
    "id": 40,
    "annotation": {
      "item_type": "room",
      "transform": [/* 4x4 matrix */],
      "polygonCorners": [
        [x1, y1, z1],
        [x2, y2, z2],
        ...
      ],
      "sections": [{
        "label": "Living Room"
      }]
    }
  },
  {
    "id": 45,
    "annotation": {
      "item_type": "wall",
      "transform": [/* 4x4 matrix */],
      "dimensions": [width, height, depth]
    }
  }
]
```

### Counting Objects Data (counting.json)

```json
[
  {
    "id": 162,
    "element_master": 10129,
    "annotation": {
      "label": "switch",
      "element_id": 10129,
      "x": 10.449943230567458,
      "y": -0.23682358718590082,
      "z": -4.134978946065157
    },
    "width": 50,
    "height": 50
  }
]
```

**Lưu ý vị trí:**
- `x` trong annotation => x trên 2D canvas
- `z` trong annotation => y trên 2D canvas (flipped)
- `y` trong annotation => độ cao (không sử dụng trong 2D)

**Icon URL:**
- Icons được load từ: `https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/{element_master}.svg`
- Ví dụ: element_master = 10129 => `https://hs-pub.s3.ap-northeast-1.amazonaws.com/icons/10129.svg`

## Example: Trang demo

Xem file: `demo-webcad/app/simple-2d/page.tsx`

```typescript
'use client';
import { useEffect, useRef } from 'react';
import { SimpleFloorPlanViewer, FloorPlanDataItem } from '../../../';

const Simple2DPage = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<SimpleFloorPlanViewer | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const viewer = new SimpleFloorPlanViewer(containerRef.current);
    viewerRef.current = viewer;

    // Load data
    loadFloorPlanData(viewer);

    return () => {
      viewer.destroy();
    };
  }, []);

  const loadFloorPlanData = async (viewer: SimpleFloorPlanViewer) => {
    // Load floor plan data
    const response = await fetch('/assets/data.json');
    const jsonData: FloorPlanDataItem[] = await response.json();
    await viewer.loadData(jsonData);

    // Load counting objects
    const countingResponse = await fetch('/assets/object/counting.json');
    const countingData: CountingObjectItem[] = await countingResponse.json();
    await viewer.loadCountingObjects(countingData);
  };

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100vh' }} />
  );
};

export default Simple2DPage;
```

## Tùy chỉnh

Bạn có thể tùy chỉnh màu sắc và style bằng cách sửa các constant trong file `SimpleFloorPlanViewer.ts`:

```typescript
// Styling constants
private readonly WALL_COLOR = '#2c3e50';
private readonly WALL_THICKNESS = 3;
private readonly ROOM_FILL_COLOR = '#ecf0f1';
private readonly ROOM_STROKE_COLOR = '#3498db';
private readonly ROOM_STROKE_WIDTH = 2;
```

## Yêu cầu

- Konva.js
- Three.js (cho transform matrix)

## License

MIT
