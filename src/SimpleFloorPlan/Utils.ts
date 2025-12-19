export type ArkitWorldPoint = { x: number; y?: number; z: number };
export function computeAreaYawDegFromReferenceEdge(
  points: readonly ArkitWorldPoint[]
): number | null {
  if (!points || points.length < 2) return null;
  const p1 = points[0];
  const p2 = points[1];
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

export function normalizeDegrees360(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  // JS % có thể âm, nên cần “đẩy lên” 1 vòng rồi % lại
  const r = ((deg % 360) + 360) % 360;
  // Edge-case do floating error: 360.0000000002 -> 0
  return r >= 360 ? 0 : r;
}
