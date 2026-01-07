/**
 * Simple Floor Plan Viewer
 * A simplified version that only renders Walls and Rooms from JSON data
 */

import Konva from 'konva';
import * as THREE from 'three';
import {
  FloorPlanDataItem,
  SimpleFloorPlanData,
  WallItem,
  RoomItem,
  Point2D,
  FacilityItem,
} from './types';
import { SnapManager } from '../FloorPlan/utils/SnapManager';
import { MathUtils } from '../FloorPlan/utils/MathUtils';

const METERS_TO_PIXELS = 100; // 1 meter = 100 pixels
const ICON_BASE_URL = '/Icon/ALL_ICON';

interface SVGMainRectData {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface SVGData {
  viewBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  mainRect: SVGMainRectData | null;
}

interface IconData {
  image: HTMLImageElement;
  svgData: SVGData | null;
}

export class SimpleFloorPlanViewer {
  private container: HTMLElement;
  private stage: Konva.Stage | null = null;
  private mainLayer: Konva.Layer | null = null;
  private wallsGroup: Konva.Group | null = null;
  private roomsGroup: Konva.Group | null = null;
  private facilityGroup: Konva.Group | null = null;
  private gridGroup: Konva.Group | null = null;
  private originMarkersGroup: Konva.Group | null = null;
  private data: SimpleFloorPlanData | null = null;
  private imageCache: Map<number, HTMLImageElement> = new Map();
  private svgDataCache: Map<number, SVGData | null> = new Map();
  private globalRotation: number = 0;
  private facilityRotation: number = 0;
  // Origin marker settings
  private readonly ORIGIN_MARKER_RADIUS = 8;
  private readonly ORIGIN_2D_COLOR = '#e74c3c'; // Red for 2D origin

  // Styling
  private readonly WALL_COLOR = '#000000';
  private readonly WALL_THICKNESS = 13;
  private readonly ROOM_FILL_COLOR = '#edece4';
  private readonly ROOM_STROKE_COLOR = '#3498db';
  private readonly ROOM_STROKE_WIDTH = 1;
  private readonly FACILITY_HEIGHT = 13;

  // Grid settings
  private readonly GRID_SIZE_MM = 1000; // 1000mm = 1 meter
  private readonly GRID_SIZE_PIXELS = 100; // 100 pixels (1000mm = 1m = 100px, vì METERS_TO_PIXELS = 100)
  private readonly GRID_MAJOR_INTERVAL = 5; // Major grid every 5 minor grids (5000mm = 5m)
  private readonly GRID_MINOR_COLOR = '#EEEEEE'; // Light gray for minor grid
  private readonly GRID_MAJOR_COLOR = '#CCCCCC'; // Darker gray for major grid
  private readonly GRID_MINOR_STROKE_WIDTH = 2;
  private readonly GRID_MAJOR_STROKE_WIDTH = 2;

  // Facility interaction properties
  private selectedFacilityId: string | null = null;
  private transformer: Konva.Transformer | null = null;
  private snapManager: SnapManager | null = null;
  private readonly SNAP_THRESHOLD = 20; // 20cm = 20 pixels
  private readonly ROTATION_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
  private readonly GRID_SNAP_VALUE = 0.125; // 1/8 of grid cell

  constructor(container: HTMLElement) {
    this.container = container;
    this.globalRotation = 0;
    this.snapManager = new SnapManager(
      this.SNAP_THRESHOLD,
      1000, // gridModule in mm
      100,  // METERS_TO_PIXELS
      this.GRID_SNAP_VALUE
    );
    this.init();
  }

  /**
   * Initialize the Konva stage and layers
   */
  private init(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    // Create Konva stage
    this.stage = new Konva.Stage({
      container: this.container as HTMLDivElement,
      width: width,
      height: height,
      draggable: true,
    });

    // Create main layer
    this.mainLayer = new Konva.Layer();
    this.stage.add(this.mainLayer);

    // Create groups for grid, walls, rooms, facilities, and origin markers
    this.gridGroup = new Konva.Group({ name: 'grid' });
    this.wallsGroup = new Konva.Group({ name: 'walls' });
    this.roomsGroup = new Konva.Group({ name: 'rooms' });
    this.facilityGroup = new Konva.Group({ name: 'facilities' });
    this.originMarkersGroup = new Konva.Group({ name: 'originMarkers' });
    this.wallsGroup.scale({ x: -1, y: 1 });
    this.roomsGroup.scale({ x: -1, y: 1 });
    this.facilityGroup.scale({ x: -1, y: 1 });
    this.gridGroup.scale({ x: -1, y: 1 });

    // Add groups to layer (grid first, then rooms, then walls, then facilities, then markers)
    this.mainLayer.add(this.gridGroup);
    this.mainLayer.add(this.roomsGroup);
    this.mainLayer.add(this.wallsGroup);
    this.mainLayer.add(this.facilityGroup);
    this.mainLayer.add(this.originMarkersGroup);

    // Enable mouse wheel zoom
    this.setupZoom();

    // Setup drag and zoom events to re-render grid
    this.setupGridUpdate();

    // Render initial grid
    this.renderGrid();

    // Add stage click handler for deselection
    this.stage.on('click tap', (e) => {
      if (e.target === this.stage) {
        this.deselectFacility();
      }
    });
  }

