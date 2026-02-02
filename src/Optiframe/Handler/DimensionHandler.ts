import { WallEntity } from '../Entity/WallEntity';
import { Point2D } from '../Utils';
import { RoomHandler } from './RoomHandler';

const EPS = 1e-6;

export class LineEq {
    public readonly A: number;
    public readonly B: number;
    public readonly C: number;

    constructor(a: number, b: number, c: number);
    constructor(p1: Point2D, p2: Point2D);
    constructor(...args: any[]) {
        if (args.length === 3 && typeof args[0] === 'number') {
            this.A = args[0];
            this.B = args[1];
            this.C = args[2];
        } else if (args.length === 2) {
            const p1 = args[0] as Point2D;
            const p2 = args[1] as Point2D;
            this.A = p1.y - p2.y;
            this.B = p2.x - p1.x;
            this.C = -this.A * p1.x - this.B * p1.y;
        } else {
            this.A = 0; this.B = 0; this.C = 0;
        }
        this.normalize();
    }

    private normalize() {
        const len = Math.hypot(this.A, this.B);
        if (len > 1e-9) {
            (this as any).A /= len;
            (this as any).B /= len;
            (this as any).C /= len;
        }
    }

    get lineDirection(): Point2D {
        return { x: -this.B, y: this.A };
    }

    public project(pt: Point2D): Point2D {
        const denom = this.A * this.A + this.B * this.B;
        if (denom < 1e-9) return { x: pt.x, y: pt.y };
        const val = this.A * pt.x + this.B * pt.y + this.C;
        return {
            x: pt.x - val * this.A,
            y: pt.y - val * this.B
        };
    }

    public parallelDis(offset: number): LineEq {
        return new LineEq(this.A, this.B, this.C - offset);
    }
}

export class LineSeg {
    constructor(public start: Point2D, public end: Point2D) { }

    get startPoint(): Point2D { return this.start; }
    get endPoint(): Point2D { return this.end; }

    isHorizontal(tolAngle: number): boolean {
        return Math.abs(this.start.y - this.end.y) < tolAngle;
    }

    isVertical(tolAngle: number): boolean {
        return Math.abs(this.start.x - this.end.x) < tolAngle;
    }

    intersect(line: LineEq, tolDist: number): { hit: boolean; pt?: Point2D } {
        const d1 = line.A * this.start.x + line.B * this.start.y + line.C;
        const d2 = line.A * this.end.x + line.B * this.end.y + line.C;

        if ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0) || Math.abs(d1) < 1e-8 || Math.abs(d2) < 1e-8) {
            const t = d1 / (d1 - d2);
            const ix = this.start.x + t * (this.end.x - this.start.x);
            const iy = this.start.y + t * (this.end.y - this.start.y);
            return { hit: true, pt: { x: ix, y: iy } };
        }

        return { hit: false };
    }

    startPointHorizontalLine(): LineEq { return new LineEq(0, -1, this.start.y); }
    endPointHorizontalLine(): LineEq { return new LineEq(0, -1, this.end.y); }
    startPointVerticalLine(): LineEq { return new LineEq(1, 0, -this.start.x); }
    endPointVerticalLine(): LineEq { return new LineEq(1, 0, -this.end.x); }
}

// internal helper used by evaluation functions
export interface AutoDimWallSegData {
    location: number;
    currentWall?: WallEntity;
}

function createAutoDimWallSegData(location: number): AutoDimWallSegData {
    return { location, currentWall: undefined };
}

export enum DimensionType {
    AUTO = 'AUTO',
    MANUAL = 'MANUAL'
}

export abstract class DimensionEntity {
    public lineSeg: LineSeg;
    public label: string;
    public abstract type: DimensionType;

    constructor(lineSeg: LineSeg, label: string) {
        this.lineSeg = lineSeg;
        this.label = label;
    }

    get start(): Point2D { return this.lineSeg.start; }
    get end(): Point2D { return this.lineSeg.end; }
}

export class AutoDimensionEntity extends DimensionEntity {
    constructor(lineSeg: LineSeg, label: string) {
        super(lineSeg, label);
    }
    type: DimensionType = DimensionType.AUTO;
}

export class ManualDimensionEntity extends DimensionEntity {
    constructor(lineSeg: LineSeg, label: string) {
        super(lineSeg, label);
    }
    type: DimensionType = DimensionType.MANUAL;
}

