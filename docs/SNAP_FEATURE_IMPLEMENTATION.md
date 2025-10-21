# Tính năng Snap cho Room Drag và Resize

## Tổng quan
Tính năng snap cho phép người dùng kéo (drag) hoặc thay đổi kích thước (resize) phòng với vị trí/kích thước được làm tròn theo bước snap hiện tại (currentSnapValue).

## Luồng xử lý Snap

### 1. Bắt sự kiện Drag

#### Drag Start (`handleRoomDragStart`)
- Lưu trạng thái ban đầu nếu cần cho undo/rollback
- Không có logic snap ở đây

#### Drag Move (`handleRoomDragMove`) - Soft Snap Preview
```
1. Kiểm tra isSnapActive
2. Nếu true:
   - Lấy step = getSnapStep()
   - Lấy scale = getCurrentScale()
   - Tính snappedPos = calculateSnapPoint(currentPos, step, scale)
   - Kiểm tra shouldApplySoftSnap(currentPos, snappedPos)
   - Nếu đủ gần: áp dụng soft snap preview
   - Áp dụng cho tất cả room được chọn
3. Nếu false: sử dụng logic đồng bộ vị trí bình thường
```

#### Drag End (`handleRoomDragEnd`) - Hard Snap
```
1. Kiểm tra isSnapActive
2. Nếu true:
   - Tính snappedPos = calculateSnapPoint(finalPos, step, scale)
   - Áp dụng hard snap cho group được kéo
   - Áp dụng cho tất cả room được chọn
   - Cập nhật finalPos = snappedPos
3. Tiếp tục logic cập nhật model bình thường
```

### 2. Bắt sự kiện Resize

#### Resize End (`handleRoomResizeEnd`) - Hard Snap
```
1. Kiểm tra isSnapActive
2. Nếu true:
   - Snap position: snappedPos = calculateSnapPoint(currentPos, step, scale)
   - Snap scale: snappedScale = snapValue(currentScale, 0.25)
   - Áp dụng snapped values
3. Nếu false: sử dụng logic resize bình thường
```

## Helper Methods

### `snapValue(value: number, step: number): number`
- Core snap logic: `Math.round(value / step) * step`
- Ví dụ: snapValue(3.7, 0.5) → 3.5

### `calculateSnapPosition(pos: number, step: number, scale: number): number`
- Tính snap position với step và scale
- stepPx = step * UNIT_TO_PX * scale
- return snapValue(pos, stepPx)

### `calculateSnapPoint(point: Point, step: number, scale: number): Point`
- Tính snap cho cả x và y
- return { x: calculateSnapPosition(point.x, step, scale), y: calculateSnapPosition(point.y, step, scale) }

### `shouldApplySoftSnap(currentPos: Point, snappedPos: Point): boolean`
- Kiểm tra khoảng cách <= SNAP_THRESHOLD_PX
- distance = sqrt((snappedPos.x - currentPos.x)² + (snappedPos.y - currentPos.y)²)

### `getSnapStep(): number`
- Lấy snap step từ currentSnapValue string
- return parseFloat(this.currentSnapValue) || 1

### `getCurrentScale(): number`
- Lấy scale hiện tại từ stage
- return stage.scaleX() (giả sử scale đồng nhất)

## Constants

- `SNAP_THRESHOLD_PX = 10`: Ngưỡng để hiển thị soft snap preview
- `UNIT_TO_PX = 1`: Conversion factor từ unit sang pixel

## Event Bus Integration

- `snap-state-changed`: Cập nhật isSnapActive
- `snap-value-changed`: Cập nhật currentSnapValue

## Debug/Log

- Console log trong hard snap để debug
- Log isSnapActive, currentSnapValue, và vị trí trước/sau snap

## Các biến/công thức chính

- `step = this.currentSnapValue`
- `stepPx = step * UNIT_TO_PX * scale`
- `snappedPx = Math.round(posPx / stepPx) * stepPx`
- `Soft snap condition: if (Math.abs(snappedPx - posPx) <= SNAP_THRESHOLD_PX) applyPreview()`
