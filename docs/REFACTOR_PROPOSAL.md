# REFACTOR PROPOSAL - Gộp Door, BIM, Pillar vào một Helper

## Phân tích hiện tại

Hiện tại có:
- `DoorHelper` - wrapper quanh `PlaceableDrawingHelper` với logic riêng
- `BIMHelper` - wrapper quanh `PlaceableDrawingHelper` với logic riêng  
- `PillarHelper` - wrapper quanh `PlaceableDrawingHelper` với logic riêng

Mỗi Helper chỉ khác nhau ở:
1. Factory function để tạo preview group (`createDoorGroup`, `createBimGroup`, `createPillarGroup`)
2. Config object với `createDataCallback` khác nhau
3. Dimensions khác nhau

## Solution

Thay vì 3 Helper classes riêng biệt, chỉ cần:
1. **Một `PlaceableHelper` duy nhất** được quản lý trong `FloorPlanViewer`
2. **Pass factory function vào config** để tạo preview group
3. **Đơn giản hóa code** trong `FloorPlanViewer`

## Cách thực hiện

### 1. Thêm factory functions vào PlaceableConfig

```typescript
export interface PlaceableConfig {
  name: string
  width: number
  height: number
  eventName: string
  createDataCallback: (pos: Point) => any
  
  // NEW: Factory function để tạo preview group
  previewGroupFactory: (width: number, height: number, scale?: number) => Konva.Group
  
  // Optional: Size cho elements như pillar
  size?: number
}
```

### 2. Update PlaceableDrawingHelper

```typescript
enable(config: PlaceableConfig, previewGroup?: Konva.Group): void {
  // ... existing code ...
  
  // Nếu không có previewGroup được pass vào, dùng factory
  if (!this.previewGroup && this.config.previewGroupFactory) {
    this.previewGroup = this.config.previewGroupFactory(
      this.config.width,
      this.config.height,
      undefined // no scale for preview
    )
  }
  
  // ... rest of the code ...
}
```

### 3. Simplify FloorPlanViewer

Thay vì:
```typescript
private doorHelper: DoorHelper | null = null
private bimHelper: BIMHelper | null = null
private pillarHelper: PillarHelper | null = null
```

Chỉ cần:
```typescript
private placeableDrawingHelper: PlaceableDrawingHelper | null = null
```

### 4. Unified enable methods

```typescript
public enableDoorDrawing(doorType?: any): void {
  // Disable other modes...
  
  if (!this.placeableDrawingHelper) {
    this.placeableDrawingHelper = new PlaceableDrawingHelper(...)
  }
  
  const config = this.createDoorConfig(doorType)
  this.placeableDrawingHelper.enable(config)
}

public enableBimDrawing(bimType?: any): void {
  // Disable other modes...
  
  if (!this.placeableDrawingHelper) {
    this.placeableDrawingHelper = new PlaceableDrawingHelper(...)
  }
  
  const config = this.createBimConfig(bimType)
  this.placeableDrawingHelper.enable(config)
}

private createDoorConfig(doorType: any): PlaceableConfig {
  // Extract logic from DoorHelper.enable()
}

private createBimConfig(bimType: any): PlaceableConfig {
  // Extract logic from BIMHelper.enable()
}
```

## Benefits

1. **Giảm code duplication** - Không cần 3 Helper classes giống nhau
2. **Dễ maintain** - Chỉ một helper để maintain
3. **Consistent behavior** - Tất cả placeable elements hoạt động giống nhau
4. **Dễ extend** - Thêm element mới chỉ cần tạo config mới

## Implementation Plan

1. Update `PlaceableConfig` interface
2. Update `PlaceableDrawingHelper` để support factory function
3. Refactor `FloorPlanViewer` để dùng một `PlaceableDrawingHelper` duy nhất
4. Move config creation logic từ các Helpers vào `FloorPlanViewer`
5. Xóa `DoorHelper`, `BIMHelper`, `PillarHelper` classes
6. Test thoroughly

## Code reduction

- **Before**: ~500 lines (3 Helper classes + FloorPlanViewer methods)
- **After**: ~200 lines (1 helper + FloorPlanViewer config methods)
- **Reduction**: ~60% less code