/**
 * Handles automatic dimensioning for external walls using a "Shadow Casting" / Sweep-line algorithm.
 * Identifies the outermost vertices (External Envelope) by casting rays from wall endpoints
 * towards the 4 boundary axes (Left, Right, Top, Bottom).
 */
export class DimensionHandler {
    public leftPts: Point2D[] = [];
    public rightPts: Point2D[] = [];
    public bottomPts: Point2D[] = [];
    public topPts: Point2D[] = [];

    constructor() { }

    /** Entry point equivalent to CreateAutoDimensions */
    public CreateAutoDimensions(): DimensionEntity[] {
        const externalWalls = RoomHandler.getInstance().getExternalWalls();

        if (!externalWalls || externalWalls.length === 0) return [];

        let left: LineEq, right: LineEq, bottom: LineEq, top: LineEq;

        const success = this.gatherAutoDimensionPoints(
            externalWalls,
            (l, r, b, t, lp, rp, bp, tp) => {
                left = l; right = r; bottom = b; top = t;
                this.leftPts = lp; this.rightPts = rp; this.bottomPts = bp; this.topPts = tp;
            }
        );

        const results: DimensionEntity[] = [];

        if (success) {
            results.push(...this.createAutoBoundaryDimensions(this.leftPts!, left!, -1.0));
            results.push(...this.createAutoBoundaryDimensions(this.rightPts!, right!, 1.0));
            results.push(...this.createAutoBoundaryDimensions(this.bottomPts!, bottom!, 1.0));
            results.push(...this.createAutoBoundaryDimensions(this.topPts!, top!, -1.0));
        }

        return results;
    }

    private createAutoBoundaryDimensions(points: Point2D[], boundaryLine: LineEq, offsetSign: number): DimensionEntity[] {
        const offset = 1;
        const overallOffset = 0.6;
        const dimLine = boundaryLine.parallelDis(offsetSign * offset);
        const dims: DimensionEntity[] = [];

        for (let i = 0; i < points.length - 1; i++) {
            const d = this.createAutoDimensionEntity(points[i], points[i + 1], dimLine);
            if (d) dims.push(d);
        }

        if (points.length > 2) {
            const overallDimLine = boundaryLine.parallelDis(offsetSign * (offset + overallOffset));
            const d = this.createAutoDimensionEntity(points[0], points[points.length - 1], overallDimLine);
            if (d) dims.push(d);
        }
        return dims;
    }

    private createAutoDimensionEntity(pt1: Point2D, pt2: Point2D, dimLine: LineEq): DimensionEntity | null {
        const pt1Proj = dimLine.project(pt1);
        const pt2Proj = dimLine.project(pt2);
        const dimLength = distance(pt1Proj, pt2Proj);

        if (dimLength > 0.01) {
            const seg = new LineSeg(pt1Proj, pt2Proj);
            // Calculate length in mm
            const lengthInMm = dimLength * 1000;
            return new AutoDimensionEntity(seg, Math.round(lengthInMm).toString());
        }
        return null;
    }

