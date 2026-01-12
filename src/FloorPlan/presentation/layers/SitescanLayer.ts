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

/**
 * Configuration for SitescanLayer
 */
export interface SitescanLayerConfig {
    /** The parent Konva.Group to add areas to (typically floorPlanGroup) */
    parentGroup: Konva.Group;
    visible?: boolean;
    zIndex?: number;
    groundExpandFactor?: number;
    scale?: number;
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
    private roomScanOrientations: any[] = [];

    // Rotation config - increased from 20 to 45 to allow proper alignment
    private readonly maxDeltaRotationDeg: number = 45;
    private readonly snapDeltaToZeroDeg: number = 0.75;

    // Scale factor for the sitescan layer
    private scaleFactor: number = 1;

    // Visibility tracking by area type
    private areaTypeVisibility: Map<string, boolean> = new Map();

    /**
     * Create a new SitescanLayer
     */
    constructor(config: SitescanLayerConfig) {
        this.parentGroup = config.parentGroup;
        this.isVisible = config.visible ?? true;
        this.groundExpandFactor = config.groundExpandFactor ?? 1.25;

        // Create dedicated group for sitescan areas
        this.sitescanGroup = new Konva.Group({
            name: 'sitescanGroup',
            visible: this.isVisible,
            listening: false,
        });

        // Add to parent group
        this.parentGroup.add(this.sitescanGroup);

        // Set z-index
        if (config.zIndex !== undefined) {
            this.sitescanGroup.zIndex(config.zIndex);
        }

        console.log('[SitescanLayer] Initialized');
    }

