# EventBus Communication Guide

## How to Handle Object State Changes and Notify the UI

Your project uses an **EventBus pattern** for communication between the src component and UI. Here's how to use it:

---

## Architecture

```
┌─────────────┐      ┌──────────┐      ┌─────────────────┐      ┌──────────┐
│  FloorPlan  │─────>│ EventBus │─────>│ FloorPlanViewer │─────>│ EventBus │
│  (Model)    │      └──────────┘      │   (Renderer)    │      └──────────┘
└─────────────┘                        └─────────────────┘            │
                                                                       ▼
                                                              ┌─────────────────┐
                                                              │   React UI      │
                                                              │   (page.tsx)    │
                                                              └─────────────────┘
```

---

## Step 1: Import EventBus in FloorPlan.ts

Add EventBus to your FloorPlan model:

```typescript
// src/FloorPlan/domain/models/FloorPlan.ts
import { EventBus } from '../../core/EventBus';

export class FloorPlan {
  private eventBus: EventBus;
  rooms: Room[];
  openings: ArchitecturalElement[];
  version: string | null;

  constructor() {
    this.eventBus = EventBus.getInstance(); // Get singleton instance
    this.rooms = [];
    this.openings = [];
    this.version = null;
  }
  
  // ... rest of your code
}
```

---

## Step 2: Emit Events When State Changes

Emit events after any state modification:

```typescript
// Example: Delete room
public deleteRoom(roomId: string): boolean {
  const roomIndex = this.rooms.findIndex((r) => r.id === roomId);
  if (roomIndex > -1) {
    const deletedRoom = this.rooms[roomIndex];
    this.rooms.splice(roomIndex, 1);
    
    // 🔥 EMIT EVENT after state change
    this.eventBus.emit('room-deleted', {
      roomId,
      roomName: deletedRoom.name,
      timestamp: Date.now()
    });
    
    console.log(`Room ${roomId} deleted from FloorPlan model.`);
    return true;
  }
  return false;
}

// Example: Duplicate room
public duplicateRoom(roomId: string, offset?: Delta): Room | null {
  const room = this.getRoomById(roomId);
  if (!room) return null;

  const duplicatedRoom = room.duplicate(offset);
  this.rooms.push(duplicatedRoom);

  // 🔥 EMIT EVENT
  this.eventBus.emit('room-duplicated', {
    originalRoomId: roomId,
    newRoomId: duplicatedRoom.id,
    newRoom: duplicatedRoom,
    timestamp: Date.now()
  });

  return duplicatedRoom;
}

// Example: Update room geometry
public updateRoomGeometry(
  roomId: string,
  newPolygon: { x: number; y: number }[]
): boolean {
  const room = this.getRoomById(roomId);
  if (!room) return false;

  room.displayPolygon = newPolygon.map(p => new THREE.Vector2(p.x, p.y));
  
  // 🔥 EMIT EVENT
  this.eventBus.emit('room-geometry-updated', {
    roomId,
    polygon: newPolygon,
    timestamp: Date.now()
  });

  return true;
}
```

---

## Step 3: Listen to Events in React UI

In your React component (`page.tsx`), subscribe to these events:

```typescript
// demo-webcad/app/2d/page.tsx
import { EventBus } from '../../../src';

const Page2D = () => {
  const viewerRef = useRef<FloorPlanViewer | null>(null);
  const [floorPlan, setFloorPlan] = useState<FloorPlan>(new FloorPlan());
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  useEffect(() => {
    const eventBus = EventBus.getInstance();
    
    // 📡 Listen to room selection from RoomRenderer
    const handleRoomSelected = (data: { roomId: string; roomName: string }) => {
      console.log('Room selected:', data);
      setSelectedRoomId(data.roomId);
    };

    // 📡 Listen to room deletion
    const handleRoomDeleted = (data: { roomId: string; roomName: string }) => {
      console.log('Room deleted:', data);
      setSelectedRoomId(null);
      // Update UI or show notification
      showNotification(`Room "${data.roomName}" deleted`);
    };

    // 📡 Listen to room duplication
    const handleRoomDuplicated = (data: { 
      originalRoomId: string; 
      newRoomId: string; 
    }) => {
      console.log('Room duplicated:', data);
      setSelectedRoomId(data.newRoomId);
      // Refresh the viewer
      refreshViewer();
    };

    // 📡 Listen to geometry updates
    const handleGeometryUpdated = (data: { roomId: string }) => {
      console.log('Room geometry updated:', data);
      // Optionally refresh dimensions or other UI elements
    };

    // Subscribe to events
    eventBus.on('room-selected', handleRoomSelected);
    eventBus.on('room-deleted', handleRoomDeleted);
    eventBus.on('room-duplicated', handleRoomDuplicated);
    eventBus.on('room-geometry-updated', handleGeometryUpdated);

    // Cleanup on unmount
    return () => {
      eventBus.off('room-selected', handleRoomSelected);
      eventBus.off('room-deleted', handleRoomDeleted);
      eventBus.off('room-duplicated', handleRoomDuplicated);
      eventBus.off('room-geometry-updated', handleGeometryUpdated);
    };
  }, []);

  const refreshViewer = () => {
    if (!viewerRef.current || !floorPlan) return;
    
    const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
    viewerRef.current.loadData(flattenedData);
    viewerRef.current.render(true);
  };

  return (
    // ... your JSX
  );
};
```