    private gatherAutoDimensionPoints(
        externalWalls: WallEntity[],
        callback: (l: LineEq, r: LineEq, b: LineEq, t: LineEq, lp: Point2D[], rp: Point2D[], bp: Point2D[], tp: Point2D[]) => void,
        tolDist = 0.001,
        tolAngle = 0.01
    ): boolean {
        if (externalWalls.length === 0) return false;

        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        externalWalls.forEach(w => {
            minX = Math.min(minX, w.startPoint.x, w.endPoint.x);
            maxX = Math.max(maxX, w.startPoint.x, w.endPoint.x);
            minY = Math.min(minY, w.startPoint.y, w.endPoint.y);
            maxY = Math.max(maxY, w.startPoint.y, w.endPoint.y);
        });
        externalWalls.forEach(wall => {
            console.log('[DEBUG] Wall:', wall.identifier,
                'Start:', wall.startPoint,
                'End:', wall.endPoint);
        });
        const left = new LineEq(1, 0, -minX);
        const right = new LineEq(1, 0, -maxX);
        const top = new LineEq(0, -1, maxY);
        const bottom = new LineEq(0, -1, minY);

        const leftPts: Point2D[] = [];
        const rightPts: Point2D[] = [];
        const bottomPts: Point2D[] = [];
        const topPts: Point2D[] = [];

        for (const wall of externalWalls) {
            this.evaluateAutoDimWall(wall, externalWalls, leftPts, rightPts, bottomPts, topPts, tolDist, tolAngle);
        }
        console.log('[DEBUG] leftPts BEFORE sort:', JSON.stringify(leftPts));
        console.log('[DEBUG] rightPts BEFORE sort:', JSON.stringify(rightPts));
        console.log('[DEBUG] bottomPts BEFORE sort:', JSON.stringify(bottomPts));
        console.log('[DEBUG] topPts BEFORE sort:', JSON.stringify(topPts));
        leftPts.sort(this.autoDimensionSorter(left));

        this.validateAutoDimensionPoints(leftPts, left, tolDist);

        rightPts.sort(this.autoDimensionSorter(right));
        this.validateAutoDimensionPoints(rightPts, right, tolDist);

        bottomPts.sort(this.autoDimensionSorter(bottom));
        this.validateAutoDimensionPoints(bottomPts, bottom, tolDist);

        topPts.sort(this.autoDimensionSorter(top));
        this.validateAutoDimensionPoints(topPts, top, tolDist);

        callback(left, right, bottom, top, leftPts, rightPts, bottomPts, topPts);
        return true;
    }

    private evaluateAutoDimWall(
        wall: WallEntity,
        externalWalls: WallEntity[],
        leftCol: Point2D[], rightCol: Point2D[], botCol: Point2D[], topCol: Point2D[],
        tolDist: number, tolAngle: number
    ) {
        const evaluationSeg = new LineSeg(wall.startPoint, wall.endPoint);

        if (!evaluationSeg.isHorizontal(tolAngle)) {
            const startPointLineEq = evaluationSeg.startPointHorizontalLine();
            const endPointLineEq = evaluationSeg.endPointHorizontalLine();
            console.log("startPointHorizontalLine is: ", startPointLineEq.A, startPointLineEq.B, startPointLineEq.C)
            console.log("endPointHorizontalLine is ", endPointLineEq.A, endPointLineEq.B, endPointLineEq.C)
            const { min: minStart, max: maxStart } = this.evaluateAutoDimWallSeg(startPointLineEq, externalWalls, tolDist);
            const { min: minEnd, max: maxEnd } = this.evaluateAutoDimWallSeg(endPointLineEq, externalWalls, tolDist);
            console.log("minStart and maxStart is: ", minStart, maxStart)
            console.log("minEnd and maxEnd is: ", minEnd, maxEnd)
            this.evaluateAutoDimWallSegData(minStart, minEnd, evaluationSeg, wall, leftCol);
            this.evaluateAutoDimWallSegData(maxStart, maxEnd, evaluationSeg, wall, rightCol);
        }

        if (!evaluationSeg.isVertical(tolAngle)) {
            const { min: minStart, max: maxStart } = this.evaluateAutoDimWallSeg(evaluationSeg.startPointVerticalLine(), externalWalls, tolDist);
            const { min: minEnd, max: maxEnd } = this.evaluateAutoDimWallSeg(evaluationSeg.endPointVerticalLine(), externalWalls, tolDist);

            this.evaluateAutoDimWallSegData(minStart, minEnd, evaluationSeg, wall, botCol);
            this.evaluateAutoDimWallSegData(maxStart, maxEnd, evaluationSeg, wall, topCol);
        }
    }

    private evaluateAutoDimWallSeg(
        evaluationLine: LineEq,
        externalWalls: WallEntity[],
        tolDist: number
    ): { min: AutoDimWallSegData; max: AutoDimWallSegData } {
        const min = createAutoDimWallSegData(Number.POSITIVE_INFINITY);
        const max = createAutoDimWallSegData(Number.NEGATIVE_INFINITY);

        for (const other of externalWalls) {
            const seg = new LineSeg(other.startPoint, other.endPoint);
            this.evaluateAutoDimWallMinMaxSeg(evaluationLine, seg, other, min, max, tolDist);
        }

        return { min, max };
    }

