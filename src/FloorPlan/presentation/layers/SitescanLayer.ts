import Konva from 'konva';
import { AreaScanData } from '../../types/AreaScanData';
import {
  clamp,
  getPolygonCentroid,
  normalizeDegrees,
  rotatePoints2D,
  calculateObbDeltaRotation,
  calculateDominantDeltaRotationFromEdges,
  distance2D,
  midpoint2D,
  Point2D,
} from '../helpers/SiteScanHelper';
import { MathUtils } from '../../../Optiframe/Utils/MathUtils';

/**
 * Configuration for SitescanLayer
 */
export interface SitescanLayerConfig {
  parentGroup: Konva.Group;
  visible?: boolean;
  zIndex?: number;
  groundExpandFactor?: number;
  roomScanData?: any;
  eventBus?: any;
}

/**
 * SitescanLayer
 *
 * A layer class to manage and render area scan polygons on Konva Stage.
 * Uses same rendering logic as AreaRenderer but in a layer pattern.
 */
export class SitescanLayer {
  private parentGroup: Konva.Group;
  private sitescanGroup: Konva.Group;
  private areaScanData: AreaScanData | null = null;
  private isVisible: boolean;
  private groundExpandFactor: number;
  private roomScanData?: any;
  private roomScanOrientations: any[] = [];
  private eventBus: any;

  // Rotation config - same as AreaRenderer
  private readonly maxDeltaRotationDeg: number = 20; // clamp delta to avoid over-rotation
  private readonly snapDeltaToZeroDeg: number = 0.75; // if |delta| < threshold => set to 0

  // Stores the actual rotation applied to the rendered area (in degrees)
  private appliedRotation: number = 0;

  // Store references to edge labels for scale updates on zoom
  private edgeLabels: Konva.Text[] = [];

  // Base font size for edge labels (in model units before any scaling)
  private readonly baseFontSize: number = 0.16;

  // Offset distance for edge labels (perpendicular to edge, in model units)
  private readonly labelOffset: number = 0.15;

  // Visibility tracking by area type
  private areaTypeVisibility: Map<string, boolean> = new Map();
  private areNodesVisible: boolean = false;

  /**
   * Create a new SitescanLayer
   */
  constructor(config: SitescanLayerConfig) {
    this.parentGroup = config.parentGroup;
    this.isVisible = config.visible ?? true;
    this.groundExpandFactor = config.groundExpandFactor ?? 1.25;
    this.roomScanData = config.roomScanData;
    this.eventBus = config.eventBus;

    // Create dedicated group for sitescan areas
    this.sitescanGroup = new Konva.Group({
      name: 'sitescanGroup',
      visible: this.isVisible,
      listening: true, // Enable listening for interactions
    });

    // Add to parent group
    this.parentGroup.add(this.sitescanGroup);

    // Set z-index
    if (config.zIndex !== undefined) {
      this.sitescanGroup.zIndex(config.zIndex);
    } else {
      this.sitescanGroup.moveToBottom();
    }

    // Setup drag events
    this.setupDragEvents();

    console.log('[SitescanLayer] Initialized');
  }

  /**
   * Setup drag events for the layer
   */
  private setupDragEvents(): void {
    // [ADD] Prevent drawing points when clicking to drag
    // Move cancelBubble to the group level so children don't block the group's drag start
    this.sitescanGroup.on('mousedown', (e) => {
      if (this.sitescanGroup.draggable()) {
        console.log(
          '[SitescanLayer] Group mousedown - blocking bubble to stage'
        );
        e.cancelBubble = true;
      }
    });

    this.sitescanGroup.on('dragstart', () => {
      console.log('[SitescanLayer] Drag start');
      if (this.eventBus) {
        this.eventBus.emit('sitescan-drag-start');
      }
    });

    this.sitescanGroup.on('dragend', () => {
      const pos = this.sitescanGroup.position();
      console.log('[SitescanLayer] Drag end at:', pos);

      // If we want to persist this, we might need to update the data
      // but for now just emiting the event
      if (this.eventBus) {
        this.eventBus.emit('sitescan-dragged', {
          position: pos,
        });
      }
    });
  }