    /**
     * Load area scan data
     */
    public loadData(data: AreaScanData): void {
        this.areaScanData = data;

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
            this.loadData(data);
        } catch (error) {
            console.error('[SitescanLayer] Failed to load data from URL:', error);
            throw error;
        }
    }
    public async loadRoomScanOrientationsFromUrl(url: string): Promise<void> {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            const data = await response.json();
            this.roomScanOrientations = data.roomScanOrientations || data;
            console.log('[SitescanLayer] Loaded roomScanOrientations:', this.roomScanOrientations.length, 'items');
        } catch (error) {
            console.error('[SitescanLayer] Failed to load room scan orientations from URL:', error);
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
     * Calculate the best rotation to snap polygon edges to 90-degree axes.
     * This method finds the rotation angle that makes the longest edges 
     * align with horizontal or vertical axes (0°, 90°, 180°, 270°).
     */
    private calculateSnapTo90DegRotation(baseRotationDeg: number = 0): number | null {
        const points2D = this.getTargetPoints2D(baseRotationDeg);
        if (!points2D || points2D.length < 3) return null;

        // Collect all edge angles weighted by length
        const edgeInfo: { angle: number; length: number }[] = [];

        for (let i = 0; i < points2D.length; i++) {
            const p1 = points2D[i];
            const p2 = points2D[(i + 1) % points2D.length];
            if (!p1 || !p2) continue;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const length = Math.sqrt(dx * dx + dy * dy);

            if (length > 0.2) { // Ignore very short edges
                // Get angle in degrees [0, 360)
                let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
                while (angle < 0) angle += 360;
                while (angle >= 360) angle -= 360;
                edgeInfo.push({ angle, length });
            }
        }

        if (edgeInfo.length === 0) return null;

        // Find the deviation from nearest 90-degree axis for each edge
        // weighted by edge length, then find the most common deviation
        let totalWeight = 0;
        let weightedDeviationSumSin = 0;
        let weightedDeviationSumCos = 0;

        for (const { angle, length } of edgeInfo) {
            // Normalize angle to [0, 90) since we care about alignment with any axis
            let normalizedAngle = angle % 90;

            // Convert to deviation from nearest axis (range: -45 to 45)
            if (normalizedAngle > 45) {
                normalizedAngle = normalizedAngle - 90;
            }

            // Use circular mean to average the deviations
            const devRad = (normalizedAngle * Math.PI) / 180;
            weightedDeviationSumSin += Math.sin(devRad * 2) * length; // *2 for 90° symmetry
            weightedDeviationSumCos += Math.cos(devRad * 2) * length;
            totalWeight += length;
        }

        if (totalWeight === 0) return null;

        // Calculate the weighted average deviation
        const avgDeviationRad = Math.atan2(weightedDeviationSumSin, weightedDeviationSumCos) / 2;
        const avgDeviationDeg = (avgDeviationRad * 180) / Math.PI;

        // Return the negative deviation to snap to 90° axes
        return -avgDeviationDeg;
    }

    /**
     * Get area anchor point for pivot
     */
    private getAreaAnchor(): { x: number; y: number } | null {
        if (!this.areaScanData?.areas || !Array.isArray(this.areaScanData.areas)) {
            return null;
        }

        let area = this.areaScanData.areas.find((a) => a.areaType === 'room');
        if (!area) {
            area = this.areaScanData.areas.find((a) => a.areaType === 'ground');
        }

        if (!area) return null;

        if (
            area.centerPoint &&
            area.centerPoint.x !== undefined &&
            area.centerPoint.z !== undefined
        ) {
            return {
                x: area.centerPoint.x,
                y: -area.centerPoint.z,
            };
        }

        if (!area.points || area.points.length < 3) {
            return null;
        }

        let cx = 0;
        let cy = 0;
        let count = 0;

        for (const point of area.points) {
            if (point.x !== undefined && point.z !== undefined) {
                cx += point.x;
                cy += -point.z;
                count++;
            }
        }

        if (count === 0) return null;

        return { x: cx / count, y: cy / count };
    }

    /**
     * Set scale factor for the sitescan layer
     * @param scale Scale factor (1 = no scale, 2 = double size, etc.)
     */
    public setScale(scale: number): void {
        this.scaleFactor = scale;
        this.sitescanGroup.scaleX(scale);
        this.sitescanGroup.scaleY(scale);
        const layer = this.sitescanGroup.getLayer();
        if (layer) {
            layer.batchDraw();
        }
        console.log('[SitescanLayer] Scale set to:', scale);
    }

    /**
     * Get current scale factor
     */
    public getScale(): number {
        return this.scaleFactor;
    }

    /**
     * Render areas
     * @param floorCenter Optional floor center point to align area with
     * @param roomScanHeading Optional heading from room scan
     * @param scale Optional scale factor (default: 1)
     */
    public render(
        floorCenter?: { x: number; y: number },
        roomScanHeading?: number,
        scale?: number,
    ): void {
        if (!this.areaScanData) {
            console.warn('[SitescanLayer] No data to render');
            return;
        }
        this.clear();

        // Apply scale if provided
        if (scale !== undefined && scale !== null) {
            this.scaleFactor = scale;
        }

        // Reset group transform
        this.sitescanGroup.scaleX(this.scaleFactor);
        this.sitescanGroup.scaleY(this.scaleFactor);
        this.sitescanGroup.rotation(0);
        this.sitescanGroup.offset({ x: 0, y: 0 });
        this.sitescanGroup.position({ x: 0, y: 0 });

        let rotationNeeded = 0;
        const areaScanHeading = this.areaScanData?.orientation?.heading ?? 0;

        let baseRotation = 0;

        if (roomScanHeading !== undefined && roomScanHeading !== null) {
            baseRotation = normalizeDegrees(roomScanHeading - areaScanHeading);
            console.log('[SitescanLayer] baseRotation = roomScanHeading - areaScanHeading =', roomScanHeading, '-', areaScanHeading, '=', baseRotation);
        } else if (Math.abs(areaScanHeading) > 0.01) {
            baseRotation = normalizeDegrees(-areaScanHeading);
            console.log('[SitescanLayer] baseRotation = -areaScanHeading =', baseRotation);
        }
        const deltaByOBB = this.calculateRotationUsingOBB(baseRotation);
        const deltaByDominant = this.calculateDominantAngleFromEdges(baseRotation);
        const deltaBySnapTo90 = this.calculateSnapTo90DegRotation(baseRotation);

        let deltaRotationRaw = 0;
        if (deltaBySnapTo90 !== null && deltaBySnapTo90 !== undefined) {
            deltaRotationRaw = deltaBySnapTo90;
        } else if (deltaByDominant !== null && deltaByDominant !== undefined) {
            deltaRotationRaw = deltaByDominant;
        } else if (deltaByOBB !== null && deltaByOBB !== undefined) {
            deltaRotationRaw = deltaByOBB;
        }

        let deltaRotation = clamp(
            deltaRotationRaw,
            -this.maxDeltaRotationDeg,
            this.maxDeltaRotationDeg
        );

        if (Math.abs(deltaRotation) < this.snapDeltaToZeroDeg) {
            deltaRotation = 0;
        }
        rotationNeeded = normalizeDegrees(baseRotation + deltaRotation);
        // Apply pivot and rotation
        const areaAnchor = this.getAreaAnchor();
        const targetCenter = floorCenter || { x: 0, y: 0 };

        if (areaAnchor) {
            this.sitescanGroup.offset({ x: areaAnchor.x, y: areaAnchor.y });
            this.sitescanGroup.position({ x: targetCenter.x, y: targetCenter.y });
            this.sitescanGroup.rotation(rotationNeeded);
        } else if (Math.abs(rotationNeeded) > 0.01) {
            this.sitescanGroup.rotation(rotationNeeded);
        }

        // Render areas (only ground type)
        if (this.areaScanData.areas && Array.isArray(this.areaScanData.areas)) {
            const parentGroup = new Konva.Group({ name: 'areaScanParentGroup' });
            parentGroup.position({ x: 0, y: 0 });

            // Render ground areas only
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
                        rotationNeeded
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
        rotationNeeded: number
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

        // Expand ground polygon
        if (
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
        const fillColor = isGround
            ? 'rgba(34, 197, 94, 0.3)'
            : 'rgba(59, 130, 246, 0.3)';
        const strokeColor = isGround ? '#2aad6c' : '#3b82f6';

        // Create polygon
        const polygon = new Konva.Line({
            points: flatPoints,
            closed: true,
            fill: fillColor,
            listening: true,
            name: `area-${areaType}-${index}`,
            stroke: isGround ? strokeColor : undefined,
            strokeWidth: isGround ? 0.06 : undefined,
        });

        areaGroup.add(polygon);

        // Add area label
        // if (this.showAreaLabels) {
        //   const { x: centerX, y: centerY } = getPolygonCentroid(flatPoints);
        //   const label = new Konva.Text({
        //     x: centerX,
        //     y: centerY,
        //     text: `${area.area?.toFixed(1) || 'N/A'} m²`,
        //     fill: '#1f2937',
        //     fontSize: 0.5,
        //     backgroundColor: 'rgba(255, 255, 255, 0.8)',
        //     padding: 1,
        //     listening: false,
        //     scaleY: -1,
        //     rotation: -rotationNeeded,
        //   });
        //   label.offsetX(label.width() / 2);
        //   label.offsetY(label.height() / 2);
        //   areaGroup.add(label);
        // }

        // Add edge labels
        const pts: Point2D[] = [];
        for (let i = 0; i < flatPoints.length; i += 2) {
            pts.push({ x: flatPoints[i], y: flatPoints[i + 1] });
        }

        const n = pts.length;
        for (let i = 0; i < n; i++) {
            const p1 = pts[i];
            const p2 = pts[(i + 1) % n];

            if (!p1 || !p2) continue;

            const len = distance2D(p1, p2);
            const mid = midpoint2D(p1, p2);

            const edgeLabel = new Konva.Text({
                x: mid.x,
                y: mid.y,
                text: len.toFixed(2) + ' mm',
                fontSize: 0.25,
                fill: '#111827',
                padding: 0.3,
                backgroundColor: 'rgba(255,255,255,0.85)',
                listening: false,
                scaleY: -1,
                rotation: -rotationNeeded,
            });

            edgeLabel.offsetX(edgeLabel.width() / 2);
            edgeLabel.offsetY(edgeLabel.height() / 2);

            areaGroup.add(edgeLabel);
        }

        return areaGroup;
    }

    /**
     * Clear all rendered areas
     */
    public clear(): void {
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
