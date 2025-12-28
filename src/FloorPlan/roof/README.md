# Roof Module

Module này quản lý việc tính toán và vẽ các thành phần của mái nhà, đặc biệt là **hip lines** (đường nóc chéo).

## 📁 Files

- **`HipLineController.ts`**: Class chính để tính toán và vẽ hip lines
- **`index.ts`**: Export các components của module

## 🎯 Hip Lines

**Hip lines** là các đường phân giác được vẽ từ các góc (corners) của polygon vào bên trong. Các đường này dừng lại khi giao với các hip lines khác.

### Đặc điểm:

1. **Đường phân giác**: Mỗi hip line là đường phân giác của góc tại một vertex của polygon
2. **Hướng vào trong**: Hip lines luôn hướng vào bên trong polygon (không ra ngoài)
3. **Giao điểm**: Hip lines dừng lại tại giao điểm gần nhất với hip lines khác
4. **Tự động cắt**: Thuật toán tự động tìm và cắt ngắn các hip lines tại giao điểm

### Thuật toán:

```
For each corner vertex V:
  1. Tính 2 vectors: từ V đến vertex trước và vertex sau
  2. Chuẩn hóa các vectors
  3. Tính vector phân giác = (v1 + v2) / |v1 + v2|
  4. Kiểm tra hướng (sử dụng cross product)
  5. Tạo hip line từ V theo hướng phân giác
  
For each hip line:
  1. Tìm giao điểm với tất cả hip lines khác
  2. Chọn giao điểm gần nhất
  3. Cắt ngắn hip line tại giao điểm đó
```

## 🚀 Sử dụng

### Trong FloorPlanViewer

Hip lines được tự động tính toán và vẽ khi event `draw-roof-boundaries` được trigger:

```typescript
// Event payload
{
  roofId: string,
  polygon: Array<{ x: number; y: number }>,
  overhang: number,
  style: string
}
```

### Độc lập

Bạn cũng có thể sử dụng `HipLineController` độc lập:

```typescript
import { HipLineController } from './roof/HipLineController';

const controller = new HipLineController();

// Tính toán hip lines từ polygon
const vertices = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 100 },
  { x: 0, y: 100 }
];

const hipLines = controller.calculateHipLines(vertices);

// Vẽ lên canvas
controller.draw(ctx, {
  strokeStyle: '#FF6B00',
  lineWidth: 2,
  lineDash: [5, 5]
});
```

## 🎨 Visualization

Khi vẽ roof, bạn sẽ thấy:

- **Blue line** (`#00BFFF`): Polygon gốc (inner boundary)
- **Red line** (`#FF1744`): Polygon offset với overhang (outer boundary)
- **Orange dashed lines** (`#FF6B00`): Hip lines (angle bisectors from corners)

## 🔧 Cấu hình

### Trong FloorPlanViewer.ts

```typescript
// Hip lines được vẽ với:
stroke: '#FF6B00'           // Orange
strokeWidth: 3 / this.scale // Tự động scale
dash: [10, 5]              // Dashed pattern
opacity: 0.85              // Slightly transparent
```

### Tùy chỉnh

Bạn có thể thay đổi style của hip lines bằng cách điều chỉnh các parameters trong hàm `handleDrawRoofBoundaries`:

```typescript
const hipLineShape = new Konva.Line({
  points: [hipLine.start.x, hipLine.start.y, hipLine.end.x, hipLine.end.y],
  stroke: '#YOUR_COLOR',     // Thay đổi màu
  strokeWidth: YOUR_WIDTH,   // Thay đổi độ dày
  dash: [YOUR_PATTERN],      // Thay đổi pattern
  opacity: YOUR_OPACITY      // Thay đổi độ trong suốt
});
```

## 📊 API Reference

### HipLineController

#### Methods

##### `calculateHipLines(vertices: Point[]): HipLine[]`

Tính toán tất cả hip lines cho một polygon.

**Parameters:**
- `vertices`: Mảng các điểm tạo thành polygon

**Returns:**
- Mảng các `HipLine` (đã được cắt ngắn tại giao điểm)

##### `getHipLines(): HipLine[]`

Lấy danh sách hip lines hiện tại.

##### `clear(): void`

Xóa tất cả hip lines.

##### `draw(ctx: CanvasRenderingContext2D, options?): void`

Vẽ hip lines lên canvas 2D context.

**Options:**
```typescript
{
  strokeStyle?: string;    // Màu stroke (default: '#FF6B00')
  lineWidth?: number;      // Độ dày line (default: 2)
  lineDash?: number[];     // Dash pattern (default: [])
}
```

### Types

```typescript
interface HipLine {
  start: Point;   // Điểm bắt đầu (tại corner của polygon)
  end: Point;     // Điểm kết thúc (tại giao điểm hoặc max length)
  angle: number;  // Góc của đường phân giác (radians)
}

interface Point {
  x: number;
  y: number;
}
```

## 🐛 Debugging

Để debug hip lines, kiểm tra console logs:

```
[ROOF] Calculating hip lines from original polygon
[ROOF] Hip lines calculated: 4 lines
[ROOF] Hip line 0 drawn from (0.00, 0.00) to (50.00, 50.00)
[ROOF] Hip line 1 drawn from (100.00, 0.00) to (50.00, 50.00)
...
```

## 🔮 Future Enhancements

- [ ] Support cho ridge lines (đường nóc chính)
- [ ] Support cho valley lines (đường thung lũng)
- [ ] Xử lý các trường hợp polygon phức tạp (concave, holes)
- [ ] Tối ưu hóa thuật toán cho polygon lớn
- [ ] Export/Import hip lines configuration