  /**
   * Set the layer draggable
   */
  public setDraggable(enabled: boolean): void {
    this.sitescanGroup.draggable(enabled);
    // Explicitly set cursor on the group's children or use stage cursor
    const stage = this.sitescanGroup.getStage();
    if (stage) {
      stage.container().style.cursor = enabled ? 'move' : 'default';
    }

    // Also toggle nodes visibility when draggable is enabled for manual areas
    this.setNodesVisible(enabled);
  }

  /**
   * Set nodes visibility
   */
  public setNodesVisible(visible: boolean): void {
    this.areNodesVisible = visible;
    const nodes = this.sitescanGroup.find('.sitescan-node');
    nodes.forEach((node) => {
      node.visible(visible);
      node.listening(visible);
    });
    this.sitescanGroup.getLayer()?.batchDraw();
  }

  /**
   * Load area scan data
   */
  public loadData(data: AreaScanData): void {
    this.areaScanData = data;
    console.log('[SitescanLayer] Loading data:', data);
    // Initialize visibility for all area types
    if (data.areas && Array.isArray(data.areas)) {
      const areaTypes = new Set(data.areas.map((a) => a.areaType));
      areaTypes.forEach((type) => {
        if (!this.areaTypeVisibility.has(type)) {
          this.areaTypeVisibility.set(type, true);
        }
      });
    }

    console.log(`[SitescanLayer] Loaded ${data.areas?.length ?? 0} areas`);
  }

