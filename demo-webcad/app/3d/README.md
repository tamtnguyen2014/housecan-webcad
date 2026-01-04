# 3D Roof Rendering System

## Tổng Quan (Overview)

Hệ thống này tự động chuyển đổi mái nhà (roof) từ 2D sang 3D với độ cao (rise) được tính toán dựa trên các thông số:
- **Polygon points**: Các điểm tọa độ của mái nhà từ 2D
- **Rise**: Độ cao của mái (mm)
- **Run**: Khoảng cách ngang (mm)
- **Overhang**: Độ nhô ra (mm)
- **Style**: Kiểu mái (flat, shed, gable, hip-gable)

## Cấu Trúc (Architecture)

### 1. RoofGeometryBuilder (`/app/3d/utils/roofGeometryBuilder.ts`)

Class chính để tạo 3D geometry từ 2D polygon.

#### Các Phương Thức Chính:

- **`buildRoof(data: RoofData)`**: Tạo 3D roof mesh dựa trên style
- **`buildFlatRoof()`**: Tạo mái phẳng (không có độ cao)
- **`buildShedRoof()`**: Tạo mái dốc một hướng
- **`buildGableRoof()`**: Tạo mái 2 mặt đối xứng (có ridge line)
- **`buildHipGableRoof()`**: Tạo mái 4 mặt (có ridge + hip lines)

#### Interface RoofData:

```typescript
interface RoofData {
  polygon: Point2D[];          // Original polygon (blue boundary)
  offsetPolygon?: Point2D[];   // Offset polygon with overhang (red boundary)
  overhang: number;            // Overhang in mm
  run: number;                 // Run in mm
  rise: number;                // Rise in mm
  style: 'hip-gable' | 'shed' | 'gable' | 'flat';
  shedDirection?: 'down' | 'up' | 'right' | 'left';
  ridgeLine?: RidgeLine;       // Ridge line (for gable/hip-gable)
  hipLines?: HipLine[];        // Hip lines (for hip-gable)
}
```

### 2. Data Flow (Luồng Dữ Liệu)

#### 2D → 3D Data Transfer:

1. **2D Page** (`/app/2d/page.tsx`):
   - Vẽ roof boundary với `handleDrawRoofBoundaries`
   - Lưu roofSettings (overhang, run, rise, style, shedDirection)
   - Extract ridge/hip lines từ Konva stage
   - Lưu vào sessionStorage

2. **3D Page** (`/app/3d/page.tsx`):
   - Đọc data từ sessionStorage
   - Parse ridge line, hip lines, offset polygon
   - Tạo RoofData object
   - Gọi `roofBuilder.buildRoof(roofData)`
   - Render 3D mesh với Three.js

### 3. Cách Tính Độ Cao (Height Calculation)

#### Shed Roof:
```
height = (distance_from_high_edge / total_width) * rise
```

- Cao nhất ở một cạnh
- Thấp nhất ở cạnh đối diện
- Direction: down, up, right, left

#### Gable Roof:
```
height = ridgeHeight - (distance_to_ridge * slope)
slope = rise / run
```

- Cao nhất ở ridge line (đường nóc)
- Giảm dần về 2 bên

#### Hip-Gable Roof:
```
minDistance = min(distance_to_ridge, distance_to_hip_lines)
height = ridgeHeight - (minDistance * slope)
```

- Cao nhất ở ridge line
- Giảm dần về các hip lines
- Tạo mái 4 mặt

## Cách Sử Dụng (Usage)

### Từ 2D:

1. Vẽ roof polygon trong 2D
2. Chọn roof style (hip-gable, shed, gable, flat)
3. Nếu chọn shed, chọn direction
4. Điều chỉnh overhang, run, rise
5. Click nút "3D" để xem kết quả

### Trong Code:

```typescript
// Tạo roof builder
const roofBuilder = new RoofGeometryBuilder(0.1); // scale = 0.1

// Prepare data
const roofData: RoofData = {
  polygon: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 8 },
    { x: 0, y: 8 }
  ],
  overhang: 400,  // 400mm
  run: 300,       // 300mm
  rise: 150,      // 150mm
  style: 'hip-gable',
  ridgeLine: {
    start: { x: 2, y: 4 },
    end: { x: 8, y: 4 },
    length: 6
  },
  hipLines: [
    {
      start: { x: 0, y: 0 },
      end: { x: 2, y: 4 },
      angle: 45
    }
    // ... more hip lines
  ]
};

// Build 3D mesh
const roofMesh = roofBuilder.buildRoof(roofData);

// Add to scene
scene.add(roofMesh);
```

## Thông Số Kỹ Thuật (Technical Details)

### Scale:
- 2D polygon sử dụng đơn vị meters
- 3D geometry scale down 0.1 lần để dễ xem
- Rise/run/overhang đơn vị mm, được convert sang scale units

### Colors:
- **Flat/Gable/Hip-Gable roof**: `0xa0522d` (sienna brown)
- **Ridge line**: `0x00ff00` (green)
- **Hip lines**: `0xff6b00` (orange)
- **Wireframe**: `0x000000` (black)

### Geometry:
- Sử dụng THREE.BufferGeometry
- Vertices: base (ground level) + top (with height)
- Indices: triangulated faces
- Normals: computed automatically

## Debug & Testing

### Console Logs:
- `[3D]` prefix cho 3D operations
- `[ROOF]` prefix cho roof operations
- Log level: INFO, WARN, ERROR

### Debug Info Panel:
Hiển thị ở góc trên bên phải trong 3D view:
- Roof settings (style, overhang, run, rise)
- Polygon points count
- Ridge/hip lines info

## Troubleshooting

### Roof không hiển thị:
1. Check console logs
2. Verify polygon data có tồn tại
3. Verify rise > 0
4. Verify style được set đúng

### Độ cao không đúng:
1. Check rise/run values
2. Verify ridge line position
3. Check slope calculation

### Shed roof direction sai:
1. Verify shedDirection được set
2. Check bounding box calculation
3. Verify min/max X/Y values

## Tương Lai (Future Improvements)

- [ ] Support cho complex polygon (non-rectangular)
- [ ] Thêm texture cho roof
- [ ] Support cho multi-level roofs
- [ ] Animation khi chuyển từ 2D sang 3D
- [ ] Export 3D model (GLTF, OBJ)
- [ ] Tính toán diện tích mái tự động
- [ ] Material cost estimation
