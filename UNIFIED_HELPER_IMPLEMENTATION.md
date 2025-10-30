# Unified Helper Implementation Guide

## Overview

Refactor để sử dụng một `PlaceableDrawingHelper` duy nhất thay vì 3 helpers riêng biệt (Door, BIM, Pillar).

## Current Architecture

```
FloorPlanViewer
├── doorHelper: DoorHelper (wraps PlaceableDrawingHelper)
├── bimHelper: BIMHelper (wraps PlaceableDrawingHelper)
└── pillarHelper: PillarHelper (wraps PlaceableDrawingHelper)
```

## Target Architecture

```
FloorPlanViewer
└── placeableDrawingHelper: PlaceableDrawingHelper (single instance)
    ├── enableDoorDrawing() → uses door config
    ├── enableBimDrawing() → uses BIM config
    └── enablePillarDrawing() → uses pillar config
```

## Implementation Steps

### Step 1: ✅ Update PlaceableConfig Interface

**Location:** `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts`

Đã thêm:
- `size?: number` - For square elements like pillar
- Updated `previewGroupFactory` signature to be more flexible

### Step 2: ⚠️ Update PlaceableDrawingHelper

**Location:** `src/FloorPlan/presentation/drawing/PlaceableDrawingHelper.ts`

**Current state:** Partially done - need to fix the factory call

**Issue:** The factory signature changed but the call site still uses old signature

**Fix needed:** Update `createPreview()` to properly call the factory

### Step 3: ⏳ Create Wrapper/Adapter Functions

**Location:** `src/FloorPlan/presentation/drawing/DoorHelper.ts`

Tạo wrapper functions để bridge existing `create*Group` functions với new interface:

```typescript
// Adapter functions to bridge old and new signatures
export function makeDoorPreviewFactory(doorType: 'single' | 'double') {
  return (width: number, height: number, size?: number, scale?: number, options?: any): Konva.Group => {
    const pos = options || { x: 0, y: 0 }
    return createDoorGroup({
      x: pos.x || 0,
      y: pos.y || 0,
      width,
      height,
      type: doorType,
      scale
    })
  }
}

export function makeBimPreviewFactory() {
  return (width: number, height: number, size?: number, scale?: number, options?: any): Konva.Group => {
    const pos = options || { x: 0, y: 0 }
    return createBimGroup({
      x: pos.x || 0,
      y: pos.y || 0,
      width,
      height,
      scale
    })
  }
}

export function makePillarPreviewFactory() {
  return (width: number, height: number, size?: number, scale?: number, options?: any): Konva.Group => {
    const pos = options || { x: 0, y: 0 }
    return createPillarGroup({
      x: pos.x || 0,
      y: pos.y || 0,
      size: size || width, // Use size if provided
      scale
    })
  }
}
```

### Step 4: ⏳ Refactor FloorPlanViewer

**Location:** `src/FloorPlan/presentation/FloorPlanViewer.ts`

**Changes needed:**

1. **Replace multiple helpers:**
```typescript
// OLD
private doorHelper: DoorHelper | null = null
private bimHelper: BIMHelper | null = null
private pillarHelper: PillarHelper | null = null

// NEW
private placeableDrawingHelper: PlaceableDrawingHelper | null = null
```

2. **Import changes:**
```typescript
// OLD
import { DoorHelper, BIMHelper, PillarHelper } from './drawing/DoorHelper'

// NEW
import { PlaceableDrawingHelper, PlaceableConfig } from './drawing/PlaceableDrawingHelper'
import { createDoorGroup, createBimGroup, createPillarGroup } from './drawing/DoorHelper'
import { makeDoorPreviewFactory, makeBimPreviewFactory, makePillarPreviewFactory } from './drawing/DoorHelper'
```

3. **Update enableDoorDrawing:**
```typescript
public enableDoorDrawing(doorType?: any): void {
  console.log('FloorPlanViewer: Enabling door drawing mode with type:', doorType)

  // Lazy initialize
  if (!this.placeableDrawingHelper) {
    if (!this.stage || !this.mainLayer || !this.floorPlanGroup) {
      console.error('Cannot initialize PlaceableDrawingHelper: stage/layers not ready')
      return
    }

    this.placeableDrawingHelper = new PlaceableDrawingHelper(
      this.stage,
      this.mainLayer,
      this.floorPlanGroup,
      this.eventBus,
      this.scale
    )

    // Listen for events
    this.eventBus.on('door-created', this.handleDoorCreated.bind(this))
    this.eventBus.on('bim-created', this.handleBimCreated.bind(this))
    this.eventBus.on('pillar-created', this.handlePillarCreated.bind(this))
  }

  // Disable other modes
  this.roomDrawHelper?.disable()
  this.stage?.draggable(false)
  this.roomRenderer?.disableRoomDragging()

  // Create config and enable
  if (doorType) {
    const config = this.createDoorConfig(doorType)
    this.placeableDrawingHelper.enable(config)
  }

  console.log('Door drawing mode enabled')
}
```

