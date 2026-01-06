# Camera Utilities

This module provides centralized camera management utilities for the 3D viewer.

## Overview

The `cameraUtils.ts` module encapsulates all camera-related logic including:
- Camera creation (Perspective and Orthographic)
- Camera view switching
- Camera resize handling

## Types

### `CameraViewType`
```typescript
type CameraViewType = 'perspective' | 'top' | 'front' | 'back' | 'left' | 'right'
```

### `CameraType`
```typescript
type CameraType = 'perspective' | 'orthographic'
```

### `CameraConfig`
```typescript
interface CameraConfig {
    position: { x: number; y: number; z: number };
    up: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
    useOrthographic: boolean;
}
```

## Functions

### `createPerspectiveCamera(aspect, fov?, near?, far?)`
Creates a perspective camera with default or custom parameters.

**Parameters:**
- `aspect`: Aspect ratio (width/height)
- `fov`: Field of view (default: 75)
- `near`: Near clipping plane (default: 0.1)
- `far`: Far clipping plane (default: 10000)

**Returns:** `THREE.PerspectiveCamera`

**Example:**
```typescript
const camera = CameraUtils.createPerspectiveCamera(window.innerWidth / window.innerHeight);
```

### `createOrthographicCamera(aspect, frustumSize?, near?, far?)`
Creates an orthographic camera for 2D views.

**Parameters:**
- `aspect`: Aspect ratio (width/height)
- `frustumSize`: Size of the viewing frustum (default: 50)
- `near`: Near clipping plane (default: 0.1)
- `far`: Far clipping plane (default: 10000)

**Returns:** `THREE.OrthographicCamera`

**Example:**
```typescript
const orthoCamera = CameraUtils.createOrthographicCamera(window.innerWidth / window.innerHeight);
```

### `getCameraConfig(view)`
Gets the configuration for a specific camera view.

**Parameters:**
- `view`: The desired camera view type

**Returns:** `CameraConfig`

**Example:**
```typescript
const config = CameraUtils.getCameraConfig('top');
console.log(config.position); // { x: 0, y: 100, z: 0 }
```

### `switchCameraView(view, perspectiveCamera, orthographicCamera, controls)`
Switches to a specific camera view with proper configuration.

**Parameters:**
- `view`: The desired camera view type
- `perspectiveCamera`: The perspective camera instance
- `orthographicCamera`: The orthographic camera instance
- `controls`: OrbitControls instance

**Returns:** 
```typescript
{
    activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    cameraType: CameraType;
}
```

**Example:**
```typescript
const result = CameraUtils.switchCameraView(
    'top',
    perspectiveCameraRef.current,
    orthographicCameraRef.current,
    controlsRef.current
);

activeCameraRef.current = result.activeCamera;
```

### `handleCameraResize(perspectiveCamera, orthographicCamera, renderer)`
Handles window resize events for both cameras.

**Parameters:**
- `perspectiveCamera`: The perspective camera instance
- `orthographicCamera`: The orthographic camera instance
- `renderer`: The WebGL renderer instance

**Example:**
```typescript
window.addEventListener('resize', () => {
    CameraUtils.handleCameraResize(
        perspectiveCameraRef.current,
        orthographicCameraRef.current,
        rendererRef.current
    );
});
```

## Camera Views

### Perspective View
- **Position:** (2.5, 30, 4)
- **Target:** (0, 5, 0)
- **Camera Type:** Perspective
- **Rotation:** Enabled

### Top View
- **Position:** (0, 100, 0)
- **Target:** (0, 0, 0)
- **Up Vector:** (0, 0, -1)
- **Camera Type:** Orthographic
- **Rotation:** Disabled

### Front View
- **Position:** (0, 5, -5)
- **Target:** (0, 5, 0)
- **Camera Type:** Orthographic
- **Rotation:** Disabled

### Back View
- **Position:** (0, 5, 5)
- **Target:** (0, 5, 0)
- **Camera Type:** Orthographic
- **Rotation:** Disabled

### Left View
- **Position:** (-5, 5, 0)
- **Target:** (0, 5, 0)
- **Camera Type:** Orthographic
- **Rotation:** Disabled

### Right View
- **Position:** (5, 5, 0)
- **Target:** (0, 5, 0)
- **Camera Type:** Orthographic
- **Rotation:** Disabled

## Usage Example

```typescript
import * as CameraUtils from './utils/cameraUtils';

// Create cameras
const aspect = window.innerWidth / window.innerHeight;
const perspectiveCamera = CameraUtils.createPerspectiveCamera(aspect);
const orthographicCamera = CameraUtils.createOrthographicCamera(aspect);

// Switch to top view
const result = CameraUtils.switchCameraView(
    'top',
    perspectiveCamera,
    orthographicCamera,
    controls
);

// Handle resize
window.addEventListener('resize', () => {
    CameraUtils.handleCameraResize(
        perspectiveCamera,
        orthographicCamera,
        renderer
    );
});
```

## Benefits

1. **Centralized Logic:** All camera-related code in one place
2. **Reusability:** Functions can be used across different components
3. **Maintainability:** Easier to update camera behavior
4. **Type Safety:** Full TypeScript support with proper types
5. **Consistency:** Uniform camera behavior across the application
