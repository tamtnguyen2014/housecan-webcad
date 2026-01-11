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
                // IRIMOYA ROOF: Starts with Gable Ridge (Full or Extended), then we cut it in 3D builder
                // console.log('[ROOF] Step 1: Calculating IRIMOYA RIDGE LINE (using Gable base)');
                ridgeLine = this.ridgeLineCalculator.calculateGableRidgeLine(polygon, overhangConverted);
                // ridgeLine = this.ridgeLineCalculator.calculateRidgeLine(polygon);
                // Irimoya uses custom end geometry, not standard hip lines
                hipLines = [];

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
}
