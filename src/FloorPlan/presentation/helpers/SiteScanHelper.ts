import { AreaScanData } from '../../types/AreaScanData';
export interface RoomAreaInfo {
    area: number;
    areaType: string;
    centerPoint?: { x: number; y?: number; z: number };
}

export interface RoomAreasSummary {
    rooms: RoomAreaInfo[];
    totalArea: number;
    count: number;
}

export interface Point2D {
    x: number;
    y: number;
}

/**
 * Get room areas data from AreaScanData (without rendering)
 * @param areaScanData - Area scan data containing areas array
 * @returns Array of room areas with their area values
 */
export function getRoomAreas(
    areaScanData: AreaScanData | null
): RoomAreaInfo[] {
    if (
        !areaScanData ||
        !areaScanData.areas ||
        !Array.isArray(areaScanData.areas)
    ) {
        return [];
    }

    // Filter only room areas
    const roomAreas = areaScanData.areas.filter(
        (area) => area.areaType === 'room'
    );

    return roomAreas.map((area) => ({
        area: area.area || 0,
        areaType: area.areaType,
        centerPoint: area.centerPoint,
    }));
}

/**
 * Get total area of all room areas
 * @param areaScanData - Area scan data containing areas array
 * @returns Total area in m²
 */
export function getRoomAreasTotal(areaScanData: AreaScanData | null): number {
    const roomAreas = getRoomAreas(areaScanData);
    return roomAreas.reduce((total, room) => total + room.area, 0);
}

/**
 * Get detailed room areas information
 * @param areaScanData - Area scan data containing areas array
 * @returns Object containing room areas array, total area, and count
 */
export function getRoomAreasInfo(
    areaScanData: AreaScanData | null
): RoomAreasSummary {
    const rooms = getRoomAreas(areaScanData);
    return {
        rooms,
        totalArea: getRoomAreasTotal(areaScanData),
        count: rooms.length,
    };
}

/**
 * Get ground areas data from AreaScanData
 * @param areaScanData - Area scan data containing areas array
 * @returns Array of ground areas with their area values
 */
export function getGroundAreas(
    areaScanData: AreaScanData | null
): RoomAreaInfo[] {
    if (
        !areaScanData ||
        !areaScanData.areas ||
        !Array.isArray(areaScanData.areas)
    ) {
        return [];
    }

    // Filter only ground areas
    const groundAreas = areaScanData.areas.filter(
        (area) => area.areaType === 'ground'
    );

    return groundAreas.map((area) => ({
        area: area.area || 0,
        areaType: area.areaType,
        centerPoint: area.centerPoint,
    }));
}

/**
 * Get total area of all ground areas
 * @param areaScanData - Area scan data containing areas array
 * @returns Total area in m²
 */
export function getGroundAreasTotal(areaScanData: AreaScanData | null): number {
    const groundAreas = getGroundAreas(areaScanData);
    return groundAreas.reduce((total, ground) => total + ground.area, 0);
}

// ============================================================================
// Math helpers (used by renderers)
// ============================================================================

/**
 * Normalize angle to [-180, 180) range.
 */
export function normalizeDegrees(angle: number): number {
    let normalized = angle % 360;
    if (normalized > 180) normalized -= 360;
    if (normalized <= -180) normalized += 360;
    return normalized;
}

export function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

/**
 * Rotate points around origin by rotationDeg degrees.
 */
