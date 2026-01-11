import { WallEntity } from '../Entity/WallEntity';
import { Point2D } from '../Utils';
import { RoomHandler } from './RoomHandler';

const EPS = 1e-6;

export class LineEq {
    constructor(public origin: Point2D, public direction: Point2D) { }

    get lineDirection(): Point2D { return this.direction; }

    project(pt: Point2D): Point2D {
        const v = { x: pt.x - this.origin.x, y: pt.y - this.origin.y };
        const d = v.x * this.direction.x + v.y * this.direction.y;
        return {
            x: this.origin.x + d * this.direction.x,
            y: this.origin.y + d * this.direction.y
        };
    }

    parallelDis(offset: number): LineEq {
        // Offset using normal vector (-y, x)
        const normal = { x: -this.direction.y, y: this.direction.x };
        const newOrigin = {
            x: this.origin.x + normal.x * offset,
            y: this.origin.y + normal.y * offset
        };
        return new LineEq(newOrigin, this.direction);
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
        // Optimized for axis-aligned lines used in sweep
        if (Math.abs(line.lineDirection.x) < 0.001) {
            // Vertical Line
            const K = line.origin.x; // X is constant
            const minX = Math.min(this.start.x, this.end.x);
            const maxX = Math.max(this.start.x, this.end.x);

            if (K >= minX - tolDist && K <= maxX + tolDist) {
                if (Math.abs(this.end.x - this.start.x) < tolDist) return { hit: false };
                const t = (K - this.start.x) / (this.end.x - this.start.x);
                const y = this.start.y + t * (this.end.y - this.start.y);
                return { hit: true, pt: { x: K, y } };
            }
        }
        else if (Math.abs(line.lineDirection.y) < 0.001) {
            // Horizontal Line
            const K = line.origin.y; // Y is constant
            const minY = Math.min(this.start.y, this.end.y);
            const maxY = Math.max(this.start.y, this.end.y);

            if (K >= minY - tolDist && K <= maxY + tolDist) {
                if (Math.abs(this.end.y - this.start.y) < tolDist) return { hit: false };
                const t = (K - this.start.y) / (this.end.y - this.start.y);
                const x = this.start.x + t * (this.end.x - this.start.x);
                return { hit: true, pt: { x, y: K } };
            }
        }
        return { hit: false };
    }

    // Scan Line Helpers (using class instances)
    startPointHorizontalLine(): LineEq { return new LineEq({ x: 0, y: this.start.y }, { x: 1, y: 0 }); }
    endPointHorizontalLine(): LineEq { return new LineEq({ x: 0, y: this.end.y }, { x: 1, y: 0 }); }
    startPointVerticalLine(): LineEq { return new LineEq({ x: this.start.x, y: 0 }, { x: 0, y: 1 }); }
    endPointVerticalLine(): LineEq { return new LineEq({ x: this.end.x, y: 0 }, { x: 0, y: 1 }); }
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
            results.push(...this.createAutoBoundaryDimensions(this.leftPts!, left!, 1.0));
            results.push(...this.createAutoBoundaryDimensions(this.rightPts!, right!, -1.0));
            results.push(...this.createAutoBoundaryDimensions(this.bottomPts!, bottom!, -1.0));
            results.push(...this.createAutoBoundaryDimensions(this.topPts!, top!, 1.0));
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
            return new AutoDimensionEntity(seg, dimLength.toFixed(2));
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

        // Use Class Constructors directly
        const left = new LineEq({ x: minX, y: 0 }, { x: 0, y: 1 });
        const right = new LineEq({ x: maxX, y: 0 }, { x: 0, y: 1 });
        const top = new LineEq({ x: 0, y: maxY }, { x: 1, y: 0 });
        const bottom = new LineEq({ x: 0, y: minY }, { x: 1, y: 0 });

        const leftPts: Point2D[] = [];
        const rightPts: Point2D[] = [];
        const bottomPts: Point2D[] = [];
        const topPts: Point2D[] = [];

        for (const wall of externalWalls) {
            this.evaluateAutoDimWall(wall, externalWalls, leftPts, rightPts, bottomPts, topPts, tolDist, tolAngle);
        }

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
            const { min: minStart, max: maxStart } = this.evaluateAutoDimWallSeg(evaluationSeg.startPointHorizontalLine(), externalWalls, tolDist);
            const { min: minEnd, max: maxEnd } = this.evaluateAutoDimWallSeg(evaluationSeg.endPointHorizontalLine(), externalWalls, tolDist);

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

        if (dist < min.location) { min.location = dist; min.currentWall = wall; }
        if (dist > max.location) { max.location = dist; max.currentWall = wall; }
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