  /**
   * Load area scan data from URL
   */
  public async loadDataFromUrl(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      console.log('[SitescanLayer] Loaded data from URL:', data);

      if (Array.isArray(data)) {
        // Tìm item có type là 'site_scan' trong mảng
        const sitescanItem = data.find(
          (item: any) => item.type === 'site_scan'
        );
        if (sitescanItem && sitescanItem.annotation) {
          // Load dữ liệu chính
          this.loadData(sitescanItem.annotation);

          // Nếu có thông tin orientations bên trong thì load luôn
          if (sitescanItem.annotation.roomScanOrientations) {
            this.loadRoomScanOrientations(
              sitescanItem.annotation.roomScanOrientations
            );
          }
        } else {
          console.error('[SitescanLayer] No sitescan item found in data array');
        }
      } else {
        // Nếu không phải mảng, load như cũ
        this.loadData(data);
      }
    } catch (error) {
      console.error('[SitescanLayer] Failed to load data from URL:', error);
      throw error;
    }
  }
  public loadRoomScanOrientations(data: any[]): void {
    this.roomScanOrientations = data;
    console.log(
      '[SitescanLayer] Loaded roomScanOrientations:',
      this.roomScanOrientations.length,
      'items'
    );
  }
  public async loadRoomScanOrientationsFromUrl(url: string): Promise<void> {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      this.roomScanOrientations = data.roomScanOrientations || data;
      console.log(
        '[SitescanLayer] Loaded roomScanOrientations:',
        this.roomScanOrientations.length,
        'items'
      );
    } catch (error) {
      console.error(
        '[SitescanLayer] Failed to load room scan orientations from URL:',
        error
      );
      throw error;
    }
  }

  /**
   * Get heading from roomScanOrientations (first entry)
   * @returns heading in degrees or null if not available
   */
  public getRoomScanHeading(): number | null {
    if (!this.roomScanOrientations || this.roomScanOrientations.length === 0) {
      return null;
    }
    const firstOrientation = this.roomScanOrientations[0];
    const heading = firstOrientation?.orientation?.heading;
    if (typeof heading === 'number') {
      console.log('[SitescanLayer] getRoomScanHeading:', heading);
      return heading;
    }
    return null;
  }

  /**
   * Heading (degrees) from area scan data
   */
  public getAreaScanHeading(): number | null {
    const h = this.areaScanData?.orientation?.heading;
    return typeof h === 'number' ? h : null;
  }

  /**
   * Pick target polygon for orientation inference
   */
  private getTargetAreaForOrientation(): {
    points?: any[];
    area?: number;
    areaType?: string;
  } | null {
    if (!this.areaScanData?.areas || !Array.isArray(this.areaScanData.areas)) {
      return null;
    }

    const groundAreas = this.areaScanData.areas.filter(
      (a) => a.areaType === 'ground'
    );
    if (groundAreas.length > 0) {
      return groundAreas.reduce((largest, current) => {
        const currentArea = current.area || 0;
        const largestArea = largest?.area || 0;
        return currentArea > largestArea ? current : largest;
      }, groundAreas[0] as any);
    }

    const roomArea = this.areaScanData.areas.find((a) => a.areaType === 'room');
    return (roomArea as any) ?? null;
  }

  /**
   * Convert 3D points to 2D (x, y=-z)
   */
  private getTargetPoints2D(baseRotationDeg: number = 0): Point2D[] | null {
    const targetArea = this.getTargetAreaForOrientation();
    if (!targetArea?.points || targetArea.points.length < 3) return null;

    const raw: Point2D[] = targetArea.points
      .filter((p: any) => p?.x !== undefined && p?.z !== undefined)
      .map((p: any) => ({ x: p.x, y: -p.z }));

    if (raw.length < 3) return null;
    return rotatePoints2D(raw, baseRotationDeg);
  }

  /**
   * Calculate rotation using OBB method
   */
  private calculateRotationUsingOBB(
    baseRotationDeg: number = 0
  ): number | null {
    const points2D = this.getTargetPoints2D(baseRotationDeg);
    return calculateObbDeltaRotation(points2D ?? []);
  }

  /**
   * Calculate dominant angle from edges
   */
  private calculateDominantAngleFromEdges(
    baseRotationDeg: number = 0
  ): number | null {
    const points2D = this.getTargetPoints2D(baseRotationDeg);
    return calculateDominantDeltaRotationFromEdges(points2D ?? []);
  }

  /**
   * Get area anchor point for pivot - use room area centerPoint
   */
  private getAreaAnchor(): { x: number; y: number } | null {
    if (!this.areaScanData?.areas || !Array.isArray(this.areaScanData.areas)) {
      return null;
    }

    // Priority: use room area's centerPoint as anchor
    const roomArea = this.areaScanData.areas.find((a) => a.areaType === 'room');

    if (
      roomArea?.centerPoint &&
      roomArea.centerPoint.x !== undefined &&
      roomArea.centerPoint.z !== undefined
    ) {
      return {
        x: roomArea.centerPoint.x,
        y: -roomArea.centerPoint.z, // Convert z to y (flip)
      };
    }

    // Fallback: use first ground area's centerPoint
    const groundArea = this.areaScanData.areas.find(
      (a) => a.areaType === 'ground'
    );

    if (
      groundArea?.centerPoint &&
      groundArea.centerPoint.x !== undefined &&
      groundArea.centerPoint.z !== undefined
    ) {
      return {
        x: groundArea.centerPoint.x,
        y: -groundArea.centerPoint.z,
      };
    }

    return null;
  }

  /**
   * Render areas
   * @param floorCenter Optional floor center point to align area with
   * @param roomCount Number of rooms in the floor plan (affects rotation strategy)
   */
  private getFloorCenter() {
    const rooms = this.roomScanData;

    let floorCenter: { x: number; y: number } | undefined;
    if (rooms.length > 0) {
      let minX = Infinity,
        minY = Infinity;
      let maxX = -Infinity,
        maxY = -Infinity;

      rooms.forEach((room: any) => {
        // Apply transform matrix to get world coordinates
        const worldPolygon = MathUtils.applyTransform(
          room.polygon,
          room.transform
        );

        worldPolygon.forEach((p: any) => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      });

      if (minX !== Infinity) {
        floorCenter = {
          x: (minX + maxX) / 2,
          y: (minY + maxY) / 2,
        };
      }
    }

    return floorCenter;
  }

  public render(roomCount: number = 1): void {
    if (!this.areaScanData) {
      console.warn('[SitescanLayer] No data to render');
      return;
    }
    this.clear();

    this.sitescanGroup.scaleX(1);
    this.sitescanGroup.scaleY(1);
    this.sitescanGroup.rotation(0);
    this.sitescanGroup.offset({ x: 0, y: 0 });
    this.sitescanGroup.position({ x: 0, y: 0 });

    // Step 1: Calculate baseRotation from headings
    // ONLY use heading-based rotation when there's exactly 1 room
    // When multiple rooms exist, they're already aligned by globalCorrectionMatrix
    // so we only need delta rotation to square up the polygon
    const roomScanHeading = this.getRoomScanHeading();
    const areaScanHeading = this.getAreaScanHeading();

    let baseRotation = 0;
    const useHeadingRotation = roomCount === 1;

    if (
      useHeadingRotation &&
      roomScanHeading !== null &&
      areaScanHeading !== null
    ) {
      // Calculate the difference in headings
      // This rotation will align the area scan's north with the room scan's north
      baseRotation = roomScanHeading - areaScanHeading;
      // Normalize to -180 to 180
      baseRotation = normalizeDegrees(baseRotation);
    }

    // Step 2: Calculate delta rotation to make polygon axis-aligned (square up)
    // Pass baseRotation so the calculation considers the heading difference
    const deltaByOBB = this.calculateRotationUsingOBB(baseRotation);
    const deltaByDominant = this.calculateDominantAngleFromEdges(baseRotation);

    let deltaRotation = 0;
    if (deltaByDominant !== null && deltaByDominant !== undefined) {
      deltaRotation = deltaByDominant;
    } else if (deltaByOBB !== null && deltaByOBB !== undefined) {
      deltaRotation = deltaByOBB;
    }

    // Snap small rotations to 0
    if (Math.abs(deltaRotation) < this.snapDeltaToZeroDeg) {
      deltaRotation = 0;
    }

    // Step 3: Total rotation = baseRotation (from headings) + deltaRotation (to square up)
    // [ADD] Skip alignment for manual drawings
    const isManualData = this.areaScanData.isManual;
    let rotationNeeded = baseRotation + deltaRotation;
    if (isManualData) {
      rotationNeeded = 0;
    }

    // Store the applied rotation for compass synchronization
    this.appliedRotation = rotationNeeded;

    // Apply rotation and position
    const areaAnchor = this.getAreaAnchor();

    if (areaAnchor && !isManualData) {
      // Set pivot to area center
      this.sitescanGroup.offset({ x: areaAnchor.x, y: areaAnchor.y });

      // Position: if floorCenter provided, move to it; otherwise stay at original position
      const targetPosition = this.getFloorCenter() || {
        x: areaAnchor.x,
        y: areaAnchor.y,
      };
      this.sitescanGroup.position({ x: targetPosition.x, y: targetPosition.y });
      this.sitescanGroup.rotation(rotationNeeded);
    } else if (Math.abs(rotationNeeded) > 0.01) {
      this.sitescanGroup.rotation(rotationNeeded);
    }

    // Render areas
    if (this.areaScanData.areas && Array.isArray(this.areaScanData.areas)) {
      // Clear previous labels
      this.edgeLabels = [];

      const parentGroup = new Konva.Group({ name: 'areaScanParentGroup' });
      parentGroup.position({ x: 0, y: 0 });

      // Render ground areas
      const groundAreas = this.areaScanData.areas.filter(
        (area) => area.areaType === 'ground'
      );

      groundAreas.forEach((area, index) => {
        if (
          area.points &&
          Array.isArray(area.points) &&
          area.points.length >= 3
        ) {
          const areaGroup = this.renderAreaPolygon(
            area,
            index,
            'ground',
            rotationNeeded,
            !!(area.isManual || isManualData)
          );
          if (areaGroup) {
            parentGroup.add(areaGroup);
          }
        }
      });

      this.sitescanGroup.add(parentGroup);
    }

    // Batch draw
    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }

    console.log('[SitescanLayer] Rendered');
  }

  /**
   * Render a single area polygon with labels
   */
  private renderAreaPolygon(
    area: any,
    index: number,
    areaType: 'ground' | 'room',
    rotationNeeded: number,
    isManual: boolean = false
  ): Konva.Group | null {
    const areaGroup = new Konva.Group({
      name: `area-${areaType}-group-${index}`,
      visible: this.areaTypeVisibility.get(areaType) ?? true,
    });

    // Convert 3D to 2D
    const flatPoints = area.points
      .map((point: any) => {
        if (point.x === undefined || point.z === undefined) {
          return [0, 0];
        }
        return [point.x, -point.z];
      })
      .flat();

    // Expand ground polygon - SKIP IF MANUAL
    if (
      !isManual &&
      areaType === 'ground' &&
      this.groundExpandFactor !== 1 &&
      flatPoints.length >= 6
    ) {
      const n = flatPoints.length / 2;
      const { x: cx, y: cy } = getPolygonCentroid(flatPoints);

      for (let i = 0; i < n; i++) {
        const x = flatPoints[i * 2];
        const y = flatPoints[i * 2 + 1];
        flatPoints[i * 2] = cx + (x - cx) * this.groundExpandFactor;
        flatPoints[i * 2 + 1] = cy + (y - cy) * this.groundExpandFactor;
      }
    }

    // Style based on area type
    const isGround = areaType === 'ground';
    const strokeColor = isGround ? '#2aad6c' : '#2a51ad';

    // Create polygon
    const polygon = new Konva.Line({
      points: flatPoints,
      closed: true,
      listening: true,
      name: `area-${areaType}-${index}`,
      stroke: strokeColor,
      strokeWidth: isGround ? 0.06 : 0.03,
    });

    // [ADD] Hover effect for draggable state
    polygon.on('mouseenter', () => {
      if (this.sitescanGroup.draggable()) {
        const stage = this.sitescanGroup.getStage();
        if (stage) stage.container().style.cursor = 'move';
      }
    });

    polygon.on('mouseleave', () => {
      if (this.sitescanGroup.draggable()) {
        const stage = this.sitescanGroup.getStage();
        if (stage) stage.container().style.cursor = 'crosshair';
      }
    });

    areaGroup.add(polygon);

    // [MOD] Always render nodes for ground areas to allow manipulation
    if (isGround) {
      this.renderNodes(areaGroup, area, index, flatPoints);
    }

    // Add edge labels
    const pts: Point2D[] = [];
    for (let i = 0; i < flatPoints.length; i += 2) {
      pts.push({ x: flatPoints[i], y: flatPoints[i + 1] });
    }

    const n = pts.length;
    const { x: cx, y: cy } = getPolygonCentroid(flatPoints);

    for (let i = 0; i < n; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];

      if (!p1 || !p2) continue;

      // length (milimet)
      const len = distance2D(p1, p2);

      // midpoint
      const mid = midpoint2D(p1, p2);

      // angle of edge
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

      // Calculate perpendicular normal
      const edgeLen = Math.sqrt(dx * dx + dy * dy);
      if (edgeLen < 0.0001) continue;

      let nx = -dy / edgeLen;
      let ny = dx / edgeLen;

      // Vector from mid to centroid
      const toCenterX = cx - mid.x;
      const toCenterY = cy - mid.y;
      const dotProduct = nx * toCenterX + ny * toCenterY;

      if (areaType === 'ground') {
        // For ground, labels outside. If dot > 0, normal points towards center, so flip it
        if (dotProduct > 0) {
          nx = -nx;
          ny = -ny;
        }
      } else {
        // For room, labels inside. If dot < 0, normal points away from center, so flip it
        if (dotProduct < 0) {
          nx = -nx;
          ny = -ny;
        }
      }

      const labelX = mid.x + nx * this.labelOffset;
      const labelY = mid.y + ny * this.labelOffset;

      // Normalize screen angle to keep text readable
      let screenAngle = angleDeg + rotationNeeded;
      while (screenAngle > 90) screenAngle -= 180;
      while (screenAngle < -90) screenAngle += 180;

      const labelRotation = screenAngle - rotationNeeded;

      const edgeLabel = new Konva.Text({
        x: labelX,
        y: labelY,
        text: len.toFixed(0) + ' mm',
        fontSize: this.baseFontSize,
        fill: '#111827',
        padding: 0.3,
        backgroundColor: 'rgba(255,255,255,0.85)',
        listening: false,
        name: `edge-label-${i}`,
        scaleY: -1,
        rotation: labelRotation,
      });

      edgeLabel.offsetX(edgeLabel.width() / 2);
      edgeLabel.offsetY(edgeLabel.height() / 2);

      // Store reference for scale updates
      this.edgeLabels.push(edgeLabel);
      areaGroup.add(edgeLabel);
    }

    return areaGroup;
  }

  /**
   * Clear all rendered areas
   */
  public clear(): void {
    this.edgeLabels = [];
    this.sitescanGroup.destroyChildren();
    console.log('[SitescanLayer] Cleared');
  }

  /**
   * Show the layer
   */
  public show(): void {
    this.isVisible = true;
    this.sitescanGroup.visible(true);
    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Hide the layer
   */
  public hide(): void {
    this.isVisible = false;
    this.sitescanGroup.visible(false);
    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Show areas by type
   */
  public showByAreaType(areaType: string): void {
    this.areaTypeVisibility.set(areaType, true);

    this.sitescanGroup.find(`Group`).forEach((node) => {
      if (node.name().includes(`area-${areaType}-group`)) {
        node.visible(true);
      }
    });

    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Hide areas by type
   */
  public hideByAreaType(areaType: string): void {
    this.areaTypeVisibility.set(areaType, false);

    this.sitescanGroup.find(`Group`).forEach((node) => {
      if (node.name().includes(`area-${areaType}-group`)) {
        node.visible(false);
      }
    });

    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }

  /**
   * Clear all areas
   */
  public clearAreas(): void {
    if (this.areaScanData) {
      this.areaScanData.areas = [];
    }

    this.clear();

    const layer = this.sitescanGroup.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  }
  /**
   * Add a new area manually
   */
  public addArea(area: AreaScanData['areas'][0]): void {
    if (!this.areaScanData) {
      this.areaScanData = { areas: [] };
    }
    (this.areaScanData as any).isManual = true;
    this.areaScanData.areas.push(area);

    if (!this.areaTypeVisibility.has(area.areaType)) {
      this.areaTypeVisibility.set(area.areaType, true);
    }
    console.log(`[SitescanLayer] Added new area of type ${area.areaType}`);
  }

  /**
   * Update entire data set
   */
  public updateData(data: AreaScanData): void {
    this.loadData(data);
    this.render();
  }

  /**
   * Get visibility state
   */
  public getVisibility(): boolean {
    return this.isVisible;
  }

  /**
   * Get unique area types
   */
  public getAreaTypes(): string[] {
    if (!this.areaScanData?.areas) return [];
    return [...new Set(this.areaScanData.areas.map((a) => a.areaType))];
  }

  /**
   * Get the Konva group
   */
  /**
   * Render nodes for manual area manipulation
   */
  private renderNodes(
    parentGroup: Konva.Group,
    area: any,
    areaIndex: number,
    visualPoints: number[]
  ): void {
    if (!area.points || !Array.isArray(area.points)) return;

    const numPoints = visualPoints.length / 2;
    for (let pointIndex = 0; pointIndex < numPoints; pointIndex++) {
      const point = area.points[pointIndex];
      const vx = visualPoints[pointIndex * 2];
      const vy = visualPoints[pointIndex * 2 + 1];

      const nodeSize = 0.12; // ~12cm nodes
      const node = new Konva.Rect({
        x: vx,
        y: vy,
        width: nodeSize,
        height: nodeSize,
        offsetX: nodeSize / 2,
        offsetY: nodeSize / 2,
        fill: '#ffffff',
        stroke: '#3b82f6', // blue-500
        strokeWidth: 0.02,
        draggable: true,
        name: `sitescan-node-${areaIndex}-${pointIndex} sitescan-node`,
        id: `sitescan-node-${areaIndex}-${pointIndex}`,
        visible: this.areNodesVisible,
        listening: this.areNodesVisible,
        dragBoundFunc: (pos) => {
          // If we had snap logic, we could apply it here
          return pos;
        },
      });

      node.on('mouseenter', () => {
        const stage = node.getStage();
        if (stage) stage.container().style.cursor = 'pointer';
        node.fill('#3b82f6');
        node.getLayer()?.batchDraw();
      });

      node.on('mouseleave', () => {
        const stage = node.getStage();
        if (stage && this.sitescanGroup.draggable()) {
          stage.container().style.cursor = 'move';
        } else if (stage) {
          stage.container().style.cursor = 'default';
        }
        node.fill('#ffffff');
        node.getLayer()?.batchDraw();
      });

      node.on('dragmove', (e) => {
        // Prevent group dragging while dragging a node
        e.cancelBubble = true;

        const newX = node.x();
        const newY = node.y();

        // Update point data (3D format)
        point.x = newX;
        point.z = -newY;

        // Once dragged, mark area as manual so expansion logic is skipped in next render
        area.isManual = true;

        // Update polygon visual
        const polygon = parentGroup.findOne('Line') as Konva.Line;
        if (polygon) {
          const linePoints = polygon.points();
          linePoints[pointIndex * 2] = newX;
          linePoints[pointIndex * 2 + 1] = newY;
          polygon.points(linePoints);
        }

        // [ADD] Update edge labels
        const numPoints = area.points.length;
        const affectedIndices = [
          (pointIndex - 1 + numPoints) % numPoints,
          pointIndex,
        ];

        affectedIndices.forEach((idx) => {
          const label = parentGroup.findOne(`.edge-label-${idx}`) as Konva.Text;
          if (label) {
            const pStart = area.points[idx];
            const pEnd = area.points[(idx + 1) % numPoints];
            const pt1 = { x: pStart.x, y: -pStart.z };
            const pt2 = { x: pEnd.x, y: -pEnd.z };

            const len = distance2D(pt1, pt2);
            const mid = midpoint2D(pt1, pt2);

            label.position(mid);
            label.text(len.toFixed());

            // Recenter after text update
            label.offsetX(label.width() / 2);
            label.offsetY(label.height() / 2);
          }
        });

        // Emit event for real-time updates if needed
        if (this.eventBus) {
          this.eventBus.emit('sitescan-node-dragged', {
            areaIndex,
            pointIndex,
            newPosition: { x: newX, y: -newY },
            points: area.points,
          });
        }
      });

      node.on('dragend', () => {
        if (this.eventBus) {
          this.eventBus.emit('sitescan-updated', this.areaScanData);
        }
      });

      parentGroup.add(node);
    }
  }

  /**
   * Get the rotation (degrees) that was applied to the rendered area.
   */
  public getAppliedRotation(): number {
    return this.appliedRotation;
  }

  /**
   * Update label scales to maintain constant visual size when zooming.
   */
  public updateLabelsScale(stageScale: number): void {
    if (this.edgeLabels.length === 0) return;

    const inverseStageScale = 1 / stageScale;

    for (const label of this.edgeLabels) {
      label.scaleX(inverseStageScale);
      label.scaleY(-inverseStageScale);
      label.fontSize(this.baseFontSize);
      label.offsetX(label.width() / 2);
      label.offsetY(label.height() / 2);
    }
  }

  public getRoomScanOrientations(): any[] {
    return this.roomScanOrientations;
  }
  public getGroup(): Konva.Group {
    return this.sitescanGroup;
  }

  /**
   * Get raw data
   */
  public getData(): AreaScanData | null {
    return this.areaScanData;
  }

  /**
   * Destroy the layer
   */
  public destroy(): void {
    this.clear();
    this.sitescanGroup.destroy();
    this.areaScanData = null;
    this.areaTypeVisibility.clear();
    console.log('[SitescanLayer] Destroyed');
  }
}