    private evaluateAutoDimWallMinMaxSeg(
        line: LineEq,
        seg: LineSeg,
        wall: WallEntity,
        min: AutoDimWallSegData,
        max: AutoDimWallSegData,
        tolDist: number
    ) {
        const r = seg.intersect(line, tolDist);
        if (!r.hit || !r.pt) return;

        const pt = r.pt;
        const dist = dot(line.lineDirection, pt);

        if (dist < min.location - 1e-6) {
            min.location = dist;
            min.currentWall = wall;
        } else if (Math.abs(dist - min.location) < 1e-6) {

            min.currentWall = wall;
        }

        if (dist > max.location + 1e-6) {
            max.location = dist;
            max.currentWall = wall;
        } else if (Math.abs(dist - max.location) < 1e-6) {
            max.currentWall = wall;
        }
    }

    private evaluateAutoDimWallSegData(
        start: AutoDimWallSegData,
        end: AutoDimWallSegData,
        evaluationSeg: LineSeg,
        current: WallEntity,
        collection: Point2D[]
    ) {
        if (start.currentWall === current) collection.push(evaluationSeg.start);
        if (end.currentWall === current) collection.push(evaluationSeg.end);
    }

    private validateAutoDimensionPoints(points: Point2D[], boundaryLine: LineEq, tolDist: number) {
        for (let i = points.length - 2; i >= 0; --i) {
            const p1 = boundaryLine.project(points[i]);
            const p2 = boundaryLine.project(points[i + 1]);
            if (distance(p1, p2) <= tolDist) points.splice(i + 1, 1);
        }
    }

    /**
     * Comparator to sort points along the boundary line's direction.
     * Crucial for creating dimensions between adjacent points.
     */
    private autoDimensionSorter(boundary: LineEq) {
        return (a: Point2D, b: Point2D) => {
            const da = dot(boundary.lineDirection, a);
            const db = dot(boundary.lineDirection, b);
            return da - db;
        };
    }
}

function dot(a: Point2D, b: Point2D) { return a.x * b.x + a.y * b.y; }
function distance(a: Point2D, b: Point2D) { return Math.hypot(a.x - b.x, a.y - b.y); }

/**
 * UNIT TESTS
 */
export class DimensionHandlerTests {
    static runTest() {
        console.log("Running DimensionHandlerTests...");

        const mockWalls: WallEntity[] = [
            { identifier: 'A', startPoint: { x: 2, y: 1 }, endPoint: { x: 2, y: 5 } } as any,
            { identifier: 'B', startPoint: { x: -1, y: 0 }, endPoint: { x: 8, y: 0 } } as any,
            { identifier: 'C', startPoint: { x: 1, y: 6 }, endPoint: { x: 9, y: 6 } } as any
        ];

        // Mock RoomHandler
        const instance = RoomHandler.getInstance();
        // Override getExternalWalls for testing
        (instance as any).getExternalWalls = () => mockWalls;

        const handler = new DimensionHandler();

        const dims = handler.CreateAutoDimensions();

        // Check Lists
        function checkList(name: string, actual: Point2D[], expected: Point2D[]) {
            console.log(`Checking ${name}...`);
            if (actual.length !== expected.length) {
                console.error(`FAILED ${name}: Length mismatch. Got ${actual.length}, expected ${expected.length}`);
                return;
            }
            for (let i = 0; i < actual.length; i++) {
                if (Math.abs(actual[i].x - expected[i].x) > EPS || Math.abs(actual[i].y - expected[i].y) > EPS) {
                    console.error(`FAILED ${name}: Index ${i} mismatch. Got (${actual[i].x},${actual[i].y}), expected (${expected[i].x},${expected[i].y})`);
                }
            }
            console.log(`PASSED ${name}`);
        }

        // Expectations
        checkList("LeftPts", handler.leftPts, [{ x: 2, y: 1 }, { x: 2, y: 5 }]);
        checkList("RightPts", handler.rightPts, [{ x: 2, y: 1 }, { x: 2, y: 5 }]);
        checkList("BottomPts", handler.bottomPts, [{ x: -1, y: 0 }, { x: 8, y: 0 }, { x: 9, y: 6 }]);
        checkList("TopPts", handler.topPts, [{ x: -1, y: 0 }, { x: 1, y: 6 }, { x: 9, y: 6 }]);

        console.log("Test Run Complete.");
    }
}
