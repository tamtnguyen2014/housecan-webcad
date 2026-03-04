/**
 * Utility functions for polygon offset calculations
 */

export interface Point {
  x: number;
  y: number;
}

/**
 * Calculate the offset polygon by expanding/contracting by given distance
 * Uses simple perpendicular offset method for each edge.
 * If gableOffset is provided, it applies 'offset' to the two longest edges (eaves)
 * and 'gableOffset' to the other edges (gables).
 */
export function offsetPolygon(
  points: Point[],
  offset: number,
  gableOffset?: number
): Point[] {
  if (points.length < 3) return points;

  const offsetPoints: Point[] = [];
  const n = points.length;

  // Determine which edges are "long" vs "short" to apply eave vs gable offsets
  let edgeLengths: { index: number; length: number }[] = [];
  for (let i = 0; i < n; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const len = Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
    edgeLengths.push({ index: i, length: len });
  }

  // Find the two longest edges (typically the eaves for a rectangular gable roof)
  edgeLengths.sort((a, b) => b.length - a.length);
  const longestEdgeIndices = new Set(
    edgeLengths.slice(0, 2).map((e) => e.index)
  );

  for (let i = 0; i < n; i++) {
    const prevIdx = (i - 1 + n) % n;
    const currIdx = i;
    const nextIdx = (i + 1) % n;

    const prev = points[prevIdx];
    const curr = points[currIdx];
    const next = points[nextIdx];

    // Edge 1 comes INTO curr, Edge 2 goes OUT of curr
    const edge1Idx = prevIdx;
    const edge2Idx = currIdx;

    const edge1Offset =
      gableOffset !== undefined && !longestEdgeIndices.has(edge1Idx)
        ? gableOffset
        : offset;
    const edge2Offset =
      gableOffset !== undefined && !longestEdgeIndices.has(edge2Idx)
        ? gableOffset
        : offset;

    // Calculate edge vectors
    const edge1 = { x: curr.x - prev.x, y: curr.y - prev.y };
    const edge2 = { x: next.x - curr.x, y: next.y - curr.y };

    // Calculate perpendicular vectors (rotated 90 degrees counterclockwise for outward offset)
    const perp1 = { x: -edge1.y, y: edge1.x };
    const perp2 = { x: -edge2.y, y: edge2.x };

    // Normalize perpendicular vectors
    const len1 = Math.sqrt(perp1.x * perp1.x + perp1.y * perp1.y);
    const len2 = Math.sqrt(perp2.x * perp2.x + perp2.y * perp2.y);

    const norm1 = { x: perp1.x / len1, y: perp1.y / len1 };
    const norm2 = { x: perp2.x / len2, y: perp2.y / len2 };

    // Offset the lines containing the two edges
    const p1Offset = {
      x: curr.x + norm1.x * edge1Offset,
      y: curr.y + norm1.y * edge1Offset,
    };
    const p2Offset = {
      x: curr.x + norm2.x * edge2Offset,
      y: curr.y + norm2.y * edge2Offset,
    };

    // Find the intersection of the two offset lines to get the new corner point
    // Line 1: p1Offset + t1 * edge1 -> x: p1Offset.x + t1 * edge1.x, y: p1Offset.y + t1 * edge1.y
    // Line 2: p2Offset + t2 * edge2 -> x: p2Offset.x + t2 * edge2.x, y: p2Offset.y + t2 * edge2.y
    // Solving for Intersection
    const denom = edge1.x * edge2.y - edge1.y * edge2.x;

    if (Math.abs(denom) < 0.0001) {
      // Edges are parallel or colinear (shouldn't happen for a valid corner, but fallback to simple average)
      const avgNormal = {
        x: (norm1.x + norm2.x) / 2,
        y: (norm1.y + norm2.y) / 2,
      };
      const avgLen = Math.sqrt(
        avgNormal.x * avgNormal.x + avgNormal.y * avgNormal.y
      );
      const finalNormal = { x: avgNormal.x / avgLen, y: avgNormal.y / avgLen };
      const avgOffset = (edge1Offset + edge2Offset) / 2;

      offsetPoints.push({
        x: curr.x + finalNormal.x * avgOffset,
        y: curr.y + finalNormal.y * avgOffset,
      });
    } else {
      const dx = p2Offset.x - p1Offset.x;
      const dy = p2Offset.y - p1Offset.y;
      const t1 = (dx * edge2.y - dy * edge2.x) / denom;

      offsetPoints.push({
        x: p1Offset.x + t1 * edge1.x,
        y: p1Offset.y + t1 * edge1.y,
      });
    }
  }

  return offsetPoints;
}

/**
 * Convert polygon points to flat array format for Konva.Line
 */
export function pointsToFlatArray(points: Point[]): number[] {
  return points.flatMap((p) => [p.x, p.y]);
}