  /**
   * Setup mouse wheel zoom functionality
   */
  private setupZoom(): void {
    if (!this.stage) return;

    this.stage.on('wheel', (e) => {
      e.evt.preventDefault();

      const oldScale = this.stage!.scaleX();
      const pointer = this.stage!.getPointerPosition();

      if (!pointer) return;

      const mousePointTo = {
        x: (pointer.x - this.stage!.x()) / oldScale,
        y: (pointer.y - this.stage!.y()) / oldScale,
      };

      const direction = e.evt.deltaY > 0 ? -1 : 1;
      const scaleBy = 1.05;
      const newScale = direction > 0 ? oldScale * scaleBy : oldScale / scaleBy;

      // Limit zoom
      if (newScale < 0.1 || newScale > 10) return;

      this.stage!.scale({ x: newScale, y: newScale });

      const newPos = {
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      };

      this.stage!.position(newPos);
      this.stage!.batchDraw();
      
      // Re-render grid after zoom
      this.renderGrid();
    });
  }

  /**
   * Setup event listeners to update grid on drag and zoom
   */
  private setupGridUpdate(): void {
    if (!this.stage) return;

    // Update grid on drag end
    this.stage.on('dragend', () => {
      this.renderGrid();
    });

    // Update grid on drag move (render immediately for smooth updates)
    this.stage.on('dragmove', () => {
      this.renderGrid();
    });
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

    for (const item of jsonData) {
      const { annotation } = item;

      if (
        annotation.item_type === 'wall' &&
        annotation.dimensions &&
        annotation.transform
      ) {
        walls.push({
          id: item.id.toString(),
          item_type: 'wall',
          transform: annotation.transform,
          dimensions: annotation.dimensions,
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
        });
      }
    }

    return { walls, rooms, facilities };
  }

  /**
   * Apply 4x4 transform matrix to a 3D point
   */
  private applyTransform(point: number[], matrix: number[]): Point2D {
    const vec = new THREE.Vector3(point[0], point[1], point[2]);
    const mat = new THREE.Matrix4();
    mat.fromArray(matrix);
    vec.applyMatrix4(mat);

    return {
      x: vec.x * METERS_TO_PIXELS,
      y: -vec.z * METERS_TO_PIXELS, // Flip Z to Y for 2D
    };
  }

  /**
   * Render all walls, rooms, facilities, and counting objects
   */
  private async render(): Promise<void> {
    if (!this.data || !this.wallsGroup || !this.roomsGroup) return;
    // Lấy rotation từ transform (là một ma trận 4x4)
    const transform = this.data.rooms[0].transform;
    const mat = new THREE.Matrix4();
    mat.fromArray(transform);
    const euler = new THREE.Euler();
    euler.setFromRotationMatrix(mat);
    this.globalRotation = THREE.MathUtils.radToDeg(euler.z); // góc để xoay bản vẽ vuông với màn hình
    // Clear existing shapes
    this.gridGroup?.destroyChildren();
    this.wallsGroup.destroyChildren();
    this.roomsGroup.destroyChildren();
    this.facilityGroup?.destroyChildren();
    this.originMarkersGroup?.destroyChildren();
    this.roomsGroup.rotation(this.globalRotation);
    this.wallsGroup.rotation(this.globalRotation);
    this.facilityGroup?.rotation(this.globalRotation);

    // Render grid first (so it appears behind everything)
    this.renderGrid();

    // Render rooms first (so they appear behind walls)
    this.renderRooms();

    // Render walls
    this.renderWalls();

    // Render facilities (on top of walls)
    if (this.data.facilities) {
      await this.renderFacilities();
    }

    // Render origin markers
    this.renderOriginMarkers();

    // Center the view
    this.centerView();

    this.mainLayer?.batchDraw();
  }

