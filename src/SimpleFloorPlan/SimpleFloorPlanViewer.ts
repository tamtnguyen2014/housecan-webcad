/**
 * Simple Floor Plan Viewer
 * A simplified version that only renders Walls and Rooms from JSON data
 */

import Konva from 'konva';
import * as THREE from 'three';
import { FloorPlanDataItem, SimpleFloorPlanData, WallItem, RoomItem, Point2D } from './types';

const METERS_TO_PIXELS = 100; // 1 meter = 100 pixels

export class SimpleFloorPlanViewer {
  private container: HTMLElement;
  private stage: Konva.Stage | null = null;
  private mainLayer: Konva.Layer | null = null;
  private wallsGroup: Konva.Group | null = null;
  private roomsGroup: Konva.Group | null = null;
  private originMarkersGroup: Konva.Group | null = null;
  private data: SimpleFloorPlanData | null = null;

  // Origin marker settings
  private readonly ORIGIN_MARKER_RADIUS = 8;
  private readonly ORIGIN_2D_COLOR = '#e74c3c'; // Red for 2D origin

  // Styling
  private readonly WALL_COLOR = '#000000';
  private readonly WALL_THICKNESS = 13;
  private readonly ROOM_FILL_COLOR = '#ecf0f1';
  private readonly ROOM_STROKE_COLOR = '#3498db';
  private readonly ROOM_STROKE_WIDTH = 1;

  constructor(container: HTMLElement) {
    this.container = container;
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

    // Create groups for walls, rooms, and origin markers
    this.wallsGroup = new Konva.Group({ name: 'walls' });
    this.roomsGroup = new Konva.Group({ name: 'rooms' });
    this.originMarkersGroup = new Konva.Group({ name: 'originMarkers' });
    this.wallsGroup.scale({ x: -1, y: 1 });
    this.roomsGroup.scale({ x: -1, y: 1 });

    // Add groups to layer (rooms first, then walls, then markers)
    this.mainLayer.add(this.roomsGroup);
    this.mainLayer.add(this.wallsGroup);
    this.mainLayer.add(this.originMarkersGroup);

    // Enable mouse wheel zoom
    this.setupZoom();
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
    });
  }

  /**
   * Load and parse JSON data
   */
  public async loadData(jsonData: FloorPlanDataItem[]): Promise<void> {
    this.data = this.parseData(jsonData);
    this.render();
  }

  /**
   * Parse raw JSON data into simplified Wall and Room data
   */
  private parseData(jsonData: FloorPlanDataItem[]): SimpleFloorPlanData {
    const walls: WallItem[] = [];
    const rooms: RoomItem[] = [];

    for (const item of jsonData) {
      const { annotation } = item;

      if (annotation.item_type === 'wall' && annotation.dimensions && annotation.transform) {
        walls.push({
          id: item.id.toString(),
          item_type: 'wall',
          transform: annotation.transform,
          dimensions: annotation.dimensions,
        });
      } else if (annotation.item_type === 'room' && annotation.polygonCorners && annotation.transform) {
        const label = annotation.sections?.[0]?.label || 'unidentified';
        rooms.push({
          id: item.id.toString(),
          item_type: 'room',
          transform: annotation.transform,
          polygonCorners: annotation.polygonCorners,
          label: label,
        });
      }
    }

    return { walls, rooms };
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
   * Render all walls, rooms, and counting objects
   */
  private render(): void {
    if (!this.data || !this.wallsGroup || !this.roomsGroup) return;

    // Clear existing shapes
    this.wallsGroup.destroyChildren();
    this.roomsGroup.destroyChildren();
    this.originMarkersGroup?.destroyChildren();

    // Render rooms first (so they appear behind walls)
    this.renderRooms();

    // Render walls
    this.renderWalls();

    // Render origin markers
    this.renderOriginMarkers();

    // Center the view
    this.centerView();

    this.mainLayer?.batchDraw();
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

      // Add label if available
      if (room.label && room.label !== 'unidentified') {
        const center = this.calculatePolygonCenter(points);
        const label = new Konva.Text({
          x: center.x,
          y: center.y,
          text: room.label,
          fontSize: 14,
          fontFamily: 'Arial',
          fill: '#2c3e50',
          align: 'center',
          verticalAlign: 'middle',
          offsetX: 0,
          offsetY: 7,
        });
        label.offsetX(label.width() / 2);
        this.roomsGroup.add(label);
      }

      this.roomsGroup.add(polygon);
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
    const offsetX = (stageWidth - clientRect.width * scale) / 2 - clientRect.x * scale;
    const offsetY = (stageHeight - clientRect.height * scale) / 2 - clientRect.y * scale;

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
    this.originMarkersGroup = null;
    this.data = null;
  }
}
