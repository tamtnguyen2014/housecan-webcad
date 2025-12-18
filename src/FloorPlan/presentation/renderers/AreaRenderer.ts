import Konva from 'konva';
import type { AreaScanData } from '../../types/AreaScanData';
import {
  clamp,
  getPolygonCentroid,
  getRoomAreas,
  getRoomAreasTotal,
  getRoomAreasInfo,
  normalizeDegrees,
  rotatePoints2D,
  calculateObbDeltaRotation,
  calculateDominantDeltaRotationFromEdges,
} from '../helpers/Common';

export class AreaRenderer {
  private group: Konva.Group;
  private areaScanData: AreaScanData | null;
  // Delta tuning (makes the result look more "vuông vắn" and stable)
  private readonly maxDeltaRotationDeg: number = 20; // clamp delta to avoid over-rotation due to noisy polygons
  private readonly snapDeltaToZeroDeg: number = 0.75; // if |delta| < threshold => set to 0

  constructor(areaScanData: AreaScanData | null, group: Konva.Group) {
    this.areaScanData = areaScanData;
    this.group = group;
  }

  /**
   * Heading (degrees) coming from area scan data (e.g. area_measurements*.json -> orientation.heading)
   */
  public getAreaScanHeading(): number | null {
    const h = this.areaScanData?.orientation?.heading;
    return typeof h === 'number' ? h : null;
  }

  /**
   * Pick target polygon for orientation inference:
   * - Prefer largest 'ground' by area (because we render/align the land boundary)
   * - Else first 'room'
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
   * Convert 3D points to 2D (x, y=-z) and optionally pre-rotate around origin by baseRotationDeg.
   */
  private getTargetPoints2D(
    baseRotationDeg: number = 0
  ): { x: number; y: number }[] | null {
    const targetArea = this.getTargetAreaForOrientation();
    if (!targetArea?.points || targetArea.points.length < 3) return null;

    const raw: { x: number; y: number }[] = targetArea.points
      .filter((p: any) => p?.x !== undefined && p?.z !== undefined)
      .map((p: any) => ({ x: p.x, y: -p.z }));

    if (raw.length < 3) return null;
    return rotatePoints2D(raw, baseRotationDeg);
  }

  /**
   * Calculate rotation using Oriented Bounding Box (OBB) method.
   * This finds the orientation that minimizes the bounding box area.
   * Returns the angle needed to make the polygon axis-aligned.
   */
  private calculateRotationUsingOBB(
    baseRotationDeg: number = 0
  ): number | null {
    const points2D = this.getTargetPoints2D(baseRotationDeg);
    const bestAngle = calculateObbDeltaRotation(points2D ?? []);
    if (bestAngle === null) return null;
    return bestAngle;
  }

  /**
   * Calculate dominant angle from polygon edges.
   * This finds the most common edge direction (weighted by edge length).
   * Returns deviation from nearest axis (-45° to 45°).
   */
  private calculateDominantAngleFromEdges(
    baseRotationDeg: number = 0
  ): number | null {
    const points2D = this.getTargetPoints2D(baseRotationDeg);
    const delta = calculateDominantDeltaRotationFromEdges(points2D ?? []);
    if (delta === null) return null;
    return delta;
  }

  /**
   * Get area anchor point (centroid of first "room" area, or "ground" if room not found) for pivot.
   * Prioritizes 'room' type and uses 'centerPoint' if available.
   */
  private getAreaAnchor(): { x: number; y: number } | null {
    if (!this.areaScanData?.areas || !Array.isArray(this.areaScanData.areas)) {
      return null;
    }

    // Prioritize 'room' area, then 'ground'
    let area = this.areaScanData.areas.find((a) => a.areaType === 'room');
    if (!area) {
      area = this.areaScanData.areas.find((a) => a.areaType === 'ground');
    }

    if (!area) return null;

    // Use centerPoint if available
    if (
      area.centerPoint &&
      area.centerPoint.x !== undefined &&
      area.centerPoint.z !== undefined
    ) {
      return {
        x: area.centerPoint.x,
        y: -area.centerPoint.z, // y = -z
      };
    }

    // Fallback: Calculate centroid from points
    if (!area.points || area.points.length < 3) {
      return null;
    }

    let cx = 0;
    let cy = 0;
    let count = 0;

    for (const point of area.points) {
      if (point.x !== undefined && point.z !== undefined) {
        cx += point.x;
        cy += -point.z; // y = -z
        count++;
      }
    }

    if (count === 0) return null;

    return { x: cx / count, y: cy / count };
  }

