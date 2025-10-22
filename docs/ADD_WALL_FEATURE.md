# Add Wall Feature Documentation

## Overview
The Add Wall feature allows users to restore previously deleted walls in a room. This feature works in conjunction with the Remove Wall feature to provide complete wall management functionality.

## Key Principle
**The add wall function can only add a wall into the place where a wall was removed.**

## Implementation Details

### 1. Data Model Changes

#### FloorPlan.ts
Added `addWall` method to restore deleted walls:

```typescript
public addWall(roomId: string, wallId: string): boolean
```

**Method Behavior:**
- Finds the room by `roomId`
- Finds the wall by `wallId` within the room
- **Validates that the wall was previously deleted** (`isDeleted === true`)
- If valid, restores the wall by setting:
  - `isVisible = true`
  - `isDeleted = false`
- Returns `true` on success, `false` on failure

**Validation:**
- Cannot add a wall that wasn't previously deleted
- Preserves original wall position and properties
- No new walls are created - only existing deleted walls are restored

### 2. Wall Rendering Changes

#### RoomRenderer.ts
Modified the rendering of deleted walls to make them interactive:

**Before:**
- Deleted walls rendered as non-interactive dashed lines
- `listening: false` - could not be clicked

**After:**
- Deleted walls rendered as **clickable** dashed lines
- `listening: true` - can trigger click events
- Visual feedback:
  - Normal state: Gray dashed line (opacity 0.5)
  - Hover state: Green color, increased thickness (opacity 0.8) - indicates restorable
- Emits `wall-clicked` event when clicked

### 3. UI State Management

#### 2D.vue State
Added new state property:
```javascript
isAddWallMode: false  // Tracks if add wall mode is active
```

### 4. Event Handling

#### wall-clicked Event Handler
Extended to support both delete and add operations:

```javascript
viewer.eventBus.on('wall-clicked', (payload) => {
  if (state.isDeleteWallMode) {
    // Delete wall logic
  } else if (state.isAddWallMode) {
    // Add wall logic - only works if wall.isDeleted === true
  }
})
```

**Add Wall Logic:**
1. Check if the clicked wall is deleted (`wall.isDeleted === true`)
2. If deleted: Call `floorPlan.addWall()` to restore it
3. If not deleted: Show alert message
4. Update viewer and render changes
5. Exit add wall mode

### 5. Context Menu Integration

#### handleContextMenuAction
Added case for 'addWall' action:

```javascript
case 'addWall':
  state.isAddWallMode = true;
  console.log('Add wall mode activated. Click on a deleted wall (dashed line) to restore it.');
  break;
```

### 6. User Interface

#### Visual Indicators

**Add Wall Mode Notification:**
- Position: Top center of canvas
- Color: Blue background
- Message: "➕ Chế Độ Thêm Tường: Click vào tường đã xóa (đường đứt nét) để khôi phục"
- Cancel button: Allows user to exit add wall mode

**Deleted Wall Visual:**
- Style: Dashed gray line (opacity 0.5)
- Hover: Green color with increased opacity (0.8)
- Indicates the wall can be restored

#### Cancel Function
```javascript
const cancelAddWallMode = () => {
  state.isAddWallMode = false;
  console.log('Add wall mode deactivated');
}
```

## User Workflow

### Adding a Wall Back

1. **Context Menu:**
   - Right-click on a room
   - Select "Add Wall" from context menu

2. **Activation:**
   - Add wall mode activates
   - Blue notification appears at top of screen
   - Instructions displayed to user

3. **Selection:**
   - Look for dashed gray lines (deleted walls)
   - Hover over deleted wall → turns green (indicates can be restored)
   - Click on the deleted wall

4. **Validation:**
   - System checks if wall is deleted
   - If deleted: Wall is restored
   - If not deleted: Alert shows "This wall is not deleted. You can only add back deleted walls."

5. **Completion:**
   - Wall is restored to its original position
   - Viewer updates to show solid wall line
   - Add wall mode automatically exits

6. **Cancellation:**
   - Click the "✕ Hủy" button in the notification
   - Or select another operation

## Technical Constraints

### 1. Restoration Only
- **Cannot create new walls** - only restore deleted ones
- Wall must have `isDeleted = true` to be restorable
- Original wall data (position, dimensions, etc.) is preserved

### 2. Position Preservation
- Walls retain their original polygon edge index
- Transform matrices remain unchanged
- Wall geometry stays exactly as it was before deletion

### 3. State Management
- Only one wall mode can be active at a time
- Add wall mode and delete wall mode are mutually exclusive
- Modes auto-exit after successful operation

## Benefits

1. **Undo Functionality:** Provides a way to undo wall deletions
2. **Non-Destructive:** Wall data is preserved, not truly deleted
3. **User-Friendly:** Clear visual feedback and instructions
4. **Safe:** Validation prevents adding non-deleted walls
5. **Consistent:** Follows same pattern as delete wall feature

## Future Enhancements

Potential improvements:
1. Multi-wall selection for batch restoration
2. History/undo stack for all wall operations
3. Visual preview of wall before restoration
4. Keyboard shortcuts for add/remove wall modes
5. Toggle between add/remove modes without context menu

## Testing Checklist

- [ ] Can activate add wall mode from context menu
- [ ] Deleted walls appear as dashed lines
- [ ] Deleted walls show green on hover
- [ ] Clicking deleted wall restores it
- [ ] Clicking non-deleted wall shows alert
- [ ] Restored wall appears solid
- [ ] Add wall mode exits after successful restore
- [ ] Cancel button works correctly
- [ ] Viewer updates properly after restoration
- [ ] Multiple restore operations work consecutively

## Related Files

- `src/FloorPlan/domain/models/FloorPlan.ts` - Data model and business logic
- `src/FloorPlan/domain/models/RoomElements.ts` - Wall class with isVisible/isDeleted properties
- `src/FloorPlan/presentation/renderers/RoomRenderer.ts` - Wall rendering logic
- `src/views/2D.vue` - UI state management and event handling
- `src/types/RoomData.ts` - Type definitions for wall events
