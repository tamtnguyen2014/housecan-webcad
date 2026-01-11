import { HipLineController } from './HipLineController';
import { RidgeLineCalculator } from './RidgeLineCalculator';

export interface RoofGeometryResult {
    ridgeLine: { start: { x: number; y: number }; end: { x: number; y: number }; length: number } | null;
    hipLines: Array<{ start: { x: number; y: number }; end: { x: number; y: number }; angle: number }>;
    shedArrow: { x: number, y: number, rotation: number, points: number[] } | null;
}

export class RoofGeometryController {
    private hipLineController: HipLineController;
    private ridgeLineCalculator: RidgeLineCalculator;

    constructor() {
        this.hipLineController = new HipLineController();
        this.ridgeLineCalculator = new RidgeLineCalculator();
    }

    public calculateGeometry(
        style: string,
        polygon: Array<{ x: number; y: number }>,
        offsetPoly: Array<{ x: number; y: number }>,
        overhangConverted: number,
        shedDirection?: string
    ): RoofGeometryResult {
        // ===== THEO CHUẨN KIẾN TRÚC: VẼ RIDGE TRƯỚC, SAU ĐÓ HIP LINES =====
        // ONLY for "hip-gable" roof style (and irimoya which is treated similar to hip)

        const isHipGable = style === 'hip' || style === 'gable' || style === 'irimoya';
        let ridgeLine: { start: { x: number; y: number }; end: { x: number; y: number }; length: number } | null = null;
        let hipLines: Array<{ start: { x: number; y: number }; end: { x: number; y: number }; angle: number }> = [];

        if (isHipGable) {
            if (style === 'gable') {
                // GABLE ROOF: Ridge runs full length, NO hip lines
                console.log('[ROOF] Step 1: Calculating GABLE RIDGE LINE (full length)');
                ridgeLine = this.ridgeLineCalculator.calculateGableRidgeLine(polygon, overhangConverted);
                hipLines = [];
            } else if (style === 'irimoya') {
                const irimoyaGeometry = this.calculateIrimoyaGeometry(offsetPoly, polygon, overhangConverted);
                ridgeLine = irimoyaGeometry.ridgeLine;
                hipLines = irimoyaGeometry.hipLines;
            } else {
                // HIP ROOF: Ridge is shorter (L-W), has hip lines
                console.log('[ROOF] Step 1: Calculating HIP RIDGE LINE (shortened)');
                ridgeLine = this.ridgeLineCalculator.calculateRidgeLine(polygon);

                if (ridgeLine) {
                    console.log(`[ROOF] Ridge line calculated: length=${ridgeLine.length.toFixed(2)} from (${ridgeLine.start.x.toFixed(2)}, ${ridgeLine.start.y.toFixed(2)}) to (${ridgeLine.end.x.toFixed(2)}, ${ridgeLine.end.y.toFixed(2)})`);
                } else {
                    console.warn('[ROOF] Could not calculate ridge line (polygon not rectangular?)');
                }

                // Calculate HIP LINES from corners of OFFSET polygon (red boundary)
                console.log('[ROOF] Step 2: Calculating HIP LINES from offset polygon (red boundary, hip-gable style)');
                hipLines = ridgeLine
                    ? this.hipLineController.calculateHipLinesWithRidge(offsetPoly, ridgeLine)
                    : this.hipLineController.calculateHipLines(offsetPoly);
                console.log('[ROOF] Hip lines calculated:', hipLines.length, 'lines');
            }
        } else {
            console.log(`[ROOF] Skipping hip/ridge calculations - roof style is "${style}", not "hip-gable"`);
        }

        // Shed Roof Arrow Logic
        let shedArrow = null;
        if (style === 'shed' && shedDirection) {
            console.log('[ROOF] Drawing shed roof direction arrow:', shedDirection);

            let centerX = 0, centerY = 0;
            polygon.forEach(p => { centerX += p.x; centerY += p.y; });
            centerX /= polygon.length;
            centerY /= polygon.length;

            let arrowX = centerX;
            let arrowY = centerY;
            let rotation = 0;

            if (shedDirection === 'down') {
                let pts = [...polygon].sort((a, b) => a.y - b.y).slice(0, 2);
                arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 90;
            } else if (shedDirection === 'up') {
                let pts = [...polygon].sort((a, b) => b.y - a.y).slice(0, 2);
                arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = -90;
            } else if (shedDirection === 'right') {
                let pts = [...polygon].sort((a, b) => a.x - b.x).slice(0, 2);
                arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 0;
            } else if (shedDirection === 'left') {
                let pts = [...polygon].sort((a, b) => b.x - a.x).slice(0, 2);
                arrowX = (pts[0].x + pts[1].x) / 2; arrowY = (pts[0].y + pts[1].y) / 2; rotation = 180;
            }

            shedArrow = {
                x: arrowX,
                y: arrowY,
                rotation: rotation,
                points: [0, 0, 0.4, 0]
            };
        }

        return {
            ridgeLine,
            hipLines,
            shedArrow
        };
    }
    private calculateIrimoyaGeometry(offsetPoly: any[], polygon: any[], overhangConverted: number) {
        // IRIMOYA ROOF: Starts with Gable Ridge, then modifies it
        console.log('[ROOF] Step 1: Calculating IRIMOYA Geometry');

        // 1. Calculate Bounds of Offset Polygon (Outer Boundary)
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        offsetPoly.forEach(p => {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        });
        const width = maxX - minX;
        const length = maxY - minY;

        // 2. Determine Orientation & Inset
        // Inset is based on the shorter dimension (assuming 0.5 ratio of half-width)
        // Inset = (MinDim / 2) * 0.5 = MinDim / 4
        const minDim = Math.min(width, length);
        const inset = minDim / 4;

        const innerMinX = minX + inset;
        const innerMaxX = maxX - inset;
        const innerMinY = minY + inset;
        const innerMaxY = maxY - inset;

        // 3. Define Inner Corners (Gable Base Corners)
        // Order: TL, TR, BR, BL (assuming standard rect orientation logic)
        const innerCorners = [
            { x: innerMinX, y: innerMinY }, // TL
            { x: innerMaxX, y: innerMinY }, // TR
            { x: innerMaxX, y: innerMaxY }, // BR
            { x: innerMinX, y: innerMaxY }  // BL
        ];

        // 4. Generate Hip Lines (Outer Corner -> Inner Corner)
        const hipLines: any[] = [];

        // Heuristic: Map each polygon corner to the closest inner corner
        offsetPoly.forEach(p => {
            let closestInner = innerCorners[0];
            let minD = Infinity;
            innerCorners.forEach(inner => {
                const d = (p.x - inner.x) ** 2 + (p.y - inner.y) ** 2;
                if (d < minD) { minD = d; closestInner = inner; }
            });

            // Create Hip Line
            hipLines.push({
                start: p,
                end: closestInner,
                angle: 0
            });
        });

        // 5. Generate Gable End Lines
        const fullRidge = this.ridgeLineCalculator.calculateGableRidgeLine(polygon, overhangConverted);
        let shortenedRidge = null;
        let ridgeLine = null;

        if (fullRidge) {
            const isHorizontal = Math.abs(fullRidge.start.y - fullRidge.end.y) < 1.0;

            if (isHorizontal) {
                // Horizontal Ridge
                hipLines.push({ start: { x: innerMinX, y: innerMinY }, end: { x: innerMinX, y: innerMaxY }, angle: 0 }); // Left
                hipLines.push({ start: { x: innerMaxX, y: innerMinY }, end: { x: innerMaxX, y: innerMaxY }, angle: 0 }); // Right
                hipLines.push({ start: { x: innerMinX, y: innerMinY }, end: { x: innerMaxX, y: innerMinY }, angle: 0 }); // Top
                hipLines.push({ start: { x: innerMinX, y: innerMaxY }, end: { x: innerMaxX, y: innerMaxY }, angle: 0 }); // Bottom

                const midY = (innerMinY + innerMaxY) / 2;
                shortenedRidge = {
                    start: { x: innerMinX, y: midY },
                    end: { x: innerMaxX, y: midY },
                    length: innerMaxX - innerMinX
                };

            } else {
                // Vertical Ridge
                hipLines.push({ start: { x: innerMinX, y: innerMinY }, end: { x: innerMaxX, y: innerMinY }, angle: 0 }); // Top
                hipLines.push({ start: { x: innerMinX, y: innerMaxY }, end: { x: innerMaxX, y: innerMaxY }, angle: 0 }); // Bottom
                hipLines.push({ start: { x: innerMinX, y: innerMaxY }, end: { x: innerMinX, y: innerMaxY }, angle: 0 }); // Left
                hipLines.push({ start: { x: innerMaxX, y: innerMinY }, end: { x: innerMaxX, y: innerMaxY }, angle: 0 }); // Right

                const midX = (innerMinX + innerMaxX) / 2;
                shortenedRidge = {
                    start: { x: midX, y: innerMinY },
                    end: { x: midX, y: innerMaxY },
                    length: innerMaxY - innerMinY
                };
            }
        }

        if (shortenedRidge) {
            ridgeLine = shortenedRidge;
        } else {
            ridgeLine = fullRidge;
        }

        return { ridgeLine, hipLines };
    }
}