  /**
   * Render grid with 1000mm (1 meter) spacing covering the entire stage viewport
   * Grid is always rendered regardless of data availability
   */
  private renderGrid(): void {
    if (!this.gridGroup || !this.stage || !this.mainLayer) return;

    // Clear existing grid
    this.gridGroup.destroyChildren();

    // Get stage viewport in world coordinates
    const stage = this.stage;
    const scale = stage.scaleX();
    const stagePos = stage.position();
    const stageWidth = stage.width();
    const stageHeight = stage.height();

    // Convert viewport corners to world coordinates
    // In Konva, world coordinates = (screen coordinates - stage position) / scale
    // Top-left corner in world coordinates
    const topLeftX = (0 - stagePos.x) / scale;
    const topLeftY = (0 - stagePos.y) / scale;
    // Bottom-right corner in world coordinates
    const bottomRightX = (stageWidth - stagePos.x) / scale;
    const bottomRightY = (stageHeight - stagePos.y) / scale;

    // Calculate visible area in world coordinates
    const minX = Math.min(topLeftX, bottomRightX);
    const maxX = Math.max(topLeftX, bottomRightX);
    const minY = Math.min(topLeftY, bottomRightY);
    const maxY = Math.max(topLeftY, bottomRightY);

    // Add generous padding to ensure grid extends well beyond viewport
    // Use larger padding based on viewport size to handle zoom out
    const viewportWidth = maxX - minX;
    const viewportHeight = maxY - minY;
    const paddingX = Math.max(viewportWidth * 0.5, this.GRID_SIZE_PIXELS * this.GRID_MAJOR_INTERVAL * 3);
    const paddingY = Math.max(viewportHeight * 0.5, this.GRID_SIZE_PIXELS * this.GRID_MAJOR_INTERVAL * 3);
    
    const startX = Math.floor((minX - paddingX) / this.GRID_SIZE_PIXELS) * this.GRID_SIZE_PIXELS;
    const startY = Math.floor((minY - paddingY) / this.GRID_SIZE_PIXELS) * this.GRID_SIZE_PIXELS;
    const endX = Math.ceil((maxX + paddingX) / this.GRID_SIZE_PIXELS) * this.GRID_SIZE_PIXELS;
    const endY = Math.ceil((maxY + paddingY) / this.GRID_SIZE_PIXELS) * this.GRID_SIZE_PIXELS;

    // Draw minor grid lines (every 100px)
    for (let x = startX; x <= endX; x += this.GRID_SIZE_PIXELS) {
      // Skip if this is a major grid line (will be drawn separately)
      const isMajor = x % (this.GRID_SIZE_PIXELS * this.GRID_MAJOR_INTERVAL) === 0;
      if (!isMajor) {
        const line = new Konva.Line({
          points: [x, startY, x, endY],
          stroke: this.GRID_MINOR_COLOR,
          strokeWidth: this.GRID_MINOR_STROKE_WIDTH,
          name: `grid-line-v-minor-${x}`,
          listening: false,
        });
        this.gridGroup.add(line);
      }
    }

    for (let y = startY; y <= endY; y += this.GRID_SIZE_PIXELS) {
      // Skip if this is a major grid line (will be drawn separately)
      const isMajor = y % (this.GRID_SIZE_PIXELS * this.GRID_MAJOR_INTERVAL) === 0;
      if (!isMajor) {
        const line = new Konva.Line({
          points: [startX, y, endX, y],
          stroke: this.GRID_MINOR_COLOR,
          strokeWidth: this.GRID_MINOR_STROKE_WIDTH,
          name: `grid-line-h-minor-${y}`,
          listening: false,
        });
        this.gridGroup.add(line);
      }
    }

    // Draw major grid lines (every 500px = 5 minor grids)
    const majorGridSize = this.GRID_SIZE_PIXELS * this.GRID_MAJOR_INTERVAL;
    for (let x = startX; x <= endX; x += this.GRID_SIZE_PIXELS) {
      if (x % majorGridSize === 0) {
        const line = new Konva.Line({
          points: [x, startY, x, endY],
          stroke: this.GRID_MAJOR_COLOR,
          strokeWidth: this.GRID_MAJOR_STROKE_WIDTH,
          name: `grid-line-v-major-${x}`,
          listening: false,
        });
        this.gridGroup.add(line);
      }
    }

    for (let y = startY; y <= endY; y += this.GRID_SIZE_PIXELS) {
      if (y % majorGridSize === 0) {
        const line = new Konva.Line({
          points: [startX, y, endX, y],
          stroke: this.GRID_MAJOR_COLOR,
          strokeWidth: this.GRID_MAJOR_STROKE_WIDTH,
          name: `grid-line-h-major-${y}`,
          listening: false,
        });
        this.gridGroup.add(line);
      }
    }

    this.mainLayer.batchDraw();
  }

