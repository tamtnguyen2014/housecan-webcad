# Quick Start: EventBus Communication

## 🚀 Quick Example

### 1. In Your React Component

```typescript
import { EventBus } from '@housecan/hs-webcad';
import { useEffect, useState } from 'react';

function MyComponent() {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  useEffect(() => {
    const eventBus = EventBus.getInstance();
    
    // Listen to events
    const handleRoomSelected = (data: { roomId: string; roomName: string }) => {
      console.log('Room selected:', data);
      setSelectedRoomId(data.roomId);
    };

    const handleRoomDeleted = (data: { roomId: string; roomName: string }) => {
      console.log('Room deleted:', data);
      setSelectedRoomId(null);
    };

    // Subscribe
    eventBus.on('room-selected', handleRoomSelected);
    eventBus.on('room-deleted', handleRoomDeleted);

    // Cleanup
    return () => {
      eventBus.off('room-selected', handleRoomSelected);
      eventBus.off('room-deleted', handleRoomDeleted);
    };
  }, []);

  return <div>{/* Your UI */}</div>;
}
```

### 2. In Your FloorPlan Model (Already Implemented)

The `FloorPlan` class now automatically emits events:

```typescript
// These methods now emit events:
floorPlan.deleteRoom(roomId);        // emits 'room-deleted'
floorPlan.duplicateRoom(roomId);     // emits 'room-duplicated'
floorPlan.bringtofont(roomId);       // emits 'room-order-changed'
floorPlan.sendtoback(roomId);        // emits 'room-order-changed'

// RoomRenderer emits:
// - 'room-selected' when room is clicked
// - 'room-deselected' when selection is cleared
```

## 📡 Available Events

| Event Name | Emitted By | Payload |
|------------|-----------|---------|
| `room-selected` | RoomRenderer | `{ roomId, roomName, room }` |
| `room-deleted` | FloorPlan | `{ roomId, roomName, roomsRemaining }` |
| `room-duplicated` | FloorPlan | `{ originalRoomId, newRoomId, newRoomName, offset }` |
| `room-order-changed` | FloorPlan | `{ roomId, roomName, action, newIndex }` |
| `zoom-changed` | FloorPlanViewer | `{ scale, percentage }` |
| `room-created` | RoomDrawHelper | `{ room, points }` |
| `door-created` | DoorDrawHelper | `{ door, position }` |

## 🎯 Common Use Cases

### Update UI When Room is Selected

```typescript
eventBus.on('room-selected', (data) => {
  setSelectedRoomId(data.roomId);
  setSelectedRoomName(data.roomName);
  // Enable toolbar buttons
  setButtonsEnabled(true);
});
```

### Show Notification When Room is Deleted

```typescript
eventBus.on('room-deleted', (data) => {
  toast.success(`Room "${data.roomName}" deleted`);
  setSelectedRoomId(null);
});
```

### Auto-Refresh Viewer After Model Changes

```typescript
eventBus.on('room-duplicated', () => {
  const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
  viewerRef.current?.loadData(flattenedData);
  viewerRef.current?.render(true);
});
```

### Sync Zoom Display

```typescript
eventBus.on('zoom-changed', (data) => {
  setZoomPercentage(data.percentage);
});
```

## 🔧 Advanced Features

### Listen Once (Auto-Unsubscribe)

```typescript
eventBus.once('room-created', (data) => {
  console.log('First room created!', data);
  // This listener will be removed automatically
});
```

### Priority Listeners

```typescript
// High priority - runs first
eventBus.on('room-deleted', handler, { 
  priority: EventBus.PRIORITY_HIGH 
});

// Normal priority (default)
eventBus.on('room-deleted', handler);

// Low priority - runs last
eventBus.on('room-deleted', handler, { 
  priority: EventBus.PRIORITY_LOW 
});
```

### Wildcard Listeners

```typescript
// Listen to all room events
eventBus.on('room-*', (data, event) => {
  console.log(`Room event: ${event.name}`, data);
});
```

### Namespaced Events (Clean Cleanup)

```typescript
const roomNamespace = eventBus.namespace('rooms');

roomNamespace.on('selected', handler1);
roomNamespace.on('deleted', handler2);
roomNamespace.on('updated', handler3);

// Clean up all at once
roomNamespace.destroy();
```

### Wait for Event (Promise-based)

```typescript
async function waitForRoomCreation() {
  try {
    const result = await eventBus.waitFor('room-created', 5000);
    console.log('Room created:', result.data);
  } catch (error) {
    console.error('Timeout: No room created in 5 seconds');
  }
}
```

## 🐛 Debugging

Enable debug mode to see all events:

```typescript
const eventBus = EventBus.getInstance();
eventBus.configure({ enableDebug: true });
// or
eventBus.enableDebugMode();
```

Output:
```
[EventBus:emit] Emitting "room-selected" to 3 listeners { roomId: '...', roomName: '...' }
[EventBus:on] Added listener for "room-selected" { priority: 50, listenersCount: 3 }
```

## 📊 Event Statistics

```typescript
const stats = eventBus.getStats();
console.log(stats);
// {
//   totalEvents: 12,
//   totalListeners: 45,
//   namespaces: 3,
//   historySize: 10,
//   onceEvents: 2
// }
```

## ⚠️ Important Tips

1. **Always clean up listeners** in React's useEffect return function
2. **Use meaningful event names** (kebab-case recommended)
3. **Include timestamp** in event payloads for debugging
4. **Don't emit events in tight loops** - it can impact performance
5. **Test event flow** with debug mode enabled

## 📚 Full Documentation

See [EVENTBUS_GUIDE.md](./EVENTBUS_GUIDE.md) for complete documentation.

## ✅ What's Already Implemented

Your project already has EventBus integrated in:

- ✅ FloorPlan model - emits state change events
- ✅ RoomRenderer - emits selection events  
- ✅ FloorPlanViewer - emits zoom events
- ✅ RoomDrawHelper - emits room-created events
- ✅ DoorDrawHelper - emits door-created events

Just subscribe to these events in your React components!