---

## Step 4: Already Implemented Events

Your `RoomRenderer.ts` already emits selection events:

```typescript
// src/FloorPlan/presentation/renderers/RoomRenderer.ts
private setupRoomSelection(roomShape: Konva.Group, roomData: RoomData): void {
  roomShape.on('click tap', (e) => {
    this.selectRoom(roomData.id);
    
    // Already emitting event! ✅
    this.eventBus.emit('room-selected', {
      roomId: roomData.id,
      roomName: roomData.name || 'Unknown',
      room: roomData,
    });
  });
}
```

---

## Common Event Patterns

### Event Naming Convention
Use kebab-case and be descriptive:
- `room-selected`
- `room-deleted`
- `room-duplicated`
- `room-geometry-updated`
- `wall-removed`
- `door-created`
- `zoom-changed` (already implemented)

### Event Payload Structure
Always include:
```typescript
{
  // Primary identifier
  roomId: string,
  
  // Human-readable info
  roomName?: string,
  
  // Timestamp for debugging
  timestamp: number,
  
  // Additional context
  ...otherData
}
```

---

## Advanced Features

### 1. **Priority Listeners**
```typescript
eventBus.on('room-selected', handler, { 
  priority: EventBus.PRIORITY_HIGH 
});
```

### 2. **One-Time Listeners**
```typescript
eventBus.once('room-created', (data) => {
  console.log('This only fires once:', data);
});
```

### 3. **Namespaced Events**
```typescript
const roomNamespace = eventBus.namespace('rooms');
roomNamespace.on('selected', handler);
roomNamespace.emit('selected', data);
roomNamespace.destroy(); // Clean up all listeners
```

### 4. **Wildcard Listeners**
```typescript
// Listen to all room-related events
eventBus.on('room-*', (data, event) => {
  console.log('Room event:', event.name, data);
});
```

### 5. **Wait for Event (Promise)**
```typescript
try {
  const result = await eventBus.waitFor('room-created', 5000);
  console.log('Room created:', result.data);
} catch (error) {
  console.error('Timeout waiting for room-created');
}
```

---

## Complete Example: Delete Room with UI Update

### In FloorPlan.ts:
```typescript
public deleteRoom(roomId: string): boolean {
  const roomIndex = this.rooms.findIndex((r) => r.id === roomId);
  if (roomIndex > -1) {
    const deletedRoom = this.rooms[roomIndex];
    this.rooms.splice(roomIndex, 1);
    
    this.eventBus.emit('room-deleted', {
      roomId,
      roomName: deletedRoom.name,
      roomsRemaining: this.rooms.length,
      timestamp: Date.now()
    });
    
    return true;
  }
  return false;
}
```

### In page.tsx:
```typescript
const handleDeleteRoom = () => {
  if (!selectedRoomId || !floorPlan) return;

  // Call the model method
  const success = floorPlan.deleteRoom(selectedRoomId);

  if (success) {
    // The event will be emitted automatically from FloorPlan
    // The event listener will handle UI updates
  }
};

useEffect(() => {
  const eventBus = EventBus.getInstance();
  
  const handleRoomDeleted = (data: any) => {
    // Update viewer
    const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
    viewerRef.current?.loadData(flattenedData);
    viewerRef.current?.render(true);
    
    // Clear selection
    setSelectedRoomId(null);
    
    // Show notification
    toast.success(`Room "${data.roomName}" deleted. ${data.roomsRemaining} rooms remaining.`);
  };

  eventBus.on('room-deleted', handleRoomDeleted);

  return () => {
    eventBus.off('room-deleted', handleRoomDeleted);
  };
}, [floorPlan]);
```

---

## Benefits of This Pattern

1. ✅ **Decoupling**: Model doesn't know about React/UI
2. ✅ **Testability**: Easy to test events in isolation
3. ✅ **Flexibility**: Multiple listeners can react to same event
4. ✅ **Debugging**: EventBus has built-in debug mode
5. ✅ **Type Safety**: TypeScript support for event data
6. ✅ **Performance**: Efficient pub/sub pattern

---

## Debug Mode

Enable debug logging to see all events:

```typescript
const eventBus = EventBus.getInstance();
eventBus.configure({ enableDebug: true });

// Or in FloorPlanViewer constructor:
this.eventBus.enableDebugMode();
```

---

## Summary

**To handle state changes and notify UI:**

1. Import `EventBus` in your model class
2. Emit events using `this.eventBus.emit('event-name', data)` after state changes
3. Subscribe to events in React using `eventBus.on('event-name', handler)`
4. Clean up listeners in `useEffect` return function
5. Update UI state in event handlers

The EventBus is your bridge between the domain model and UI! 🌉
