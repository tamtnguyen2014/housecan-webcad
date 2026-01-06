import * as THREE from 'three';

export type CameraViewType = 'perspective' | 'top' | 'front' | 'back' | 'left' | 'right';
export type CameraType = 'perspective' | 'orthographic';

export interface CameraConfig {
    position: { x: number; y: number; z: number };
    up: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
    useOrthographic: boolean;
}

/**
 * Get camera configuration for a specific view
 */
export const getCameraConfig = (view: CameraViewType): CameraConfig => {
    const distance = 5; // Distance from center for side views

    switch (view) {
        case 'top':
            // Top view: Camera ở trên cao, nhìn thẳng xuống
            return {
                position: { x: 0, y: 100, z: 0 },
                up: { x: 0, y: 0, z: -1 }, // Up vector hướng về -Z (2D Y+)
                target: { x: 0, y: 0, z: 0 },
                useOrthographic: true
            };

        case 'front':
            // Front view: Nhìn từ -Z (vì 2D Y+ map to 3D -Z)
            return {
                position: { x: 0, y: 5, z: -distance },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 5, z: 0 },
                useOrthographic: true
            };

        case 'back':
            // Back view: Nhìn từ +Z (ngược lại front)
            return {
                position: { x: 0, y: 5, z: distance },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 5, z: 0 },
                useOrthographic: true
            };

        case 'left':
            // Left view: Nhìn từ -X
            return {
                position: { x: -distance, y: 5, z: 0 },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 5, z: 0 },
                useOrthographic: true
            };

        case 'right':
            // Right view: Nhìn từ +X
            return {
                position: { x: distance, y: 5, z: 0 },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 5, z: 0 },
                useOrthographic: true
            };

        case 'perspective':
            // Perspective view: Góc 3D tổng quan
            return {
                position: { x: distance * 0.5, y: 30, z: distance * 0.8 },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 5, z: 0 },
                useOrthographic: false
            };

        default:
            return {
                position: { x: 0, y: 30, z: 5 },
                up: { x: 0, y: 1, z: 0 },
                target: { x: 0, y: 0, z: 0 },
                useOrthographic: false
            };
    }
};

/**
 * Switch camera view with the given configuration
 */
export const switchCameraView = (
    view: CameraViewType,
    perspectiveCamera: THREE.PerspectiveCamera,
    orthographicCamera: THREE.OrthographicCamera,
    controls: any
): {
    activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
    cameraType: CameraType;
} => {
    const config = getCameraConfig(view);
    const activeCamera = config.useOrthographic ? orthographicCamera : perspectiveCamera;

    // Update controls to use the active camera
    controls.object = activeCamera;

    // Set camera position
    activeCamera.position.set(config.position.x, config.position.y, config.position.z);

    // Set camera up vector
    activeCamera.up.set(config.up.x, config.up.y, config.up.z);

    // Set controls target
    controls.target.set(config.target.x, config.target.y, config.target.z);

    // Make camera look at target
    activeCamera.lookAt(controls.target);

    // Update orthographic camera frustum if needed
    if (config.useOrthographic) {
        const aspect = window.innerWidth / window.innerHeight;
        const frustumSize = 50;
        orthographicCamera.left = frustumSize * aspect / -2;
        orthographicCamera.right = frustumSize * aspect / 2;
        orthographicCamera.top = frustumSize / 2;
        orthographicCamera.bottom = frustumSize / -2;
        orthographicCamera.updateProjectionMatrix();

        // Disable rotation for orthographic views (fixed 2D views)
        controls.enableRotate = false;
    } else {
        // Enable rotation for perspective view (3D view)
        controls.enableRotate = true;
    }

    controls.update();

    return {
        activeCamera,
        cameraType: config.useOrthographic ? 'orthographic' : 'perspective'
    };
};

/**
 * Create perspective camera
 */
export const createPerspectiveCamera = (
    aspect: number,
    fov: number = 75,
    near: number = 0.1,
    far: number = 10000
): THREE.PerspectiveCamera => {
    const camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    camera.position.set(0, 30, 5);
    camera.lookAt(0, 0, 0);
    return camera;
};

/**
 * Create orthographic camera
 */
export const createOrthographicCamera = (
    aspect: number,
    frustumSize: number = 50,
    near: number = 0.1,
    far: number = 10000
): THREE.OrthographicCamera => {
    const camera = new THREE.OrthographicCamera(
        frustumSize * aspect / -2,
        frustumSize * aspect / 2,
        frustumSize / 2,
        frustumSize / -2,
        near,
        far
    );
    camera.position.set(0, 30, 5);
    camera.lookAt(0, 0, 0);
    return camera;
};

/**
 * Handle window resize for cameras
 */
export const handleCameraResize = (
    perspectiveCamera: THREE.PerspectiveCamera,
    orthographicCamera: THREE.OrthographicCamera,
    renderer: THREE.WebGLRenderer
): void => {
    const aspect = window.innerWidth / window.innerHeight;

    // Update perspective camera
    perspectiveCamera.aspect = aspect;
    perspectiveCamera.updateProjectionMatrix();

    // Update orthographic camera
    const frustumSize = 50;
    orthographicCamera.left = frustumSize * aspect / -2;
    orthographicCamera.right = frustumSize * aspect / 2;
    orthographicCamera.top = frustumSize / 2;
    orthographicCamera.bottom = frustumSize / -2;
    orthographicCamera.updateProjectionMatrix();

    renderer.setSize(window.innerWidth, window.innerHeight);
};