  /**
   * Render all rooms
   */
  private renderRooms(): void {
    if (!this.data || !this.roomsGroup) return;

    for (const room of this.data.rooms) {
      const points: number[] = [];

      // Transform all polygon corners
      for (const corner of room.polygonCorners) {
        const transformed = this.applyTransform(corner, room.transform);
        points.push(transformed.x, transformed.y);
      }

      // Create room polygon
      const polygon = new Konva.Line({
        points: points,
        fill: this.ROOM_FILL_COLOR,
        stroke: this.ROOM_STROKE_COLOR,
        strokeWidth: this.ROOM_STROKE_WIDTH,
        closed: true,
        name: `room-${room.id}`,
      });
      
      // Add polygon first (so it appears behind label)
      this.roomsGroup.add(polygon);

      // Add label if available
      if (room.label && room.label !== 'unidentified') {
        const center = this.calculatePolygonCenter(points);
        
        // Calculate area and perimeter
        const areaPixels = this.calculatePolygonArea(points);
        const perimeterPixels = this.calculatePolygonPerimeter(points);
        const areaText = this.formatArea(areaPixels);
        const perimeterText = this.formatPerimeter(perimeterPixels);
        
        // Create multi-line label text
        const labelText = `${room.label}\n${'Area: ' + areaText}\n${'Perimeter: ' + perimeterText}`;
        
        const label = new Konva.Text({
          x: center.x,
          y: center.y,
          text: labelText,
          fontSize: 12,
          fontFamily: 'Arial',
          fill: '#2c3e50',
          align: 'center',
          verticalAlign: 'middle',
          listening: false, // Don't interfere with mouse events
          name: `room-label-${room.id}`,
          lineHeight: 1.4, // Spacing between lines
          scaleX: -1, // Flip Y to match coordinate system
        });
        
        // Center the label
        label.offsetX(label.width() / 2);
        label.offsetY(label.height() / 2);
        label.rotation(this.globalRotation);
        // Add label after polygon (so it appears on top)
        this.roomsGroup.add(label);
      }
    }
  }

  /**
   * Calculate center of a polygon
   */
  private calculatePolygonCenter(points: number[]): Point2D {
    let sumX = 0;
    let sumY = 0;
    const numPoints = points.length / 2;

    for (let i = 0; i < points.length; i += 2) {
      sumX += points[i];
      sumY += points[i + 1];
    }

    return {
      x: sumX / numPoints,
      y: sumY / numPoints,
    };
  }

  /**
   * Calculate area of a polygon using Shoelace formula
   * @param points - Flat array of coordinates [x1, y1, x2, y2, ...]
   * @returns Area in square pixels
   */
  private calculatePolygonArea(points: number[]): number {
    if (points.length < 6) return 0; // Need at least 3 points (6 values)

    let area = 0;
    const numPoints = points.length / 2;

    for (let i = 0; i < numPoints; i++) {
      const j = (i + 1) % numPoints;
      const x1 = points[i * 2];
      const y1 = points[i * 2 + 1];
      const x2 = points[j * 2];
      const y2 = points[j * 2 + 1];
      area += x1 * y2;
      area -= x2 * y1;
    }

    return Math.abs(area) / 2;
  }

