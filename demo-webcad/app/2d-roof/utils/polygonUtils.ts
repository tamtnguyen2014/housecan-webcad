/**
 * Utility functions for polygon offset calculations
 */

export interface Point {
    x: number;
    y: number;
}

/**
 * Calculate the offset polygon by expanding/contracting by given distance
 * Uses simple perpendicular offset method for each edge
 */
export function offsetPolygon(points: Point[], offset: number): Point[] {
    if (points.length < 3) return points;

    const offsetPoints: Point[] = [];
    const n = points.length;

    for (let i = 0; i < n; i++) {
        const prev = points[(i - 1 + n) % n];
        const curr = points[i];
        const next = points[(i + 1) % n];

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

        // Average the two normals for the corner offset direction
        const avgNormal = {
            x: (norm1.x + norm2.x) / 2,
            y: (norm1.y + norm2.y) / 2
        };

        // Normalize the average
        const avgLen = Math.sqrt(avgNormal.x * avgNormal.x + avgNormal.y * avgNormal.y);
        const finalNormal = {
            x: avgNormal.x / avgLen,
            y: avgNormal.y / avgLen
        };

        // Calculate the offset point
        // Scale by 1/sin(angle/2) to maintain consistent offset distance
        const dotProduct = norm1.x * norm2.x + norm1.y * norm2.y;
        const angle = Math.acos(Math.max(-1, Math.min(1, dotProduct)));
        const scale = angle > 0.01 ? 1 / Math.sin(angle / 2) : 1;

        offsetPoints.push({
            x: curr.x + finalNormal.x * offset * scale,
            y: curr.y + finalNormal.y * offset * scale
        });
    }

    return offsetPoints;
}

/**
 * Convert polygon points to flat array format for Konva.Line
 */
export function pointsToFlatArray(points: Point[]): number[] {
    return points.flatMap(p => [p.x, p.y]);
}
