# Implementation Notes - Unified PlaceableDrawingHelper

## Problem

Các factory functions hiện tại (`createDoorGroup`, `createBimGroup`, `createPillarGroup`) đều nhận `options` object:
```typescript
createDoorGroup({ x, y, width, height, type, scale })
createBimGroup({ x, y, width, height, scale })
createPillarGroup({ x, y, size, scale })
```

Nhưng `PlaceableConfig.previewGroupFactory` cần signature khác:
```typescript
(width: number, height: number, size?: number, scale?: number, options?: any) => Konva.Group
```

## Solution

Tạo wrapper functions hoặc adapter pattern để bridge gap này.

### Option 1: Wrapper Functions (Recommended)

Tạo wrapper functions trong `DoorHelper.ts`:

```typescript
// Wrapper for Door
export function createDoorPreviewFactory(doorType: 'single' | 'double') {
  return (width: number, height: number, size?: number, scale?: number, options?: any) => {
    const pos = options || { x: 0, y: 0 }
    return createDoorGroup({
      x: pos.x,
      y: pos.y,
      width,
      height,
      type: doorType,
      scale
    })
  }
}

// Wrapper for BIM
export function createBimPreviewFactory() {
  return (width: number, height: number, size?: number, scale?: number, options?: any) => {
    const pos = options || { x: 0, y: 0 }
    return createBimGroup({
      x: pos.x,
      y: pos.y,
      width,
      height,
      scale
    })
  }
}

// Wrapper for Pillar
export function createPillarPreviewFactory() {
  return (width: number, height: number, size?: number, scale?: number, options?: any) => {
    const pos = options || { x: 0, y: 0 }
    return createPillarGroup({
      x: pos.x,
      y: pos.y,
      size: size || width, // Use size if provided, fallback to width
      scale
    })
  }
}
```

### Option 2: Refactor existing functions (More invasive)

Change signatures of existing factory functions to match the new interface.

## Next Steps

1. Create wrapper functions in `DoorHelper.ts`
2. Update `PlaceableDrawingHelper` to use these wrappers
3. Refactor `FloorPlanViewer` to create configs with these factories
4. Test that Door, BIM, and Pillar still work correctly