4. **Add config factory methods:**
```typescript
private createDoorConfig(doorType: any): PlaceableConfig {
  const nameLower = doorType.name.toLowerCase()
  const doorTypeValue: 'single' | 'double' = nameLower.includes('double') ? 'double' : 'single'
  
  const dimensions = this.getDoorDimensions(doorType)
  const width = dimensions.width
  const height = dimensions.height
  const thickness = doorType.thickness || 10

  return {
    name: doorType.name,
    width,
    height,
    eventName: 'door-created',
    previewGroupFactory: makeDoorPreviewFactory(doorTypeValue),
    createDataCallback: (pos) => ({
      identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: doorType.name,
      type: 'opening',
      dimensions: [width, thickness, height],
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
      x: pos.x,
      y: pos.y,
      doorType: doorTypeValue,
      // ... other fields
    })
  }
}

private createBimConfig(bimType: any): PlaceableConfig {
  const width = bimType.width || 200
  const height = bimType.height || 40

  return {
    name: bimType.name,
    width,
    height,
    eventName: 'bim-created',
    previewGroupFactory: makeBimPreviewFactory(),
    createDataCallback: (pos) => ({
      identifier: `bim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: bimType.name,
      type: 'bim',
      width,
      height,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray()
    })
  }
}

private createPillarConfig(pillarType: any): PlaceableConfig {
  const size = pillarType.size || 50

  return {
    name: pillarType.name,
    width: size,
    height: size,
    size, // Add size field
    eventName: 'pillar-created',
    previewGroupFactory: makePillarPreviewFactory(),
    createDataCallback: (pos) => ({
      identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: pillarType.name,
      type: 'pillar',
      size,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray()
    })
  }
}

private getDoorDimensions(doorType: any): { width: number; height: number } {
  // Move from DoorHelper
  const name = doorType.name?.toLowerCase() || ''
  
  if (name.includes('double')) {
    return { width: 400, height: 40 }
  } else if (name.includes('single')) {
    return { width: 200, height: 40 }
  }
  
  return {
    width: doorType.width || 200,
    height: doorType.height || 40
  }
}
```

### Step 5: ⏳ Remove Old Helper Classes

**Files to delete:**
- Keep the factory functions (`createDoorGroup`, `createBimGroup`, `createPillarGroup`)
- Keep the wrapper functions (`makeDoorPreviewFactory`, etc.)
- Remove `DoorHelper`, `BIMHelper`, `PillarHelper` class definitions

**Keep in DoorHelper.ts:**
- Interfaces: `DoorGroupOptions`, `BimGroupOptions`, `PillarGroupOptions`
- Factory functions: `createDoorGroup`, `createBimGroup`, `createPillarGroup`
- Wrapper functions: `makeDoorPreviewFactory`, `makeBimPreviewFactory`, `makePillarPreviewFactory`

**Remove from DoorHelper.ts:**
- `DoorHelper` class
- `BIMHelper` class
- `PillarHelper` class

## Testing Checklist

- [ ] Door (single) - Preview shows correctly
- [ ] Door (single) - Click to place works
- [ ] Door (double) - Preview shows correctly
- [ ] Door (double) - Click to place works
- [ ] BIM - Preview shows correctly
- [ ] BIM - Click to place works
- [ ] Pillar - Preview shows correctly
- [ ] Pillar - Click to place works
- [ ] All elements render correctly after placement
- [ ] Switching between modes works
- [ ] Disable drawing works
- [ ] Stage dragging disabled during drawing
- [ ] Stage dragging re-enabled after disable

## Benefits

1. **~60% less code** - From ~500 lines to ~200 lines
2. **Single source of truth** - One helper for all placeable elements
3. **Consistent behavior** - All elements use same drawing logic
4. **Easier to extend** - Add new element type just by creating new config
5. **Better maintainability** - Fewer files to maintain