  /**
   * Calculate perimeter of a polygon
   * @param points - Flat array of coordinates [x1, y1, x2, y2, ...]
   * @returns Perimeter in pixels
   */
  private calculatePolygonPerimeter(points: number[]): number {
    if (points.length < 6) return 0; // Need at least 3 points (6 values)

    let perimeter = 0;
    const numPoints = points.length / 2;

    for (let i = 0; i < numPoints; i++) {
      const j = (i + 1) % numPoints;
      const x1 = points[i * 2];
      const y1 = points[i * 2 + 1];
      const x2 = points[j * 2];
      const y2 = points[j * 2 + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      perimeter += Math.sqrt(dx * dx + dy * dy);
    }

    return perimeter;
  }

  /**
   * Format area in square meters
   */
  private formatArea(areaPixels: number): string {
    // Convert from pixels to meters (1 pixel = 0.01m because 1m = 100px)
    const areaSquareMeters = areaPixels / (METERS_TO_PIXELS * METERS_TO_PIXELS);
    return `${areaSquareMeters.toFixed(2)} m²`;
  }

  /**
   * Format perimeter in meters
   */
  private formatPerimeter(perimeterPixels: number): string {
    // Convert from pixels to meters (1 pixel = 0.01m because 1m = 100px)
    const perimeterMeters = perimeterPixels / METERS_TO_PIXELS;
    return `${perimeterMeters.toFixed(2)} m`;
  }

  /**
   * Render all walls
   */
  private renderWalls(): void {
    if (!this.data || !this.wallsGroup) return;

    for (const wall of this.data.walls) {
      const [width, height] = wall.dimensions;

      // Define wall corners in local space
      const halfWidth = width / 2;
      const corners = [
        [-halfWidth, 0, 0],
        [halfWidth, 0, 0],
      ];

      // Transform corners to world space
      const start = this.applyTransform(corners[0], wall.transform);
      const end = this.applyTransform(corners[1], wall.transform);

      // Create wall line
      const line = new Konva.Line({
        points: [start.x, start.y, end.x, end.y],
        stroke: this.WALL_COLOR,
        strokeWidth: this.WALL_THICKNESS,
        lineCap: 'square',
        lineJoin: 'miter',
        name: `wall-${wall.id}`,
      });

      this.wallsGroup.add(line);
    }
  }

  /**
   * Render all facilities (door, opening, window) with icons
   */
  private async renderFacilities(): Promise<void> {
    if (!this.data?.facilities || !this.facilityGroup) return;

    const renderPromises = this.data.facilities.map(async (facility) => {
      try {
        // Load icon image and SVG data
        const iconData = await this.loadIcon(facility.element_master_id);
        const image = iconData.image;
        const svgData = iconData.svgData;

        // Get position from transform matrix (position is at indices 12, 13, 14)
        const facilityPosition = {
          x: facility.transform[12] * METERS_TO_PIXELS,
          y: -facility.transform[14] * METERS_TO_PIXELS, // Flip Z to Y for 2D
        };

        // Get dimensions
        const [width, height] = facility.dimensions;
        const facilityWidth = width * METERS_TO_PIXELS;
        const facilityHeight = this.FACILITY_HEIGHT;

        // Compute rotation angle from transform matrix
        const rotationRad = Math.atan2(
          facility.transform[2],
          facility.transform[0]
        );
        const rotationDeg = (rotationRad * 180) / Math.PI;
        if (this.facilityRotation === 0) {
          this.facilityRotation = rotationDeg;
        }
        // Create a group for the facility (rect + image)
        // facilityPosition is the center of the item, so group is positioned at center
        const facilityGroup = new Konva.Group({
          x: facilityPosition.x,
          y: facilityPosition.y,
          rotation: -rotationDeg, // Apply rotation (negative because we flipped X axis)
          name: `facility-group-${facility.item_type}-${facility.id}`,
          id: facility.id,
          draggable: true,
        });

        // Create Konva Rect centered at (0, 0) in the group
        // Since facilityPosition is the center, rect should be offset by half its dimensions
        const facilityRect = new Konva.Rect({
          x: -facilityWidth / 2,
          y: -facilityHeight / 2,
          width: facilityWidth,
          height: facilityHeight,
          stroke: '#000000',
          strokeWidth: 1,
          fill: 'rgba(255, 255, 255, 1)',
          name: `facility-rect-${facility.id}`,
        });
        facilityGroup.add(facilityRect);

        // Calculate icon position and size based on main_rect
        let iconX = 0;
        let iconY = 0;
        let iconWidth = facilityWidth;
        let iconHeight = facilityHeight;

        if (svgData?.mainRect) {
          const mainRect = svgData.mainRect;
          const viewBox = svgData.viewBox;

          // Calculate scale to make main_rect match facility dimensions
          const scaleX = facilityWidth / mainRect.width;
          const scaleY = facilityHeight / mainRect.height;
          const scale = Math.min(scaleX, scaleY); // Use min to maintain aspect ratio

          // Icon size based on viewBox scaled
          iconWidth = viewBox.width * scale;
          iconHeight = viewBox.height * scale;

          // Calculate center of main_rect in SVG coordinates
          const mainRectCenterX = mainRect.x + mainRect.width / 2;
          const mainRectCenterY = mainRect.y + mainRect.height / 2;

          // Calculate main_rect center position relative to viewBox origin
          const mainRectCenterXInViewBox = mainRectCenterX - viewBox.x;
          const mainRectCenterYInViewBox = mainRectCenterY - viewBox.y;

          // Offset icon so that main_rect center aligns with facility rect center (both at 0,0 in group)
          // main_rect center in scaled coordinates: (mainRectCenterXInViewBox * scale, mainRectCenterYInViewBox * scale)
          // To place it at (0, 0), icon top-left should be at: (-mainRectCenterXInViewBox * scale, -mainRectCenterYInViewBox * scale)
          iconX = -mainRectCenterXInViewBox * scale;
          iconY = -mainRectCenterYInViewBox * scale;
        } else {
          // Fallback: center the icon if no main_rect found
          iconX = -iconWidth / 2;
          iconY = -iconHeight / 2;
        }

        // Create Konva Image
        const konvaImage = new Konva.Image({
          x: iconX,
          y: iconY,
          image: image,
          width: iconWidth,
          height: iconHeight,
          name: `facility-${facility.item_type}-${facility.id}`,
        });

        // Add tooltip on hover
        konvaImage.on('mouseenter', () => {
          document.body.style.cursor = 'pointer';
          this.stage!.container().title = `${facility.item_type} (ID: ${facility.id})`;
        });

        konvaImage.on('mouseleave', () => {
          document.body.style.cursor = 'default';
          this.stage!.container().title = '';
        });

        facilityGroup.add(konvaImage);
        this.facilityGroup?.add(facilityGroup);

        // Setup event handlers for interaction
        this.setupFacilityEventHandlers(facilityGroup, facility);
      } catch (error) {
        console.error(
          `Failed to load icon for facility ${facility.id}:`,
          error
        );
      }
    });

    await Promise.all(renderPromises);
    this.mainLayer?.batchDraw();
  }

  /**
   * Parse SVG text to extract main_rect information
   */
  private parseSVG(svgText: string): SVGData | null {
    try {
      const parser = new DOMParser();
      const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');

      const svgEl = svgDoc.documentElement;

      // Parse viewBox
      const viewBoxStr = svgEl.getAttribute('viewBox');
      let viewBox = { x: 0, y: 0, width: 0, height: 0 };

      if (viewBoxStr) {
        const viewBoxParts = viewBoxStr.split(/\s+/).map(Number);
        if (viewBoxParts.length >= 4) {
          viewBox = {
            x: viewBoxParts[0],
            y: viewBoxParts[1],
            width: viewBoxParts[2],
            height: viewBoxParts[3],
          };
        }
      } else {
        // Fallback to width/height attributes
        const width = parseFloat(svgEl.getAttribute('width') || '0');
        const height = parseFloat(svgEl.getAttribute('height') || '0');
        viewBox = { x: 0, y: 0, width, height };
      }

      // Find main_rect element
      const mainRectEl = svgDoc.getElementById('main_rect');
      let mainRect: SVGMainRectData | null = null;

      if (mainRectEl) {
        const rectX = mainRectEl.getAttribute('x');
        const rectY = mainRectEl.getAttribute('y');
        const rectWidth = mainRectEl.getAttribute('width');
        const rectHeight = mainRectEl.getAttribute('height');

        mainRect = {
          x: rectX ? parseFloat(rectX) : 0,
          y: rectY ? parseFloat(rectY) : 0,
          width: rectWidth ? parseFloat(rectWidth) : 0,
          height: rectHeight ? parseFloat(rectHeight) : 0,
        };
      }

      return {
        viewBox,
        mainRect,
      };
    } catch (error) {
      console.error(`Failed to parse SVG:`, error);
      return null;
    }
  }

  /**
   * Load icon image and parse SVG to extract main_rect
   */
  private async loadIcon(elementMaster: number): Promise<IconData> {
    // Check cache first
    if (
      this.imageCache.has(elementMaster) &&
      this.svgDataCache.has(elementMaster)
    ) {
      return {
        image: this.imageCache.get(elementMaster)!,
        svgData: this.svgDataCache.get(elementMaster)!,
      };
    }

    const svgUrl = `${ICON_BASE_URL}/${elementMaster}.svg`;

    // First, fetch SVG text to parse main_rect
    let svgData: SVGData | null = null;
    try {
      const svgResponse = await fetch(svgUrl);
      if (svgResponse.ok) {
        const svgText = await svgResponse.text();
        svgData = this.parseSVG(svgText);
        this.svgDataCache.set(elementMaster, svgData);
      }
    } catch (error) {
      console.warn(`Failed to fetch SVG text for ${elementMaster}:`, error);
    }

    // Then load the image
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';

      image.onload = () => {
        this.imageCache.set(elementMaster, image);
        resolve({
          image,
          svgData: svgData || null,
        });
      };

      image.onerror = () => {
        reject(new Error(`Failed to load icon: ${elementMaster}`));
      };

      image.src = svgUrl;
    });
  }

