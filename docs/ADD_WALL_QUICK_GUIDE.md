# Add Wall Feature - Quick Start Guide

## Visual Flow Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    USER WORKFLOW                             │
└─────────────────────────────────────────────────────────────┘

Step 1: Right-click Room
         │
         ▼
    ┌─────────────┐
    │ Context Menu │
    └─────────────┘
         │
         ▼
    Select "Add Wall"
         │
         ▼
┌────────────────────────────────┐
│  Add Wall Mode ACTIVATED        │
│  Blue notification appears      │
└────────────────────────────────┘
         │
         ▼
Step 2: Look for Deleted Walls
┌────────────────────────────────┐
│  Deleted Walls Display:         │
│  ┄┄┄┄┄┄┄┄┄┄┄┄  (Dashed gray)    │
│  Hover: Turns GREEN ✓           │
└────────────────────────────────┘
         │
         ▼
Step 3: Click on Deleted Wall
         │
         ├─→ Wall is DELETED? ─→ YES ─→ Restore Wall ─→ Success!
         │                              (Solid line)     Exit Mode
         │
         └─→ Wall is DELETED? ─→ NO ──→ Show Alert
                                        "Cannot add non-deleted wall"
```

## State Machine

```
┌──────────────┐
│  Normal Mode │ ◄────────────┐
└──────────────┘              │
       │                      │
       │ Context Menu         │ Cancel Button
       │ "Add Wall"           │ OR Success
       ▼                      │
┌──────────────┐              │
│ Add Wall Mode│ ─────────────┘
└──────────────┘
       │
       │ Click Deleted Wall
       ▼
  [Validation]
       │
       ├─→ isDeleted = true  ─→ Restore ─→ Exit Mode
       │
       └─→ isDeleted = false ─→ Alert ───→ Stay in Mode
```

## Visual Indicators

### Normal Room Display
```
┌─────────────────────────┐
│                         │  ← Solid wall (normal)
│   Living Room           │
│                         │
│                         │
└─────────────────────────┘
```

### After Wall Deletion
```
┌─────────────────────────┐
│                         │  ← Solid wall
   ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄  ← Deleted wall (dashed)
│   Living Room           │
│                         │
└─────────────────────────┘
```

### Add Wall Mode Active
```
  ╔════════════════════════════════════════╗
  ║ ➕ Add Wall Mode: Click deleted wall   ║  ← Blue notification
  ╚════════════════════════════════════════╝

┌─────────────────────────┐
│                         │
   ┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄┄  ← Hover = GREEN (restorable)
│   Living Room           │
│                         │
└─────────────────────────┘
```

### After Wall Restoration
```
┌─────────────────────────┐
│                         │
│                         │  ← Wall restored (solid)
│   Living Room           │
│                         │
└─────────────────────────┘
```

## Code Flow

```
User Action (Click deleted wall)
    │
    ▼
RoomRenderer.handleWallClick()
    │
    ▼
EventBus.emit('wall-clicked', payload)
    │
    ▼
2D.vue wall-clicked handler
    │
    ▼
Check: state.isAddWallMode?
    │
    ├─→ NO: Ignore
    │
    └─→ YES: Check wall.isDeleted?
              │
              ├─→ NO: Alert user
              │
              └─→ YES: floorPlan.addWall(roomId, wallId)
                       │
                       ▼
                   FloorPlan.addWall()
                       │
                       ▼
                   wall.isVisible = true
                   wall.isDeleted = false
                       │
                       ▼
                   Update viewer
                       │
                       ▼
                   Render with solid wall
                       │
                       ▼
                   Exit add wall mode
```

## Key Features

### ✅ What You CAN Do
- Restore any deleted wall
- Hover to preview which walls can be restored (green)
- Cancel add wall mode anytime
- Multiple restore operations in sequence

### ❌ What You CANNOT Do
- Create new walls (not supported)
- Add walls that weren't deleted
- Restore walls in different positions
- Batch restore multiple walls at once (future feature)

## Keyboard Shortcuts (Future)
```
Planned shortcuts:
- A: Activate Add Wall mode
- R: Activate Remove Wall mode
- Esc: Cancel current mode
- Ctrl+Z: Undo last operation
```

## Troubleshooting

### Wall doesn't restore when clicked
**Check:**
1. Is add wall mode active? (Blue notification visible?)
2. Is the wall actually deleted? (Shows as dashed line?)
3. Are you clicking directly on the dashed line?

### Alert says "Cannot add non-deleted wall"
**Reason:** You clicked on a solid wall that wasn't deleted.
**Solution:** Only dashed lines can be restored.

### Wall appears in wrong position
**Not possible:** Walls always restore to their original position.
Wall position data is preserved during deletion.

### Add wall mode won't activate
**Check:**
1. Is another mode active? (Delete wall, rotate, etc.)
2. Did you right-click on a room first?
3. Is the room valid and not cancelled?

## Tips

1. **Visual Confirmation:** Always look for the green hover effect to confirm a wall can be restored
2. **Mode Awareness:** Check the notification bar to see which mode is active
3. **Cancel Early:** If you change your mind, use the cancel button rather than clicking elsewhere
4. **Sequential Operations:** You can restore multiple walls by staying in add wall mode

## Related Features

- **Remove Wall:** Delete walls (makes them dashed)
- **Room Context Menu:** Access wall operations
- **Room Editing:** Modify room shapes
- **Undo/Redo:** (Future) Full operation history