export function rotatePoints2D(
    points: Point2D[],
    rotationDeg: number
): Point2D[] {
    if (Math.abs(rotationDeg) < 1e-9) return points.slice();
    const rad = (rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return points.map((p) => ({
        x: p.x * cos - p.y * sin,
        y: p.x * sin + p.y * cos,
    }));
}

/**
 * Compute polygon centroid using the area-weighted (shoelace) formula.
 * Falls back to arithmetic mean if polygon area is near zero.
 * Input is flat points array [x0,y0,x1,y1,...].
 */
export function getPolygonCentroid(flatPoints: number[]): Point2D {
    const n = Math.floor(flatPoints.length / 2);
    if (n < 3) return { x: 0, y: 0 };

    let signedArea = 0;
    let cx = 0;
    let cy = 0;

    for (let i = 0; i < n; i++) {
        const x0 = flatPoints[i * 2] ?? 0;
        const y0 = flatPoints[i * 2 + 1] ?? 0;
        const j = (i + 1) % n;
        const x1 = flatPoints[j * 2] ?? 0;
        const y1 = flatPoints[j * 2 + 1] ?? 0;
        const a = x0 * y1 - x1 * y0;
        signedArea += a;
        cx += (x0 + x1) * a;
        cy += (y0 + y1) * a;
    }

    signedArea *= 0.5;
    if (Math.abs(signedArea) < 1e-9) {
        let mx = 0;
        let my = 0;
        for (let i = 0; i < n; i++) {
            mx += flatPoints[i * 2] ?? 0;
            my += flatPoints[i * 2 + 1] ?? 0;
        }
        return { x: mx / n, y: my / n };
    }

    const factor = 1 / (6 * signedArea);
    return { x: cx * factor, y: cy * factor };
}

export interface OBBRotationOptions {
    minAngleDeg?: number; // default -45
    maxAngleDeg?: number; // default 45
    stepDeg?: number; // default 0.25
}

/**
 * Compute delta rotation (degrees) that makes bounding box area minimal (OBB scan).
 * Returns the bestAngle (same sign as scan) to be added to baseRotation.
 */
export function calculateObbDeltaRotation(
    points2D: Point2D[],
    opts: OBBRotationOptions = {}
): number | null {
    if (!points2D || points2D.length < 3) return null;

    const minAngle = opts.minAngleDeg ?? -45;
    const maxAngle = opts.maxAngleDeg ?? 45;
    const step = opts.stepDeg ?? 0.25;

    let bestAngle = 0;
    let minArea = Infinity;

    for (let angle = minAngle; angle <= maxAngle; angle += step) {
        const rad = (angle * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (const p of points2D) {
            const rx = p.x * cos - p.y * sin;
            const ry = p.x * sin + p.y * cos;
            minX = Math.min(minX, rx);
            maxX = Math.max(maxX, rx);
            minY = Math.min(minY, ry);
            maxY = Math.max(maxY, ry);
        }

        const area = (maxX - minX) * (maxY - minY);
        if (area < minArea) {
            minArea = area;
            bestAngle = angle;
        }
    }

    return bestAngle;
}

export interface DominantEdgeOptions {
    minEdgeLength?: number; // default 0.2
    bucketStepDeg?: number; // default 0.5
}

/**
 * Compute delta rotation (degrees) based on dominant edge direction.
 * Returns delta to ADD to baseRotation to align polygon to nearest axis.
 */
export function calculateDominantDeltaRotationFromEdges(
    points2D: Point2D[],
    opts: DominantEdgeOptions = {}
): number | null {
    if (!points2D || points2D.length < 3) return null;

    const minEdgeLength = opts.minEdgeLength ?? 0.2;
    const bucketStep = opts.bucketStepDeg ?? 0.5;

    const angleCounts: Record<number, number> = {};
    let totalEdgeLength = 0;

    for (let i = 0; i < points2D.length; i++) {
        const p1 = points2D[i];
        const p2 = points2D[(i + 1) % points2D.length];
        if (!p1 || !p2) continue;
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const length = Math.sqrt(dx * dx + dy * dy);

        if (length > minEdgeLength) {
            totalEdgeLength += length;

            let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
            while (angle < 0) angle += 360;
            while (angle >= 360) angle -= 360;

            const nearestAxis = Math.round(angle / 90) * 90;
            let deviation = angle - nearestAxis;
            if (deviation > 45) deviation -= 90;
            if (deviation <= -45) deviation += 90;

            const bucket = Math.round(deviation / bucketStep) * bucketStep;
            angleCounts[bucket] = (angleCounts[bucket] || 0) + length;
        }
    }

    if (totalEdgeLength === 0) return null;

    let maxWeight = 0;
    let dominantDeviation = 0;
    for (const bucketStr in angleCounts) {
        const bucket = parseFloat(bucketStr);
        const weight = angleCounts[bucket] ?? 0;
        if (weight > maxWeight) {
            maxWeight = weight;
            dominantDeviation = bucket;
        }
    }

    if (maxWeight === 0) return null;
    return -dominantDeviation;
}

export type ArkitWorldPoint = { x: number; y?: number; z: number };

/**
 * Normalize góc theo độ về khoảng [0, 360).
 * Robust cho số âm / >360, và tránh trả về 360.
 */
export function normalizeDegrees360(deg: number): number {
    if (!Number.isFinite(deg)) return 0;
    // JS % có thể âm, nên cần “đẩy lên” 1 vòng rồi % lại
    const r = ((deg % 360) + 360) % 360;
    // Edge-case do floating error: 360.0000000002 -> 0
    return r >= 360 ? 0 : r;
}

/**
 * Tính yaw (độ) của AREA trong world-space dựa trên cạnh tham chiếu points[0] -> points[1].
 *
 * Lưu ý: Không dùng camera yaw, không dùng transform matrix, chỉ dùng hình học của polygon.
 */
export function computeAreaYawDegFromReferenceEdge(
    points: readonly ArkitWorldPoint[]
): number | null {
    if (!points || points.length < 2) return null;
    const p1 = points[0];
    const p2 = points[1];
    if (!p1 || !p2) return null;
    if (
        !p1 ||
        !p2 ||
        !Number.isFinite(p1.x) ||
        !Number.isFinite(p1.z) ||
        !Number.isFinite(p2.x) ||
        !Number.isFinite(p2.z)
    ) {
        return null;
    }

    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;

    // Tránh cạnh “độ dài 0” (dữ liệu lỗi/noise)
    if (!Number.isFinite(dx) || !Number.isFinite(dz) || (dx === 0 && dz === 0)) {
        return null;
    }

    // Requirement: yawRad = atan2(dx, dz)
    const yawRad = Math.atan2(dx, dz);
    const yawDeg = (yawRad * 180) / Math.PI;
    return normalizeDegrees360(yawDeg);
}

/**
 * Resolve heading chuẩn để đưa vào CompassHelper.setHeading():
 * - Trả về “hướng AREA so với north” (deg [0,360)).
 *
 * Example usage:
 *   const areaYawDeg = computeAreaYawDegFromReferenceEdge(areaPoints);
 *   const compassHeading = resolveCompassHeadingDeg(areaPoints, arkitNorthHeadingDeg);
 *   compass.setHeading(compassHeading);
 */
export function resolveCompassHeadingDeg(
    areaPoints: readonly ArkitWorldPoint[],
    arkitNorthHeadingDeg: number
): number | null {
    if (!Number.isFinite(arkitNorthHeadingDeg)) return null;

    const areaYawDeg = computeAreaYawDegFromReferenceEdge(areaPoints);
    if (areaYawDeg === null) return null;

    // Requirement: compassHeading = normalize(areaYawDeg - arkitNorthHeadingDeg)
    return normalizeDegrees360(areaYawDeg - arkitNorthHeadingDeg);
}

export function distance2D(
    a: { x: number; y: number },
    b: { x: number; y: number }
) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const meters = Math.sqrt(dx * dx + dy * dy);
    const mm = meters * 1000;
    return mm;
}

export function midpoint2D(
    a: { x: number; y: number },
    b: { x: number; y: number }
) {
    return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
    };
}