  /**
   * Center the view to show all content
   */
  private centerView(): void {
    if (!this.stage || !this.mainLayer) return;

    const clientRect = this.mainLayer.getClientRect();

    if (clientRect.width === 0 || clientRect.height === 0) return;

    const stageWidth = this.stage.width();
    const stageHeight = this.stage.height();

    // Calculate scale to fit content
    const scaleX = stageWidth / (clientRect.width * 1.2);
    const scaleY = stageHeight / (clientRect.height * 1.2);
    const scale = Math.min(scaleX, scaleY, 1);

    this.stage.scale({ x: scale, y: scale });

    // Center position
    const offsetX =
      (stageWidth - clientRect.width * scale) / 2 - clientRect.x * scale;
    const offsetY =
      (stageHeight - clientRect.height * scale) / 2 - clientRect.y * scale;

    this.stage.position({ x: offsetX, y: offsetY });
    this.stage.batchDraw();
  }

  /**
   * Render origin markers for debugging coordinate systems
   * Red dot: 2D canvas origin (0, 0)
   */
  private renderOriginMarkers(): void {
    if (!this.originMarkersGroup) return;

    // Clear existing markers
    this.originMarkersGroup.destroyChildren();

    // Red marker - 2D canvas origin (0, 0)
    const origin2D = new Konva.Circle({
      x: 0,
      y: 0,
      radius: this.ORIGIN_MARKER_RADIUS,
      fill: this.ORIGIN_2D_COLOR,
      stroke: '#c0392b',
      strokeWidth: 2,
      name: 'origin-2d',
    });

    // Add label for 2D origin
    const label2D = new Konva.Text({
      x: 12,
      y: -8,
      text: '2D Origin (0,0)',
      fontSize: 12,
      fontFamily: 'Arial',
      fill: this.ORIGIN_2D_COLOR,
      fontStyle: 'bold',
    });

    this.originMarkersGroup.add(origin2D);
    this.originMarkersGroup.add(label2D);
  }

