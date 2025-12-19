/**
 * Simple Floor Plan 3D Viewer
 * A 3D version using Three.js to render Walls, Rooms, and Facilities
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  FloorPlanDataItem,
  SimpleFloorPlanData,
  WallItem,
  RoomItem,
  FacilityItem,
} from './types';

const METERS_TO_UNITS = 1; // 1 meter = 1 unit in Three.js

// Roof types
export enum RoofType {
  FLAT = 'flat',
  GABLE = 'gable',
  HIPPED = 'hipped',
  SHED = 'shed',
}

export class SimpleFloorPlan3DViewer {
  private container: HTMLElement;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private controls: OrbitControls | null = null;
  private data: SimpleFloorPlanData | null = null;
  private wallsGroup: THREE.Group | null = null;
  private roomsGroup: THREE.Group | null = null;
  private facilitiesGroup: THREE.Group | null = null;
  private roofsGroup: THREE.Group | null = null;
  private animationId: number | null = null;
  private globalRotation: number = 0;

  // View mode
  private viewMode: 'IN' | 'OUT' = 'OUT';
  private firstPersonCamera: THREE.PerspectiveCamera | null = null;
  private outModeCamera: THREE.PerspectiveCamera | null = null;
  private playerPosition: THREE.Vector3 = new THREE.Vector3(0, 1.7, 0); // Eye height ~1.7m
  private playerDirection: THREE.Vector3 = new THREE.Vector3(0, 0, -1);
  private playerRotationY: number = 0;
  private moveSpeed: number = 0.15; // 15cm per frame (increased for faster movement)
  private keys: { [key: string]: boolean } = {};
  private mouseRotationSpeed: number = 0.002;
  private mouseX: number = 0;
  private mouseY: number = 0;
  private isMouseLocked: boolean = false;

  // Collision detection
  private readonly PLAYER_RADIUS = 0.01; // 20cm radius for collision (reduced for easier movement)

  // Styling
  private readonly WALL_COLOR = '#000000';
  private readonly WALL_HEIGHT = 2.7; // 2.7 meters default wall height
  private readonly WALL_THICKNESS = 0.2; // 0.2 meters wall thickness
  private readonly ROOM_FLOOR_COLOR = '#edece4';
  private readonly ROOM_CEILING_COLOR = '#f5f5f5';
  private readonly ROOM_WALL_COLOR = '#e0e0e0';

  // Door styling
  private readonly DOOR_FRAME_COLOR = '#6B4423'; // Dark wood color for door frame
  private readonly DOOR_PANEL_COLOR = '#8B6F47'; // Light wood color for door panel
  private readonly DOOR_FRAME_THICKNESS = 0.05; // 5cm frame thickness

  // Window styling
  private readonly WINDOW_FRAME_COLOR = '#FFFFFF'; // White frame for windows
  private readonly WINDOW_GLASS_COLOR = '#87CEEB'; // Light blue for glass
  private readonly WINDOW_FRAME_THICKNESS = 0.04; // 4cm frame thickness

  // Roof styling
  private readonly ROOF_COLOR = '#8B4513'; // Brown color for roof
  private readonly ROOF_SLOPE = 0.4; // 40% slope (rise/run) for pitched roofs
  private readonly ROOF_OVERHANG = 0.3; // 30cm overhang beyond walls

  constructor(container: HTMLElement) {
    this.container = container;
    this.init();
  }

  /**
   * Initialize Three.js scene, camera, renderer, and controls
   */
  private init(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    // Create scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf0f0f0);

    // Create camera
    this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
    this.camera.position.set(10, 10, 10);
    this.camera.lookAt(0, 0, 0);

    // Create renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Create orbit controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 1;
    this.controls.maxDistance = 100;

    // Add lights
    this.setupLights();

    // Add grid helper
    this.addGridHelper();

    // Handle window resize
    window.addEventListener('resize', this.handleResize.bind(this));

    // Setup keyboard controls for first-person mode
    this.setupKeyboardControls();

    // Store the out mode camera
    this.outModeCamera = this.camera;

    // Start animation loop
    this.animate();
  }

  /**
   * Setup keyboard controls for first-person movement
   */
  private setupKeyboardControls(): void {
    window.addEventListener('keydown', (e) => {
      this.keys[e.key] = true;
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.key] = false;
    });

    // Add mouse movement for camera rotation in first-person mode
    this.container.addEventListener('click', () => {
      if (this.viewMode === 'IN' && this.renderer) {
        this.renderer.domElement.requestPointerLock();
      }
    });

    document.addEventListener('pointerlockchange', () => {
      this.isMouseLocked = document.pointerLockElement === this.renderer?.domElement;
    });

    document.addEventListener('mousemove', (e) => {
      if (this.isMouseLocked && this.viewMode === 'IN') {
        this.mouseX -= e.movementX * this.mouseRotationSpeed;
        this.mouseY -= e.movementY * this.mouseRotationSpeed;

        // Clamp vertical rotation to prevent flipping
        this.mouseY = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.mouseY));

        this.updateFirstPersonCamera();
      }
    });
  }

  /**
   * Setup lighting for the scene
   */
  private setupLights(): void {
    if (!this.scene) return;

    // Ambient light
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambientLight);

    // Directional light (sun)
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 20, 10);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 50;
    directionalLight.shadow.camera.left = -20;
    directionalLight.shadow.camera.right = 20;
    directionalLight.shadow.camera.top = 20;
    directionalLight.shadow.camera.bottom = -20;
    this.scene.add(directionalLight);

    // Hemisphere light for better ambient lighting
    const hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x444444, 0.4);
    hemisphereLight.position.set(0, 20, 0);
    this.scene.add(hemisphereLight);
  }

  /**
   * Add grid helper to the scene
   */
  private addGridHelper(): void {
    if (!this.scene) return;

    const gridHelper = new THREE.GridHelper(50, 50, 0x888888, 0xcccccc);
    this.scene.add(gridHelper);

    // Add axes helper
    const axesHelper = new THREE.AxesHelper(5);
    this.scene.add(axesHelper);
  }

  /**
   * Load and parse JSON data
   */
  public async loadData(jsonData: FloorPlanDataItem[]): Promise<void> {
    this.data = this.parseData(jsonData);
    await this.render();
  }

  /**
   * Parse raw JSON data into simplified Wall, Room, and Facility data
   */
  private parseData(jsonData: FloorPlanDataItem[]): SimpleFloorPlanData {
    const walls: WallItem[] = [];
    const rooms: RoomItem[] = [];
    const facilities: FacilityItem[] = [];

    // First, create a map of identifiers to IDs for walls
    const identifierToId = new Map<string, string>();

    for (const item of jsonData) {
      const { annotation } = item;

      if (
        annotation.item_type === 'wall' &&
        annotation.dimensions &&
        annotation.transform
      ) {
        const wallId = item.id.toString();
        const identifier = annotation.identifier || wallId;
        identifierToId.set(identifier, wallId);

        walls.push({
          id: wallId,
          item_type: 'wall',
          transform: annotation.transform,
          dimensions: annotation.dimensions,
          identifier: identifier,
        });
      } else if (
        annotation.item_type === 'room' &&
        annotation.polygonCorners &&
        annotation.transform
      ) {
        const label = annotation.sections?.[0]?.label || 'unidentified';
        rooms.push({
          id: item.id.toString(),
          item_type: 'room',
          transform: annotation.transform,
          polygonCorners: annotation.polygonCorners,
          label: label,
        });
      } else if (
        (annotation.item_type === 'door' ||
          annotation.item_type === 'opening' ||
          annotation.item_type === 'window') &&
        annotation.dimensions &&
        annotation.transform &&
        item.element_master_id
      ) {
        facilities.push({
          id: item.id.toString(),
          item_type: annotation.item_type as 'door' | 'opening' | 'window',
          transform: annotation.transform,
          dimensions: annotation.dimensions,
          element_master_id: item.element_master_id,
          parentIdentifier: annotation.parentIdentifier,
        });
      }
    }

    return { walls, rooms, facilities };
  }

  /**
   * Apply 4x4 transform matrix to a 3D point
   */
  private applyTransform(point: number[], matrix: number[]): THREE.Vector3 {
    const vec = new THREE.Vector3(point[0], point[1], point[2]);
    const mat = new THREE.Matrix4();
    mat.fromArray(matrix);
    vec.applyMatrix4(mat);
    return vec;
  }

  /**
   * Render all walls, rooms, and facilities
   */
  private async render(): Promise<void> {
    if (!this.data || !this.scene) return;
    console.log('render: this.data', this.data);
    const transform = this.data.rooms[0].transform;
    const mat = new THREE.Matrix4();
    mat.fromArray(transform);
    const euler = new THREE.Euler();
    euler.setFromRotationMatrix(mat);
    this.globalRotation = euler.z;
    console.log('render: this.globalRotation', this.globalRotation);
    // Clear existing groups
    if (this.wallsGroup) {
      this.scene.remove(this.wallsGroup);
      this.wallsGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((mat) => mat.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }
    if (this.roomsGroup) {
      this.scene.remove(this.roomsGroup);
      this.roomsGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((mat) => mat.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }
    if (this.facilitiesGroup) {
      this.scene.remove(this.facilitiesGroup);
      this.facilitiesGroup.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach((mat) => mat.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
    }

    // Create new groups
    this.wallsGroup = new THREE.Group();
    this.roomsGroup = new THREE.Group();
    this.roomsGroup.scale.set(-1, 1, 1);
    this.facilitiesGroup = new THREE.Group();
    this.roofsGroup = new THREE.Group();
    this.roofsGroup.scale.set(-1, 1, 1);
    this.facilitiesGroup.scale.set(-1, 1, 1);
    this.roomsGroup.rotation.y = Math.PI;
    this.facilitiesGroup.rotation.y = Math.PI;
    // Render rooms first (floor)
    this.renderRooms();

    // Render walls
    this.renderWalls();

    // Render facilities
    if (this.data.facilities) {
      this.renderFacilities();
    }

    // Render roofs
    this.renderRoofs(RoofType.HIPPED); // Default to hipped roof
    this.roofsGroup.rotation.y = Math.PI;
    const masterGroup = new THREE.Group();
    masterGroup.add(this.roomsGroup);
    masterGroup.add(this.wallsGroup);
    masterGroup.add(this.facilitiesGroup);
    masterGroup.add(this.roofsGroup);
    masterGroup.rotation.y = -this.globalRotation;
    // Add groups to scene
    this.scene.add(masterGroup);

    // Center the view
    this.centerView();
  }

  /**
   * Render all rooms as floors
   */
  private renderRooms(): void {
    if (!this.data || !this.roomsGroup) return;

    for (const room of this.data.rooms) {
      // Transform all polygon corners
      const points: THREE.Vector3[] = [];
      for (const corner of room.polygonCorners) {
        const transformed = this.applyTransform(corner, room.transform);
        points.push(transformed);
      }

      if (points.length < 3) continue;

      // Create floor shape
      const shape = new THREE.Shape();
      shape.moveTo(
        points[0].x * METERS_TO_UNITS,
        points[0].z * METERS_TO_UNITS
      );
      for (let i = 1; i < points.length; i++) {
        shape.lineTo(
          points[i].x * METERS_TO_UNITS,
          points[i].z * METERS_TO_UNITS
        );
      }
      shape.lineTo(
        points[0].x * METERS_TO_UNITS,
        points[0].z * METERS_TO_UNITS
      );

      // Create floor geometry
      const floorGeometry = new THREE.ShapeGeometry(shape);
      const floorMaterial = new THREE.MeshStandardMaterial({
        color: this.ROOM_FLOOR_COLOR,
        side: THREE.DoubleSide,
      });
      const floor = new THREE.Mesh(floorGeometry, floorMaterial);
      floor.rotation.x = -Math.PI / 2; // Rotate to horizontal
      floor.receiveShadow = true;
      floor.name = `room-floor-${room.id}`;
      this.roomsGroup.add(floor);

      // Create ceiling (same shape, elevated)
      const ceilingGeometry = new THREE.ShapeGeometry(shape);
      const ceilingMaterial = new THREE.MeshStandardMaterial({
        color: this.ROOM_CEILING_COLOR,
        side: THREE.DoubleSide,
      });
      const ceiling = new THREE.Mesh(ceilingGeometry, ceilingMaterial);
      ceiling.rotation.x = -Math.PI / 2;
      ceiling.position.y = this.WALL_HEIGHT;
      ceiling.receiveShadow = true;
      ceiling.name = `room-ceiling-${room.id}`;
      this.roomsGroup.add(ceiling);

      // Note: Walls are rendered separately, so we only render floor and ceiling here
    }
  }

  /**
   * Get facilities (doors/openings) that belong to a specific wall
   */
  private getFacilitiesForWall(wallIdentifier: string): FacilityItem[] {
    if (!this.data?.facilities) return [];

    return this.data.facilities.filter(
      (facility) =>
        (facility.item_type === 'door' ||
          facility.item_type === 'opening' ||
          facility.item_type === 'window') &&
        facility.parentIdentifier === wallIdentifier
    );
  }

  /**
   * Calculate the local position of a facility relative to the wall
   * Returns the offset from the wall center along the wall's length
   */
  private calculateFacilityLocalPosition(
    wall: WallItem,
    facility: FacilityItem
  ): number {
    // Get wall transform
    const wallMat = new THREE.Matrix4();
    wallMat.fromArray(wall.transform);
    const wallPos = new THREE.Vector3();
    wallPos.setFromMatrixPosition(wallMat);

    // Get facility transform
    const facilityMat = new THREE.Matrix4();
    facilityMat.fromArray(facility.transform);
    const facilityPos = new THREE.Vector3();
    facilityPos.setFromMatrixPosition(facilityMat);

    // Calculate wall direction
    const [wallWidth] = wall.dimensions;
    const halfWidth = wallWidth / 2;
    const wallStart = this.applyTransform([-halfWidth, 0, 0], wall.transform);
    const wallEnd = this.applyTransform([halfWidth, 0, 0], wall.transform);

    const wallDirection = new THREE.Vector3()
      .subVectors(wallEnd, wallStart)
      .normalize();

    // Calculate offset from wall start to facility
    const toFacility = new THREE.Vector3().subVectors(facilityPos, wallStart);
    const offset = toFacility.dot(wallDirection);

    // Return offset from wall center
    return offset - halfWidth;
  }

  /**
   * Render all walls
   */
  private renderWalls(): void {
    if (!this.data || !this.wallsGroup) return;

    for (const wall of this.data.walls) {
      const [width, height] = wall.dimensions;
      const wallHeight = height > 0 ? height : this.WALL_HEIGHT;
      const wallWidth = width * METERS_TO_UNITS;
      const wallThickness = this.WALL_THICKNESS * METERS_TO_UNITS;

      // Check if this wall has any doors or openings
      const facilities = wall.identifier
        ? this.getFacilitiesForWall(wall.identifier)
        : [];

      // Define wall corners in local space
      const halfWidth = wallWidth / 2;
      const corners = [
        [-halfWidth, 0, 0],
        [halfWidth, 0, 0],
      ];

      // Transform corners to world space
      const start = this.applyTransform(corners[0], wall.transform);
      const end = this.applyTransform(corners[1], wall.transform);

      // Calculate wall direction and position
      const direction = new THREE.Vector3(
        end.x - start.x,
        0,
        end.z - start.z
      ).normalize();

      const center = new THREE.Vector3(
        (start.x + end.x) / 2,
        wallHeight / 2,
        (start.z + end.z) / 2
      );

      if (facilities.length === 0) {
        // No facilities - render solid wall
        const wallGeometry = new THREE.BoxGeometry(
          wallWidth,
          wallHeight * METERS_TO_UNITS,
          wallThickness
        );
        const wallMaterial = new THREE.MeshStandardMaterial({
          color: this.WALL_COLOR,
        });
        const wallMesh = new THREE.Mesh(wallGeometry, wallMaterial);

        // Position and rotate wall
        wallMesh.position.copy(center);
        wallMesh.lookAt(
          center.x + direction.x,
          center.y,
          center.z + direction.z
        );
        wallMesh.rotateY(Math.PI / 2);

        wallMesh.castShadow = true;
        wallMesh.receiveShadow = true;
        wallMesh.name = `wall-${wall.id}`;
        this.wallsGroup.add(wallMesh);
      } else {
        // Wall has facilities - create segments with openings
        this.renderWallWithOpenings(
          wall,
          facilities,
          wallWidth,
          wallHeight,
          wallThickness,
          center,
          direction
        );
      }
    }

    // Apply scale flip to match 2D viewer (flip X axis)
  }

  /**
   * Render a wall with openings for doors/openings
   */
  private renderWallWithOpenings(
    wall: WallItem,
    facilities: FacilityItem[],
    wallWidth: number,
    wallHeight: number,
    wallThickness: number,
    center: THREE.Vector3,
    direction: THREE.Vector3
  ): void {
    if (!this.wallsGroup) return;

    // Calculate facility positions and create openings
    interface Opening {
      start: number; // Position from wall start
      end: number;
      height: number;
    }

    const openings: Opening[] = [];
    const halfWallWidth = wallWidth / 2;

    for (const facility of facilities) {
      const [facilityWidth, facilityHeight] = facility.dimensions;
      const localPosition = this.calculateFacilityLocalPosition(wall, facility);

      // Calculate opening bounds relative to wall start
      const facilityHalfWidth = (facilityWidth * METERS_TO_UNITS) / 2;
      const openingStart = localPosition + halfWallWidth - facilityHalfWidth;
      const openingEnd = localPosition + halfWallWidth + facilityHalfWidth;

      openings.push({
        start: openingStart,
        end: openingEnd,
        height:
          facilityHeight > 0
            ? facilityHeight * METERS_TO_UNITS
            : wallHeight * METERS_TO_UNITS,
      });
    }

    // Sort openings by start position
    openings.sort((a, b) => a.start - b.start);

    // Create wall segments between openings
    let currentPos = 0;

    for (const opening of openings) {
      // Create segment before opening (bottom to top if needed)
      if (currentPos < opening.start) {
        // Full height segment before opening
        this.createWallSegment(
          wall,
          currentPos,
          opening.start,
          0,
          wallHeight * METERS_TO_UNITS,
          wallWidth,
          wallThickness,
          center,
          direction
        );
      }

      // Create segments above the opening if opening height < wall height
      if (opening.height < wallHeight * METERS_TO_UNITS) {
        this.createWallSegment(
          wall,
          opening.start,
          opening.end,
          opening.height,
          wallHeight * METERS_TO_UNITS - opening.height,
          wallWidth,
          wallThickness,
          center,
          direction
        );
      }

      currentPos = opening.end;
    }

    // Create final segment after last opening
    if (currentPos < wallWidth) {
      this.createWallSegment(
        wall,
        currentPos,
        wallWidth,
        0,
        wallHeight * METERS_TO_UNITS,
        wallWidth,
        wallThickness,
        center,
        direction
      );
    }
  }

  /**
   * Create a wall segment
   */
  private createWallSegment(
    wall: WallItem,
    startPos: number,
    endPos: number,
    yOffset: number,
    segmentHeight: number,
    totalWallWidth: number,
    wallThickness: number,
    wallCenter: THREE.Vector3,
    wallDirection: THREE.Vector3
  ): void {
    if (!this.wallsGroup) return;

    const segmentWidth = endPos - startPos;
    if (segmentWidth <= 0 || segmentHeight <= 0) return;

    // Calculate segment center position
    const segmentCenterOffset =
      startPos + segmentWidth / 2 - totalWallWidth / 2;

    const wallGeometry = new THREE.BoxGeometry(
      segmentWidth,
      segmentHeight,
      wallThickness
    );
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: this.WALL_COLOR,
    });
    const wallMesh = new THREE.Mesh(wallGeometry, wallMaterial);

    // Position segment
    const segmentCenter = wallCenter.clone();
    segmentCenter.x += wallDirection.x * segmentCenterOffset;
    segmentCenter.z += wallDirection.z * segmentCenterOffset;
    segmentCenter.y = yOffset + segmentHeight / 2;

    wallMesh.position.copy(segmentCenter);
    wallMesh.lookAt(
      segmentCenter.x + wallDirection.x,
      segmentCenter.y,
      segmentCenter.z + wallDirection.z
    );
    wallMesh.rotateY(Math.PI / 2);

    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    wallMesh.name = `wall-segment-${wall.id}`;
    this.wallsGroup.add(wallMesh);
  }

  /**
   * Create a door with wooden frame and panel
   */
  private createDoor(
    facility: FacilityItem,
    position: THREE.Vector3,
    rotation: number
  ): THREE.Group {
    const doorGroup = new THREE.Group();
    const [width, height] = facility.dimensions;
    const doorWidth = width * METERS_TO_UNITS;
    const doorHeight = height > 0 ? height * METERS_TO_UNITS : this.WALL_HEIGHT;
    const frameThickness = this.DOOR_FRAME_THICKNESS * METERS_TO_UNITS;
    const doorThickness = this.WALL_THICKNESS * METERS_TO_UNITS;

    // Create door frame (4 pieces: top, bottom, left, right)
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: this.DOOR_FRAME_COLOR,
    });

    // Left frame
    const leftFrame = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, doorHeight, doorThickness),
      frameMaterial
    );
    leftFrame.position.set(-doorWidth / 2 + frameThickness / 2, 0, 0);
    doorGroup.add(leftFrame);

    // Right frame
    const rightFrame = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, doorHeight, doorThickness),
      frameMaterial
    );
    rightFrame.position.set(doorWidth / 2 - frameThickness / 2, 0, 0);
    doorGroup.add(rightFrame);

    // Top frame
    const topFrame = new THREE.Mesh(
      new THREE.BoxGeometry(doorWidth, frameThickness, doorThickness),
      frameMaterial
    );
    topFrame.position.set(0, doorHeight / 2 - frameThickness / 2, 0);
    doorGroup.add(topFrame);

    // Bottom frame
    const bottomFrame = new THREE.Mesh(
      new THREE.BoxGeometry(doorWidth, frameThickness, doorThickness),
      frameMaterial
    );
    bottomFrame.position.set(0, -doorHeight / 2 + frameThickness / 2, 0);
    doorGroup.add(bottomFrame);

    // Create door panel (slightly smaller than frame)
    const panelWidth = doorWidth - frameThickness * 2;
    const panelHeight = doorHeight - frameThickness * 2;
    const panelMaterial = new THREE.MeshStandardMaterial({
      color: this.DOOR_PANEL_COLOR,
    });

    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(panelWidth, panelHeight, doorThickness * 0.8),
      panelMaterial
    );
    doorPanel.position.set(0, 0, 0);
    doorGroup.add(doorPanel);

    // Add door handle
    const handleMaterial = new THREE.MeshStandardMaterial({
      color: '#FFD700', // Gold color
      metalness: 0.8,
      roughness: 0.2,
    });
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.08, 8),
      handleMaterial
    );
    handle.rotation.z = Math.PI / 2;
    handle.position.set(
      doorWidth / 2 - frameThickness - 0.15,
      0,
      doorThickness * 0.5
    );
    doorGroup.add(handle);

    doorGroup.position.copy(position);
    doorGroup.rotation.y = rotation;

    doorGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return doorGroup;
  }

  /**
   * Create a window with frame and glass
   */
  private createWindow(
    facility: FacilityItem,
    position: THREE.Vector3,
    rotation: number
  ): THREE.Group {
    const windowGroup = new THREE.Group();
    const [width, height] = facility.dimensions;
    const windowWidth = width * METERS_TO_UNITS;
    const windowHeight = height > 0 ? height * METERS_TO_UNITS : 1.2; // Default 1.2m for windows
    const frameThickness = this.WINDOW_FRAME_THICKNESS * METERS_TO_UNITS;
    const windowDepth = this.WALL_THICKNESS * METERS_TO_UNITS;

    // Create window frame
    const frameMaterial = new THREE.MeshStandardMaterial({
      color: this.WINDOW_FRAME_COLOR,
    });

    // Left frame
    const leftFrame = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, windowHeight, windowDepth),
      frameMaterial
    );
    leftFrame.position.set(-windowWidth / 2 + frameThickness / 2, 0, 0);
    windowGroup.add(leftFrame);

    // Right frame
    const rightFrame = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, windowHeight, windowDepth),
      frameMaterial
    );
    rightFrame.position.set(windowWidth / 2 - frameThickness / 2, 0, 0);
    windowGroup.add(rightFrame);

    // Top frame
    const topFrame = new THREE.Mesh(
      new THREE.BoxGeometry(windowWidth, frameThickness, windowDepth),
      frameMaterial
    );
    topFrame.position.set(0, windowHeight / 2 - frameThickness / 2, 0);
    windowGroup.add(topFrame);

    // Bottom frame
    const bottomFrame = new THREE.Mesh(
      new THREE.BoxGeometry(windowWidth, frameThickness, windowDepth),
      frameMaterial
    );
    bottomFrame.position.set(0, -windowHeight / 2 + frameThickness / 2, 0);
    windowGroup.add(bottomFrame);

    // Middle divider (horizontal)
    const middleDivider = new THREE.Mesh(
      new THREE.BoxGeometry(windowWidth, frameThickness * 0.7, windowDepth),
      frameMaterial
    );
    middleDivider.position.set(0, 0, 0);
    windowGroup.add(middleDivider);

    // Create glass panes (transparent)
    const glassMaterial = new THREE.MeshStandardMaterial({
      color: this.WINDOW_GLASS_COLOR,
      transparent: true,
      opacity: 0.3,
      metalness: 0.1,
      roughness: 0.1,
    });

    const glassWidth = windowWidth - frameThickness * 2;
    const glassHeight = (windowHeight - frameThickness * 3) / 2;

    // Top glass pane
    const topGlass = new THREE.Mesh(
      new THREE.BoxGeometry(glassWidth, glassHeight, windowDepth * 0.3),
      glassMaterial
    );
    topGlass.position.set(0, windowHeight / 4, 0);
    windowGroup.add(topGlass);

    // Bottom glass pane
    const bottomGlass = new THREE.Mesh(
      new THREE.BoxGeometry(glassWidth, glassHeight, windowDepth * 0.3),
      glassMaterial
    );
    bottomGlass.position.set(0, -windowHeight / 4, 0);
    windowGroup.add(bottomGlass);

    windowGroup.position.copy(position);
    windowGroup.rotation.y = rotation;

    windowGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    return windowGroup;
  }

  /**
   * Render all facilities (door, opening, window)
   */
  private renderFacilities(): void {
    if (!this.data?.facilities || !this.facilitiesGroup) return;

    for (const facility of this.data.facilities) {
      const [width, height] = facility.dimensions;
      const facilityHeight =
        height > 0 ? height * METERS_TO_UNITS : this.WALL_HEIGHT;

      // Get position from transform matrix
      const position = new THREE.Vector3(
        facility.transform[12] * METERS_TO_UNITS,
        facilityHeight / 2,
        -facility.transform[14] * METERS_TO_UNITS // Flip Z
      );

      // Get rotation from parent wall if exists
      const rotation = Math.atan2(facility.transform[2], facility.transform[0]);

      let facilityObject: THREE.Group;

      if (facility.item_type === 'door') {
        // Create door with wooden frame
        facilityObject = this.createDoor(facility, position, rotation);
        facilityObject.name = `door-${facility.id}`;
        this.facilitiesGroup.add(facilityObject);
      } else if (facility.item_type === 'window') {
        // Create window with glass
        const windowPosition = new THREE.Vector3(
          facility.transform[12] * METERS_TO_UNITS,
          1.0, // Windows typically start at 1m from floor
          -facility.transform[14] * METERS_TO_UNITS
        );
        facilityObject = this.createWindow(facility, windowPosition, rotation);
        facilityObject.name = `window-${facility.id}`;
        this.facilitiesGroup.add(facilityObject);
      } else if (facility.item_type === 'opening') {
        // Opening - no visual representation needed (already created opening in wall)
        // Just skip it
        continue;
      }
    }
  }

  /**
   * Render roofs based on room polygons
   */
  private renderRoofs(roofType: RoofType = RoofType.HIPPED): void {
    if (!this.data?.rooms || !this.roofsGroup) return;

    for (const room of this.data.rooms) {
      if (room.polygonCorners.length < 3) continue;

      // Get room corners in world space
      const points = room.polygonCorners.map((corner) =>
        this.applyTransform(corner, room.transform)
      );

      // Convert to scaled coordinates
      const scaledPoints = points.map(
        (p) =>
          new THREE.Vector2(p.x * METERS_TO_UNITS, -p.z * METERS_TO_UNITS)
      );

      // Create roof based on type
      let roofMesh: THREE.Mesh | THREE.Group | null = null;

      switch (roofType) {
        case RoofType.FLAT:
          roofMesh = this.createFlatRoof(scaledPoints);
          break;
        case RoofType.GABLE:
          roofMesh = this.createGableRoof(scaledPoints);
          break;
        case RoofType.HIPPED:
          roofMesh = this.createHippedRoof(scaledPoints);
          break;
        case RoofType.SHED:
          roofMesh = this.createShedRoof(scaledPoints);
          break;
      }

      if (roofMesh) {
        roofMesh.name = `roof-${room.id}-${roofType}`;
        this.roofsGroup.add(roofMesh);
      }
    }
  }

  /**
   * Create a flat roof
   */
  private createFlatRoof(points: THREE.Vector2[]): THREE.Mesh {
    const roofHeight = this.WALL_HEIGHT * METERS_TO_UNITS;

    // Create roof shape with overhang
    const shape = new THREE.Shape();
    const expandedPoints = this.expandPolygon(points, this.ROOF_OVERHANG);

    shape.moveTo(expandedPoints[0].x, expandedPoints[0].y);
    for (let i = 1; i < expandedPoints.length; i++) {
      shape.lineTo(expandedPoints[i].x, expandedPoints[i].y);
    }
    shape.lineTo(expandedPoints[0].x, expandedPoints[0].y);

    const geometry = new THREE.ShapeGeometry(shape);
    const material = new THREE.MeshStandardMaterial({
      color: this.ROOF_COLOR,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = roofHeight;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  /**
   * Create a gable roof (two slopes)
   */
  private createGableRoof(points: THREE.Vector2[]): THREE.Group {
    const group = new THREE.Group();
    const roofHeight = this.WALL_HEIGHT * METERS_TO_UNITS;

    // Calculate bounding box and center
    const bbox = this.getBoundingBox(points);
    const center = new THREE.Vector2(
      (bbox.min.x + bbox.max.x) / 2,
      (bbox.min.y + bbox.max.y) / 2
    );

    // Determine ridge direction (longer axis)
    const width = bbox.max.x - bbox.min.x;
    const depth = bbox.max.y - bbox.min.y;
    const isWidthLonger = width > depth;

    const ridgeHeight = roofHeight + (Math.min(width, depth) / 2) * this.ROOF_SLOPE;

    // Create ridge line
    const ridgeStart = isWidthLonger
      ? new THREE.Vector3(bbox.min.x - this.ROOF_OVERHANG, ridgeHeight, center.y)
      : new THREE.Vector3(center.x, ridgeHeight, bbox.min.y - this.ROOF_OVERHANG);

    const ridgeEnd = isWidthLonger
      ? new THREE.Vector3(bbox.max.x + this.ROOF_OVERHANG, ridgeHeight, center.y)
      : new THREE.Vector3(center.x, ridgeHeight, bbox.max.y + this.ROOF_OVERHANG);

    // Create two roof planes
    const expandedPoints = this.expandPolygon(points, this.ROOF_OVERHANG);

    if (isWidthLonger) {
      // Front and back slopes
      const frontPlane = this.createRoofPlane([
        new THREE.Vector3(bbox.min.x - this.ROOF_OVERHANG, roofHeight, bbox.min.y - this.ROOF_OVERHANG),
        new THREE.Vector3(bbox.max.x + this.ROOF_OVERHANG, roofHeight, bbox.min.y - this.ROOF_OVERHANG),
        ridgeEnd,
        ridgeStart,
      ]);
      const backPlane = this.createRoofPlane([
        new THREE.Vector3(bbox.min.x - this.ROOF_OVERHANG, roofHeight, bbox.max.y + this.ROOF_OVERHANG),
        ridgeStart,
        ridgeEnd,
        new THREE.Vector3(bbox.max.x + this.ROOF_OVERHANG, roofHeight, bbox.max.y + this.ROOF_OVERHANG),
      ]);
      group.add(frontPlane, backPlane);
    } else {
      // Left and right slopes
      const leftPlane = this.createRoofPlane([
        new THREE.Vector3(bbox.min.x - this.ROOF_OVERHANG, roofHeight, bbox.min.y - this.ROOF_OVERHANG),
        ridgeStart,
        ridgeEnd,
        new THREE.Vector3(bbox.min.x - this.ROOF_OVERHANG, roofHeight, bbox.max.y + this.ROOF_OVERHANG),
      ]);
      const rightPlane = this.createRoofPlane([
        new THREE.Vector3(bbox.max.x + this.ROOF_OVERHANG, roofHeight, bbox.min.y - this.ROOF_OVERHANG),
        new THREE.Vector3(bbox.max.x + this.ROOF_OVERHANG, roofHeight, bbox.max.y + this.ROOF_OVERHANG),
        ridgeEnd,
        ridgeStart,
      ]);
      group.add(leftPlane, rightPlane);
    }

    return group;
  }

  /**
   * Create a hipped roof (four slopes)
   */
  private createHippedRoof(points: THREE.Vector2[]): THREE.Group {
    const group = new THREE.Group();
    const roofHeight = this.WALL_HEIGHT * METERS_TO_UNITS;

    // Calculate center and peak height
    const center = this.getPolygonCenter(points);
    const avgDistToCenter = points.reduce((sum, p) => sum + p.distanceTo(center), 0) / points.length;
    const peakHeight = roofHeight + avgDistToCenter * this.ROOF_SLOPE;

    const peakPoint = new THREE.Vector3(center.x, peakHeight, center.y);

    // Expand polygon for overhang
    const expandedPoints = this.expandPolygon(points, this.ROOF_OVERHANG);

    // Create roof triangles from each edge to peak
    for (let i = 0; i < expandedPoints.length; i++) {
      const p1 = expandedPoints[i];
      const p2 = expandedPoints[(i + 1) % expandedPoints.length];

      const vertices = [
        new THREE.Vector3(p1.x, roofHeight, p1.y),
        new THREE.Vector3(p2.x, roofHeight, p2.y),
        peakPoint,
      ];

      const roofPlane = this.createRoofPlane(vertices);
      group.add(roofPlane);
    }

    return group;
  }

  /**
   * Create a shed roof (single slope)
   */
  private createShedRoof(points: THREE.Vector2[]): THREE.Mesh {
    const roofHeight = this.WALL_HEIGHT * METERS_TO_UNITS;

    // Calculate bounding box
    const bbox = this.getBoundingBox(points);

    // Expand for overhang
    const expandedPoints = this.expandPolygon(points, this.ROOF_OVERHANG);

    // Determine slope direction (from min Y to max Y)
    const depth = bbox.max.y - bbox.min.y;
    const slopeHeight = depth * this.ROOF_SLOPE;

    // Create vertices with slope
    const vertices: THREE.Vector3[] = [];
    const indices: number[] = [];

    expandedPoints.forEach((p) => {
      // Calculate height based on Y position (Z in world space)
      const normalizedY = (p.y - (bbox.min.y - this.ROOF_OVERHANG)) / (depth + this.ROOF_OVERHANG * 2);
      const height = roofHeight + slopeHeight * normalizedY;
      vertices.push(new THREE.Vector3(p.x, height, p.y));
    });

    // Create triangles (fan triangulation)
    for (let i = 1; i < vertices.length - 1; i++) {
      indices.push(0, i, i + 1);
    }

    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(vertices.length * 3);
    vertices.forEach((v, i) => {
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
    });

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: this.ROOF_COLOR,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  /**
   * Create a roof plane from vertices
   */
  private createRoofPlane(vertices: THREE.Vector3[]): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(vertices.length * 3);

    vertices.forEach((v, i) => {
      positions[i * 3] = v.x;
      positions[i * 3 + 1] = v.y;
      positions[i * 3 + 2] = v.z;
    });

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    // Create indices for triangles
    const indices: number[] = [];
    if (vertices.length === 3) {
      indices.push(0, 1, 2);
    } else if (vertices.length === 4) {
      indices.push(0, 1, 2, 0, 2, 3);
    }

    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      color: this.ROOF_COLOR,
      side: THREE.DoubleSide,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    return mesh;
  }

  /**
   * Expand polygon outward by distance (for overhang)
   */
  private expandPolygon(points: THREE.Vector2[], distance: number): THREE.Vector2[] {
    const center = this.getPolygonCenter(points);
    return points.map((p) => {
      const dir = new THREE.Vector2().subVectors(p, center).normalize();
      return new THREE.Vector2(p.x + dir.x * distance, p.y + dir.y * distance);
    });
  }

  /**
   * Get polygon center
   */
  private getPolygonCenter(points: THREE.Vector2[]): THREE.Vector2 {
    const sum = points.reduce(
      (acc, p) => new THREE.Vector2(acc.x + p.x, acc.y + p.y),
      new THREE.Vector2(0, 0)
    );
    return new THREE.Vector2(sum.x / points.length, sum.y / points.length);
  }

  /**
   * Get bounding box of points
   */
  private getBoundingBox(points: THREE.Vector2[]): {
    min: THREE.Vector2;
    max: THREE.Vector2;
  } {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;

    points.forEach((p) => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });

    return {
      min: new THREE.Vector2(minX, minY),
      max: new THREE.Vector2(maxX, maxY),
    };
  }

  /**
   * Center the view to show all content
   */
  private centerView(): void {
    if (!this.scene || !this.camera || !this.controls) return;

    // Calculate bounding box
    const box = new THREE.Box3();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        box.expandByObject(object);
      }
    });

    if (box.isEmpty()) return;

    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z);
    const distance = maxDim * 2;

    // Position camera
    this.camera.position.set(
      center.x + distance * 0.7,
      center.y + distance * 0.5,
      center.z + distance * 0.7
    );
    this.controls.target.copy(center);
    this.controls.update();
  }

  /**
   * Animation loop
   */
  private animate = (): void => {
    this.animationId = requestAnimationFrame(this.animate);

    // Update first-person movement if in IN mode
    this.updateFirstPersonMovement();

    if (this.controls) {
      this.controls.update();
    }

    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  /**
   * Handle window resize
   */
  private handleResize(): void {
    if (!this.camera || !this.renderer) return;

    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  /**
   * Reset camera to default view
   */
  public resetView(): void {
    this.centerView();
  }

  /**
   * Check if a position collides with walls
   */
  private checkWallCollision(position: THREE.Vector3): boolean {
    if (!this.data?.walls) return false;

    for (const wall of this.data.walls) {
      const [wallWidth] = wall.dimensions;
      const halfWidth = (wallWidth * METERS_TO_UNITS) / 2;

      // Get wall endpoints
      const start = this.applyTransform([-halfWidth, 0, 0], wall.transform);
      const end = this.applyTransform([halfWidth, 0, 0], wall.transform);

      // Check if there's a door or opening at this position on this wall
      if (wall.identifier && this.checkDoorOpening(wall.identifier, position)) {
        continue; // Skip collision check if there's a door/opening
      }

      // Calculate distance from point to line segment
      const distance = this.pointToSegmentDistance(
        new THREE.Vector2(position.x, position.z),
        new THREE.Vector2(start.x, start.z),
        new THREE.Vector2(end.x, end.z)
      );

      // Use a smaller collision threshold to allow tighter movement
      const collisionThreshold = this.PLAYER_RADIUS + this.WALL_THICKNESS * 0.4;
      if (distance < collisionThreshold) {
        return true; // Collision detected
      }
    }

    return false;
  }

  /**
   * Check if position is at a door or opening location
   */
  private checkDoorOpening(
    wallIdentifier: string,
    position: THREE.Vector3
  ): boolean {
    if (!this.data?.facilities) return false;

    const facilities = this.getFacilitiesForWall(wallIdentifier);

    for (const facility of facilities) {
      if (
        facility.item_type !== 'door' &&
        facility.item_type !== 'opening'
      ) {
        continue;
      }

      // Get facility position
      const facilityPos = new THREE.Vector3(
        facility.transform[12] * METERS_TO_UNITS,
        0,
        -facility.transform[14] * METERS_TO_UNITS
      );

      const [facilityWidth] = facility.dimensions;
      const distance = new THREE.Vector2(position.x, position.z).distanceTo(
        new THREE.Vector2(facilityPos.x, facilityPos.z)
      );

      // If player is within the door/opening width + buffer, allow passage
      // Add 50% buffer to make it easier to pass through
      const passageRadius = (facilityWidth * METERS_TO_UNITS) / 2 + 0.3;
      if (distance < passageRadius) {
        return true;
      }
    }

    return false;
  }

  /**
   * Calculate distance from point to line segment
   */
  private pointToSegmentDistance(
    point: THREE.Vector2,
    segmentStart: THREE.Vector2,
    segmentEnd: THREE.Vector2
  ): number {
    const dx = segmentEnd.x - segmentStart.x;
    const dy = segmentEnd.y - segmentStart.y;
    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      return point.distanceTo(segmentStart);
    }

    let t =
      ((point.x - segmentStart.x) * dx + (point.y - segmentStart.y) * dy) /
      lengthSquared;
    t = Math.max(0, Math.min(1, t));

    const projection = new THREE.Vector2(
      segmentStart.x + t * dx,
      segmentStart.y + t * dy
    );

    return point.distanceTo(projection);
  }

  /**
   * Update first-person camera orientation
   */
  private updateFirstPersonCamera(): void {
    if (!this.firstPersonCamera || this.viewMode !== 'IN') return;

    // Update camera rotation based on mouse movement
    this.firstPersonCamera.rotation.order = 'YXZ';
    this.firstPersonCamera.rotation.y = this.mouseX;
    this.firstPersonCamera.rotation.x = this.mouseY;
  }

  /**
   * Update first-person movement based on keyboard input
   */
  private updateFirstPersonMovement(): void {
    if (this.viewMode !== 'IN' || !this.firstPersonCamera) return;

    const moveVector = new THREE.Vector3(0, 0, 0);

    // Arrow keys for movement
    if (this.keys['ArrowUp'] || this.keys['w'] || this.keys['W']) {
      moveVector.z -= this.moveSpeed;
    }
    if (this.keys['ArrowDown'] || this.keys['s'] || this.keys['S']) {
      moveVector.z += this.moveSpeed;
    }
    if (this.keys['ArrowLeft'] || this.keys['a'] || this.keys['A']) {
      moveVector.x -= this.moveSpeed;
    }
    if (this.keys['ArrowRight'] || this.keys['d'] || this.keys['D']) {
      moveVector.x += this.moveSpeed;
    }

    if (moveVector.length() === 0) return;

    // Apply camera rotation to movement vector (only Y rotation)
    moveVector.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.mouseX);

    // Calculate new position
    const newPosition = this.playerPosition.clone().add(moveVector);

    // Check collision
    // if (!this.checkWallCollision(newPosition)) {
      this.playerPosition.copy(newPosition);
      this.firstPersonCamera.position.copy(this.playerPosition);
    // }
  }

  /**
   * Switch to IN mode (first-person view)
   */
  public switchToInMode(): void {
    if (this.viewMode === 'IN') return;

    this.viewMode = 'IN';

    // Reset mouse rotation
    this.mouseX = 0;
    this.mouseY = 0;

    // Create or reuse first-person camera
    if (!this.firstPersonCamera && this.camera) {
      const width = this.container.clientWidth;
      const height = this.container.clientHeight;
      this.firstPersonCamera = new THREE.PerspectiveCamera(
        75,
        width / height,
        0.1,
        1000
      );
    }

    // Set initial position (center of the scene at eye level)
    if (this.data?.rooms && this.data.rooms.length > 0) {
      // Use first room's center as starting position
      const room = this.data.rooms[0];
      if (room.polygonCorners.length > 0) {
        const points = room.polygonCorners.map((corner) =>
          this.applyTransform(corner, room.transform)
        );

        // Calculate center
        let centerX = 0;
        let centerZ = 0;
        for (const point of points) {
          centerX += point.x * METERS_TO_UNITS;
          centerZ += point.z * METERS_TO_UNITS;
        }
        centerX /= points.length;
        centerZ /= points.length;

        this.playerPosition.set(centerX, 1.7, centerZ);
      }
    }

    if (this.firstPersonCamera) {
      this.firstPersonCamera.position.copy(this.playerPosition);
      this.firstPersonCamera.rotation.order = 'YXZ';
      this.firstPersonCamera.rotation.set(0, 0, 0);
      this.camera = this.firstPersonCamera;
    }

    // Disable orbit controls in first-person mode
    if (this.controls) {
      this.controls.enabled = false;
    }

    console.log('Switched to IN mode (First-Person View)');
    console.log('Click on the screen to enable mouse look');
  }

  /**
   * Switch to OUT mode (bird's eye view)
   */
  public switchToOutMode(): void {
    if (this.viewMode === 'OUT') return;

    this.viewMode = 'OUT';

    // Restore original camera
    if (this.outModeCamera) {
      this.camera = this.outModeCamera;
    }

    // Re-enable orbit controls
    if (this.controls) {
      this.controls.enabled = true;
    }

    console.log('Switched to OUT mode (Bird\'s Eye View)');
  }

  /**
   * Toggle between IN and OUT modes
   */
  public toggleViewMode(): void {
    if (this.viewMode === 'IN') {
      this.switchToOutMode();
    } else {
      this.switchToInMode();
    }
  }

  /**
   * Destroy the viewer and cleanup
   */
  public destroy(): void {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }

    window.removeEventListener('resize', this.handleResize.bind(this));

    if (this.controls) {
      this.controls.dispose();
      this.controls = null;
    }

    // Dispose geometries and materials
    if (this.scene) {
      this.scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) {
            object.material.forEach((mat) => mat.dispose());
          } else {
            object.material.dispose();
          }
        }
      });
    }

    if (this.renderer) {
      this.renderer.dispose();
      if (this.renderer.domElement.parentNode) {
        this.renderer.domElement.parentNode.removeChild(
          this.renderer.domElement
        );
      }
      this.renderer = null;
    }

    this.scene = null;
    this.camera = null;
    this.wallsGroup = null;
    this.roomsGroup = null;
    this.facilitiesGroup = null;
    this.roofsGroup = null;
    this.data = null;
  }
}