  public setData(areaScanData: AreaScanData | null): void {
    this.areaScanData = areaScanData;
  }

  /**
   * Render ground areas only (filter out floor areas)
   * Create Konva.Line polygons and display area in m²
   * @param floorCenter Optional floor center point to align area with. Defaults to (0,0).
   * @param roomScanHeading Optional heading from room scan to align area scan with room scan direction.
   * @param manualRotation Optional manual rotation override in degrees. If provided, skips automatic calculation.
   */
  public renderAreas(
    floorCenter?: { x: number; y: number },
    roomScanHeading?: number,
    manualRotation?: number
  ): void {
    if (!this.areaScanData || !this.group) return;

    this.group.destroyChildren();

    // Reset area scan group transform
    this.group.scaleX(1);
    this.group.scaleY(1);
    this.group.rotation(0);
    this.group.offset({ x: 0, y: 0 });
    this.group.position({ x: 0, y: 0 });

    // Calculate rotation to align area scan with room scan orientation
    // Room scan is already rendered perpendicular, area scan needs to match
    let rotationNeeded = 0;
    const areaScanHeading = this.areaScanData?.orientation?.heading ?? 0;

    // Check for manual rotation override first
    if (manualRotation !== undefined && manualRotation !== null) {
      rotationNeeded = manualRotation;
    } else {
      // Base rotation (đúng hướng) + delta correction (vuông vắn)
      let baseRotation = 0;
      if (roomScanHeading !== undefined && roomScanHeading !== null) {
        // Base: align theo heading giữa room scan và area scan
        baseRotation = normalizeDegrees(roomScanHeading - areaScanHeading);
      } else if (Math.abs(areaScanHeading) > 0.01) {
        // Base: fallback theo heading của area scan
        baseRotation = normalizeDegrees(-areaScanHeading);
      } else {
        baseRotation = 0;
      }

      // Delta: after applying baseRotation, compute correction to make polygon axis-aligned.
      // Prefer OBB (stable), fallback Dominant edges.
      const deltaByOBB = this.calculateRotationUsingOBB(baseRotation);
      const deltaByDominant =
        this.calculateDominantAngleFromEdges(baseRotation);
      // For rectilinear plans, dominant edges is often more stable than OBB.
      // Use dominant first (if available), otherwise fallback to OBB.
      let deltaRotationRaw = 0;
      if (deltaByDominant !== null && deltaByDominant !== undefined) {
        deltaRotationRaw = deltaByDominant;
      } else if (deltaByOBB !== null && deltaByOBB !== undefined) {
        deltaRotationRaw = deltaByOBB;
      }

      // Clamp delta to avoid weird corrections due to noisy/irregular polygons.
      let deltaRotation = clamp(
        deltaRotationRaw,
        -this.maxDeltaRotationDeg,
        this.maxDeltaRotationDeg
      );

      // Snap tiny deltas to 0 so it looks perfectly aligned.
      if (Math.abs(deltaRotation) < this.snapDeltaToZeroDeg) {
        deltaRotation = 0;
      }

      rotationNeeded = normalizeDegrees(baseRotation + deltaRotation);
    }

    // Get room center from area scan data (prioritizes 'room' type)
    const areaAnchor = this.getAreaAnchor();

    // Target position: floor center (defaults to origin 0,0)
    const targetCenter = floorCenter || { x: 0, y: 0 };

    if (areaAnchor) {
      // Set pivot point at the room center
      // This makes the room center the reference point for rotation and positioning
      this.group.offset({ x: areaAnchor.x, y: areaAnchor.y });

      // Move the pivot (room center) to align with floor center
      // This positions the area so that room center = floor center
      this.group.position({ x: targetCenter.x, y: targetCenter.y });

      // Apply rotation around the pivot point
      this.group.rotation(rotationNeeded);
    } else if (Math.abs(rotationNeeded) > 0.01) {
      // No anchor found, just rotate around origin
      this.group.rotation(rotationNeeded);
    }

    if (this.areaScanData.areas && Array.isArray(this.areaScanData.areas)) {
      // Create parent group for all ground areas
      const parentGroup = new Konva.Group({ name: 'areaScanParentGroup' });
      parentGroup.position({ x: 0, y: 0 });

      // Filter only ground areas
      const groundAreas = this.areaScanData.areas.filter(
        (area) => area.areaType === 'ground'
      );

      groundAreas.forEach((area, index) => {
        if (
          area.points &&
          Array.isArray(area.points) &&
          area.points.length >= 3
        ) {
          // Convert 3D coordinates to 2D top-down view
          // Rotation will be applied at floorPlanGroup level
          const flatPoints = area.points
            .map((point: any) => {
              if (point.x === undefined || point.z === undefined) {
                return [0, 0];
              }

              const x3d = point.x;
              const z3d = point.z;

              // Convert 3D coordinates to 2D top-down view (no rotation here)
              const x = x3d;
              // IMPORTANT: Use the same Y axis convention as WallRenderer (posY = -transform[14]).
              // Our top-down 2D Y points to -Z in 3D to avoid mirroring vs room scan.
              const y = -z3d;

              return [x, y];
            })
            .flat();

          // Expand ground polygon to better "wrap" the drawing (room scan).
          // This keeps the shape similar by scaling around its centroid.
          const groundExpandFactor: number = 1.25; // tweak if needed (1.0 = no expansion)
          if (groundExpandFactor !== 1 && flatPoints.length >= 6) {
            const n = flatPoints.length / 2;
            const { x: cx, y: cy } = getPolygonCentroid(flatPoints);

            for (let i = 0; i < n; i++) {
              const x = flatPoints[i * 2];
              const y = flatPoints[i * 2 + 1];
              flatPoints[i * 2] = cx + (x - cx) * groundExpandFactor;
              flatPoints[i * 2 + 1] = cy + (y - cy) * groundExpandFactor;
            }
          }

          // Create polygon line
          const polygon = new Konva.Line({
            points: flatPoints,
            closed: true,
            fill: 'rgba(59, 130, 246, 0.3)',
            listening: true,
            name: `area-ground-${index}`,
            originalData: area,
          });
          // Place label at polygon centroid so it sits on the polygon.
          const { x: centerX, y: centerY } = getPolygonCentroid(flatPoints);
          // if using label, uncomment the following code
          // const label = new Konva.Text({
          //   x: centerX,
          //   y: centerY,
          //   text: `${area.area?.toFixed(1) || 'N/A'} m²`,
          //   fill: '#1f2937',
          //   fontSize: 0.25,
          //   backgroundColor: 'rgba(255, 255, 255, 0.8)',
          //   padding: 1,
          //   listening: false,
          // });
          // Center the text on (centerX, centerY)
          // label.offsetX(label.width() / 2);
          // label.offsetY(label.height() / 2);

          parentGroup.add(polygon);
          // parentGroup.add(label);
        }
      });

      this.group.add(parentGroup);
    }
  }

  /**
   * Get room areas data (without rendering)
   * Returns array of room areas with their area values
   */
  public getRoomAreas() {
    return getRoomAreas(this.areaScanData);
  }

  /**
   * Get total area of all room areas
   * @returns Total area in m²
   */
  public getRoomAreasTotal(): number {
    return getRoomAreasTotal(this.areaScanData);
  }

  /**
   * Get detailed room areas information
   * @returns Object containing room areas array and total area
   */
  public getRoomAreasInfo() {
    return getRoomAreasInfo(this.areaScanData);
  }
}