  /**
   * Setup event handlers for facility interaction
   */
  private setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityItem
  ): void {
    // Click handler - show transformer
    facilityGroup.on('click tap', (e) => {
      e.cancelBubble = true;
      this.selectFacility(facility.id);
    });

    // Drag handlers
    facilityGroup.on('dragstart', (e) => this.handleFacilityDragStart(e, facility));
    facilityGroup.on('dragmove', (e) => this.handleFacilityDragMove(e, facility));
    facilityGroup.on('dragend', (e) => this.handleFacilityDragEnd(e, facility));
  }

  /**
   * Select a facility and show transformer
   */
  private selectFacility(facilityId: string): void {
    // Deselect previous
    if (this.selectedFacilityId === facilityId) {
      this.deselectFacility();
      return;
    }

    this.deselectFacility();
    this.selectedFacilityId = facilityId;

    const facilityGroup = this.facilityGroup?.findOne(`#${facilityId}`) as Konva.Group;
    if (!facilityGroup) return;

    // Create transformer
    this.transformer = new Konva.Transformer({
      nodes: [facilityGroup],

      // X-axis resize only (door length)
      enabledAnchors: ['middle-left', 'middle-right'],

      // Rotation constraints
      rotateEnabled: true,
      rotationSnaps: this.ROTATION_ANGLES,
      rotationSnapTolerance: 5, // degrees

      // Appearance
      borderDash: [3, 3],
      borderStroke: '#0066ff',
      anchorStroke: '#0066ff',
      anchorFill: '#ffffff',
      anchorSize: 8,

      // Disable Y-axis resize
      keepRatio: false,
      centeredScaling: false,
      flipEnabled: false,
    });

    // Handle transform end for rotation snapping
    this.transformer.on('transformend', () => {
      this.handleTransformEnd(facilityGroup);
    });

    this.mainLayer?.add(this.transformer);
    this.transformer.moveToTop();
    this.mainLayer?.batchDraw();
  }

  /**
   * Deselect current facility and remove transformer
   */
  private deselectFacility(): void {
    this.selectedFacilityId = null;

    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
      this.mainLayer?.batchDraw();
    }
  }

  /**
   * Handle drag start - store initial position
   */
  private handleFacilityDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityItem
  ): void {
    const group = e.target as Konva.Group;
    group.setAttr('dragStartPos', { x: group.x(), y: group.y() });
  }

  /**
   * Handle drag move - apply grid and wall snapping
   */
  private handleFacilityDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityItem
  ): void {
    const group = e.target as Konva.Group;
    // // Get current position in local coordinates
    let currentX = group.x();
    let currentY = group.y();

    // // PRIORITY 1: Check wall snapping (20cm threshold)
    const wallSnapPoint = this.findNearestWallSnapPoint(currentX, currentY);

    if (wallSnapPoint) {
      // Wall snap takes priority
      group.position({ x: wallSnapPoint.x, y: wallSnapPoint.y });
      group.rotation(-wallSnapPoint.rotation);
    } else {
      // PRIORITY 2: Apply grid snapping (1/8 grid cell)
      if (this.snapManager) {
        const snapped = this.snapManager.snapToGrid({ x: currentX, y: currentY });
        group.position({ x: snapped.x, y: snapped.y });
      }
    }

    this.mainLayer?.batchDraw();
  }

  /**
   * Handle drag end - finalize position
   */
  private handleFacilityDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityItem
  ): void {
    const group = e.target as Konva.Group;

    // Update facility data with new position only
    facility.transform[12] = group.x() / METERS_TO_PIXELS; // Convert back to meters
    facility.transform[14] = -group.y() / METERS_TO_PIXELS; // Invert Y, convert to meters

  }

  /**
   * Find nearest wall snap point within threshold
   * Returns snap position and rotation to match wall direction
   */
  private findNearestWallSnapPoint(
    pointX: number,
    pointY: number
  ): { x: number; y: number; rotation: number } | null {
    if (!this.data?.walls || this.data.walls.length === 0) {
      return null;
    }

    let minDistance = this.SNAP_THRESHOLD; // 20 pixels (20cm)
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    // Iterate through all walls
    for (const wall of this.data.walls) {
      // Extract wall line segment endpoints
      const [width] = wall.dimensions;
      const halfWidth = width / 2;

      // Wall corners in local space
      const corners = [
        [-halfWidth, 0, 0],
        [halfWidth, 0, 0],
      ];

      // Transform to world space using applyTransform
      const start = this.applyTransform(corners[0], wall.transform);
      const end = this.applyTransform(corners[1], wall.transform);

      // Calculate distance from point to wall line segment
      const result = MathUtils.pointToLineSegmentDistance(
        pointX,
        pointY,
        start.x,
        start.y,
        end.x,
        end.y
      );

      if (result.distance < minDistance) {
        minDistance = result.distance;

        // Calculate wall direction angle
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const wallAngle = Math.atan2(dy, dx) * (180 / Math.PI);

        snapPoint = {
          x: result.point.x,
          y: result.point.y,
          rotation: -wallAngle, // Negative to match coordinate system
        };
      }
    }

    return snapPoint;
  }

  /**
   * Handle transform end - snap rotation to fixed angles and update transform matrix
   */
  private handleTransformEnd(facilityGroup: Konva.Group): void {
    const currentRotation = facilityGroup.rotation();

    // Find nearest rotation angle
    let nearestAngle = this.ROTATION_ANGLES[0];
    let minDiff = Math.abs(currentRotation - nearestAngle);

    for (const angle of this.ROTATION_ANGLES) {
      const diff = Math.abs(currentRotation - angle);
      if (diff < minDiff) {
        minDiff = diff;
        nearestAngle = angle;
      }
    }

    // Snap to nearest angle
    console.log('facilityGroup', facilityGroup.rotation());
    console.log('nearestAngle', nearestAngle);
    // facilityGroup.rotation(facilityGroup.rotation());

    // Update facility data with snapped rotation
    const facilityId = facilityGroup.id();
    const facility = this.data?.facilities?.find((f) => f.id === facilityId);
    if (facility) {
      // Update transform matrix rotation
      // Since we render with rotation: -rotationDeg, we need to store the negative
      const rotationRad = (-nearestAngle * Math.PI) / 180;
      facility.transform[0] = Math.cos(rotationRad);
      facility.transform[2] = Math.sin(rotationRad);
      facility.transform[8] = Math.sin(rotationRad);
      facility.transform[10] = Math.cos(rotationRad);

      console.log(`Facility ${facility.id} rotation snapped to: ${nearestAngle}°`);
    }

    this.mainLayer?.batchDraw();
  }

  /**
   * Reset zoom to fit all content
   */
  public resetZoom(): void {
    this.centerView();
  }

  /**
   * Destroy the viewer and cleanup
   */
  public destroy(): void {
    this.stage?.destroy();
    this.stage = null;
    this.mainLayer = null;
    this.wallsGroup = null;
    this.roomsGroup = null;
    this.facilityGroup = null;
    this.gridGroup = null;
    this.originMarkersGroup = null;
    this.data = null;
    this.imageCache.clear();
    this.svgDataCache.clear();
  }
}
