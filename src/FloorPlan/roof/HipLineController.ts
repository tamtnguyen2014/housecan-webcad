import { Point } from '../utils/MathUtils';
import { Skeleton } from 'straight-skeleton';

export interface RidgeLine {
    start: Point;
    end: Point;
    length: number;
}

/**
 * Đại diện cho một hip line trong hệ thống mái
 */
export interface HipLine {
    start: Point;
    end: Point;
    angle: number; // Góc của đường phân giác
    type?: 'edge' | 'ridge' | 'hip' | 'valley';
}

/**
 * Đại diện cho một mặt của mái
 */
export interface RoofFace {
    points: Point[];
    edgeIndex: number;
}

// ... (HipLineController class implementation) ...



/**
 * HipLineController quản lý việc tính toán và vẽ hip lines
 * Hip lines là các đường phân giác được vẽ từ các góc của polygon vào bên trong
 * và dừng lại khi giao với các hip lines khác
 */
export class HipLineController {
    private hipLines: HipLine[] = [];

    /**
     * Tính toán toàn bộ cấu trúc mái Hip (bao gồm cả hip lines và faces)
     */
    public async calculateHipRoof(vertices: Point[]): Promise<{ hipLines: HipLine[], faces: RoofFace[] }> {
        const { skeleton } = await this.generateHipRoof(vertices);
        if (!skeleton) return { hipLines: [], faces: [] };

        const allEdges = this.extractEdgesFromSkeleton(skeleton);
        const verticesMap: Point[] = skeleton.vertices.map(v => ({ x: v[0], y: v[1] }));

        const hipLines: HipLine[] = allEdges.map(edge => ({
            start: edge.start,
            end: edge.end,
            angle: Math.atan2(edge.end.y - edge.start.y, edge.end.x - edge.start.x),
            type: 'hip'
        }));

        this.classifyHipLines(hipLines, vertices);

        const faces: RoofFace[] = skeleton.polygons.map((polyIndices, index) => ({
            points: polyIndices.map(idx => verticesMap[idx]),
            edgeIndex: index % vertices.length
        }));

        this.hipLines = hipLines;
        return { hipLines, faces };
    }

    /**
     * Tính toán các đường Hip (Sống mái)
     * Dựa trên logic: 1 điểm nằm trên biên, 1 điểm nằm bên trong
     */
    public async calculateHipLines(vertices: Point[]): Promise<HipLine[]> {
        const result = await this.calculateHipRoof(vertices);
        return result.hipLines;
    }

    /**
     * Tính toán đường Ridge (Nóc mái)
     * Dựa trên logic: Cả 2 điểm đều nằm bên trong
     */
    public async calculateRidgeLine(polygon: Point[]): Promise<RidgeLine | null> {
        const { skeleton } = await this.generateHipRoof(polygon);
        if (!skeleton) return null;

        const allEdges = this.extractEdgesFromSkeleton(skeleton);

        const hipLines: HipLine[] = allEdges.map(edge => ({
            start: edge.start,
            end: edge.end,
            angle: Math.atan2(edge.end.y - edge.start.y, edge.end.x - edge.start.x)
        }));

        this.classifyHipLines(hipLines, polygon);

        const ridges = hipLines.filter(l => l.type === 'ridge');

        if (ridges.length === 0) return null;

        ridges.sort((a, b) => this.distance(b.start, b.end) - this.distance(a.start, a.end));
        const mainRidge = ridges[0];

        return {
            start: mainRidge.start,
            end: mainRidge.end,
            length: this.distance(mainRidge.start, mainRidge.end)
        };
    }

    private async generateHipRoof(points: Point[]): Promise<{ skeleton: Skeleton }> {
        // Dynamically import straight-skeleton to avoid "self is not defined" error during SSR
        const { SkeletonBuilder } = await import('straight-skeleton');
        await SkeletonBuilder.init();

        const ring = points.map(p => [p.x, p.y]);

        if (ring.length > 0) {
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (Math.abs(first[0] - last[0]) > 0.001 || Math.abs(first[1] - last[1]) > 0.001) {
                ring.push([first[0], first[1]]);
            }
        }

        if (!this.isCCW(ring)) {
            ring.reverse();
        }

        try {
            const skeleton = SkeletonBuilder.buildFromPolygon([ring]);
            return { skeleton };
        } catch (e) {
            console.error("Skeleton build failed", e);
            // Return empty skeleton compatible with type checks
            return { skeleton: { vertices: [], polygons: [] } as any };
        }
    }

    private isCCW(ring: number[][]): boolean {
        let area = 0;
        for (let i = 0; i < ring.length - 1; i++) {
            area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
        }
        return area > 0;
    }

    private extractEdgesFromSkeleton(skeleton: Skeleton): { start: Point; end: Point }[] {
        const edges = new Set<string>();
        const result: { start: Point; end: Point }[] = [];

        const getVertex = (index: number) => {
            const v = skeleton.vertices[index];
            return { x: v[0], y: v[1] };
        };

        skeleton.polygons.forEach(polyIndices => {
            for (let i = 0; i < polyIndices.length; i++) {
                const idx1 = polyIndices[i];
                const idx2 = polyIndices[(i + 1) % polyIndices.length];

                const key = idx1 < idx2 ? `${idx1}-${idx2}` : `${idx2}-${idx1}`;

                if (!edges.has(key)) {
                    edges.add(key);
                    result.push({
                        start: getVertex(idx1),
                        end: getVertex(idx2)
                    });
                }
            }
        });

        return result;
    }

    private classifyHipLines(lines: HipLine[], vertices: Point[]): void {
        lines.forEach(line => {
            const startOnBoundary = this.isPointOnBoundary(line.start, vertices);
            const endOnBoundary = this.isPointOnBoundary(line.end, vertices);

            if (startOnBoundary && endOnBoundary) {
                line.type = 'edge';
            } else if (!startOnBoundary && !endOnBoundary) {
                line.type = 'ridge';
            } else {
                // One on boundary, one inside
                // Check if the boundary point is a reflex vertex (angle > 180)
                const boundaryPoint = startOnBoundary ? line.start : line.end;
                if (this.isReflexVertex(boundaryPoint, vertices)) {
                    line.type = 'valley';
                } else {
                    line.type = 'hip';
                }
            }
        });
    }

    private isReflexVertex(point: Point, vertices: Point[], tolerance: number = 0.01): boolean {
        // Find index of point in vertices
        let idx = -1;
        for (let i = 0; i < vertices.length; i++) {
            if (this.distance(point, vertices[i]) < tolerance) {
                idx = i;
                break;
            }
        }

        if (idx === -1) return false;

        const prev = vertices[(idx - 1 + vertices.length) % vertices.length];
        const curr = vertices[idx];
        const next = vertices[(idx + 1) % vertices.length];

        // Calculate cross product
        const val = (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x);

        // If CCW:
        // Convex vertex (left turn) -> val > 0
        // Reflex vertex (right turn) -> val < 0

        return val < 0;
    }

    private isPointOnBoundary(point: Point, vertices: Point[], tolerance: number = 1.0): boolean {
        for (let i = 0; i < vertices.length; i++) {
            const p1 = vertices[i];
            const p2 = vertices[(i + 1) % vertices.length];

            const d1 = this.distance(point, p1);
            const d2 = this.distance(point, p2);
            const edgeLen = this.distance(p1, p2);

            if (Math.abs(d1 + d2 - edgeLen) < tolerance) {
                return true;
            }
        }
        return false;
    }

    /**
     * Tính toán hip lines với ridge line (theo chuẩn kiến trúc)
     * Hip lines dừng khi gặp ridge line hoặc hip line khác
     * @param vertices Các đỉnh của polygon
     * @param ridgeLine Ridge line (đã được tính trước)
     * @returns Mảng các hip lines
     */
    public calculateHipLinesWithRidge(vertices: Point[], ridgeLine: { start: Point; end: Point } | null): HipLine[] {
        this.hipLines = [];

        if (vertices.length < 3) {
            return this.hipLines;
        }

        // Tạo hip lines từ mỗi góc
        const potentialHipLines: HipLine[] = [];

        console.log(`[HipLineController] Processing ${vertices.length} vertices WITH ridge line`);

        for (let i = 0; i < vertices.length; i++) {
            const prev = vertices[(i - 1 + vertices.length) % vertices.length];
            const current = vertices[i];
            const next = vertices[(i + 1) % vertices.length];

            const hipLine = this.createHipLineFromCorner(prev, current, next);
            if (hipLine) {
                potentialHipLines.push(hipLine);
                console.log(`[HipLineController] Created hip line ${i} from corner at (${current.x.toFixed(2)}, ${current.y.toFixed(2)})`);
            }
        }

        console.log(`[HipLineController] Created ${potentialHipLines.length} potential hip lines`);

        // Tìm giao điểm và cắt ngắn hip lines (ưu tiên ridge trước, sau đó hip khác)
        this.hipLines = this.trimHipLinesWithRidge(potentialHipLines, ridgeLine, vertices);

        console.log(`[HipLineController] Final ${this.hipLines.length} trimmed hip lines`);

        return this.hipLines;
    }

    /**
     * Tạo hip line từ một góc của polygon
     * Hip line là đường phân giác của góc
     */
    private createHipLineFromCorner(
        prevPoint: Point,
        cornerPoint: Point,
        nextPoint: Point
    ): HipLine | null {
        // Tính vector từ góc đến điểm trước và điểm sau
        const v1 = {
            x: prevPoint.x - cornerPoint.x,
            y: prevPoint.y - cornerPoint.y
        };

        const v2 = {
            x: nextPoint.x - cornerPoint.x,
            y: nextPoint.y - cornerPoint.y
        };

        // Chuẩn hóa các vector
        const len1 = Math.sqrt(v1.x * v1.x + v1.y * v1.y);
        const len2 = Math.sqrt(v2.x * v2.x + v2.y * v2.y);

        if (len1 === 0 || len2 === 0) {
            return null;
        }

        v1.x /= len1;
        v1.y /= len1;
        v2.x /= len2;
        v2.y /= len2;

        // Tính góc giữa 2 vector để kiểm tra góc vuông
        const dotProduct = v1.x * v2.x + v1.y * v2.y;
        // dotProduct gần 0 nghĩa là góc 90 độ (vectors vuông góc)
        const isRightAngle = Math.abs(dotProduct) < 0.05; // ~87-93 độ

        let bisector: Point;

        if (isRightAngle) {
            // Nếu là góc vuông, ép buộc bisector là góc 45 độ chuẩn xác
            // Cộng 2 vector đơn vị sẽ cho vector phân giác của hình vuông -> góc 45 độ
            bisector = {
                x: v1.x + v2.x,
                y: v1.y + v2.y
            };
        } else {
            // Tính vector phân giác (bisector) thông thường
            bisector = {
                x: v1.x + v2.x,
                y: v1.y + v2.y
            };
        }

        const bisectorLen = Math.sqrt(bisector.x * bisector.x + bisector.y * bisector.y);

        if (bisectorLen === 0) {
            return null;
        }

        bisector.x /= bisectorLen;
        bisector.y /= bisectorLen;

        // Kiểm tra xem phân giác có hướng vào trong polygon không
        // Sử dụng cross product để xác định hướng
        const cross = v1.x * v2.y - v1.y * v2.x;

        // Nếu cross < 0, polygon theo chiều kim đồng hồ, cần đảo hướng bisector
        // Nếu cross > 0, polygon ngược chiều kim đồng hồ, giữ nguyên bisector
        // Đảo ngược logic để đảm bảo bisector luôn hướng VÀO TRONG polygon
        if (cross < 0) {
            bisector.x = -bisector.x;
            bisector.y = -bisector.y;
        }

        // Tạo hip line với độ dài lớn (sẽ được cắt ngắn sau)
        const maxLength = 10000; // Độ dài tạm thời rất lớn
        const angle = Math.atan2(bisector.y, bisector.x);

        return {
            start: cornerPoint,
            end: {
                x: cornerPoint.x + bisector.x * maxLength,
                y: cornerPoint.y + bisector.y * maxLength
            },
            angle
        };
    }

    /**
   * Cắt ngắn hip lines tại các giao điểm với nhau
   */
    private trimHipLinesAtIntersections(hipLines: HipLine[], polygonVertices: Point[]): HipLine[] {
        const trimmedLines: HipLine[] = [];
        // const minDistanceThreshold = 0.0; 

        for (let i = 0; i < hipLines.length; i++) {
            const currentLine = hipLines[i];
            let closestIntersection: Point | null = null;
            let minDistance = Infinity;

            // Theo yêu cầu: Tìm giao điểm với đường phân giác kế tiếp (Next)
            const nextIndex = (i + 1) % hipLines.length;
            const nextLine = hipLines[nextIndex];

            const intersectNext = this.findLineIntersection(
                currentLine.start,
                currentLine.end,
                nextLine.start,
                nextLine.end
            );

            if (intersectNext) {
                const distance = this.distance(currentLine.start, intersectNext);
                // Basic validation needed? Assuming forward intersection
                if (distance < minDistance) {
                    minDistance = distance;
                    closestIntersection = intersectNext;
                }
            }

            // Cũng nên check đường phía trước (Prev) để đảm bảo tính đóng của hình học
            const prevIndex = (i - 1 + hipLines.length) % hipLines.length;
            const prevLine = hipLines[prevIndex];

            const intersectPrev = this.findLineIntersection(
                currentLine.start,
                currentLine.end,
                prevLine.start,
                prevLine.end
            );

            if (intersectPrev) {
                const distance = this.distance(currentLine.start, intersectPrev);
                if (distance < minDistance) {
                    minDistance = distance;
                    closestIntersection = intersectPrev;
                }
            }

            // Nếu tìm thấy giao điểm (với Next hoặc Prev), cắt ngắn line
            if (closestIntersection && minDistance !== Infinity) {
                trimmedLines.push({
                    start: currentLine.start,
                    end: closestIntersection,
                    angle: currentLine.angle
                });
                console.log(`[HipLineController] Hip line ${i} trimmed at neighbor intersection`);
            } else {
                // Logic cũ: Fallback tìm giao điểm với Polygon
                const polygonIntersection = this.findClosestPolygonIntersection(currentLine.start, currentLine.end, polygonVertices);

                if (polygonIntersection) {
                    const dist = this.distance(currentLine.start, polygonIntersection);
                    trimmedLines.push({
                        start: currentLine.start,
                        end: polygonIntersection,
                        angle: currentLine.angle
                    });
                    console.log(`[HipLineController] Hip line ${i} clipped to polygon at distance ${dist.toFixed(2)}`);
                } else {
                    // Fallback cực đoan
                    const defaultLength = 5000;
                    const dx = currentLine.end.x - currentLine.start.x;
                    const dy = currentLine.end.y - currentLine.start.y;
                    const len = Math.sqrt(dx * dx + dy * dy);

                    trimmedLines.push({
                        start: currentLine.start,
                        end: {
                            x: currentLine.start.x + (dx / len) * defaultLength,
                            y: currentLine.start.y + (dy / len) * defaultLength
                        },
                        angle: currentLine.angle
                    });
                    console.warn(`[HipLineController] Hip line ${i} fallback to max length`);
                }
            }
        }

        return trimmedLines;
    }

    /**
     * Cắt ngắn hip lines với ridge line (ưu tiên ridge trước)
     * Theo chuẩn kiến trúc: hip lines dừng tại ridge line hoặc hip line khác
     */
    private trimHipLinesWithRidge(
        hipLines: HipLine[],
        ridgeLine: { start: Point; end: Point } | null,
        polygonVertices: Point[]
    ): HipLine[] {
        const trimmedLines: HipLine[] = [];
        const minDistanceThreshold = 0.0;
        // const defaultLength = 5000;

        for (let i = 0; i < hipLines.length; i++) {
            const currentLine = hipLines[i];
            let closestIntersection: Point | null = null;
            let minDistance = Infinity;
            let intersectionType: 'ridge' | 'hip' | 'none' = 'none';

            // ƯU TIÊN 1: Tìm giao điểm với RIDGE LINE trước
            if (ridgeLine) {
                const ridgeIntersection = this.findLineIntersection(
                    currentLine.start,
                    currentLine.end,
                    ridgeLine.start,
                    ridgeLine.end
                );

                if (ridgeIntersection) {
                    const distance = this.distance(currentLine.start, ridgeIntersection);
                    if (distance > minDistanceThreshold) {
                        minDistance = distance;
                        closestIntersection = ridgeIntersection;
                        intersectionType = 'ridge';
                        console.log(`[HipLineController] Hip line ${i} intersects RIDGE at distance ${distance.toFixed(2)}`);
                    }
                }
            }

            // ƯU TIÊN 2: Nếu không gặp ridge, tìm giao điểm với hip lines khác
            if (!closestIntersection) {
                for (let j = 0; j < hipLines.length; j++) {
                    if (i === j) continue;
                    // REMOVED: if (j <= i) continue; -> Check toàn bộ các cặp

                    const otherLine = hipLines[j];
                    const intersection = this.findLineIntersection(
                        currentLine.start,
                        currentLine.end,
                        otherLine.start,
                        otherLine.end
                    );

                    if (intersection) {
                        const distance = this.distance(currentLine.start, intersection);
                        if (distance > minDistanceThreshold && distance < minDistance) {
                            minDistance = distance;
                            closestIntersection = intersection;
                            intersectionType = 'hip';
                        }
                    }
                }
            }

            // Cắt ngắn hoặc dùng CLIP TO POLYGON
            if (closestIntersection && minDistance !== Infinity) {
                trimmedLines.push({
                    start: currentLine.start,
                    end: closestIntersection,
                    angle: currentLine.angle
                });
                console.log(`[HipLineController] Hip line ${i} trimmed at ${intersectionType}, length: ${minDistance.toFixed(2)}`);
            } else {
                // Nếu không có giao điểm hợp lệ, tìm giao điểm với cạnh đối diện của polygon
                const polygonIntersection = this.findClosestPolygonIntersection(currentLine.start, currentLine.end, polygonVertices);

                if (polygonIntersection) {
                    const dist = this.distance(currentLine.start, polygonIntersection);
                    trimmedLines.push({
                        start: currentLine.start,
                        end: polygonIntersection,
                        angle: currentLine.angle
                    });
                    console.log(`[HipLineController] Hip line ${i} clipped to polygon at distance ${dist.toFixed(2)}`);
                } else {
                    console.warn(`[HipLineController] Hip line ${i} has NO intersection, fallback to default`);
                    const defaultLength = 5000;
                    const dx = currentLine.end.x - currentLine.start.x;
                    const dy = currentLine.end.y - currentLine.start.y;
                    const len = Math.sqrt(dx * dx + dy * dy);

                    trimmedLines.push({
                        start: currentLine.start,
                        end: {
                            x: currentLine.start.x + (dx / len) * defaultLength,
                            y: currentLine.start.y + (dy / len) * defaultLength
                        },
                        angle: currentLine.angle
                    });
                }
            }
        }

        return trimmedLines;
    }

    /**
   * Tìm giao điểm của hai đoạn thẳng (hoặc rays)
   * Khi tìm giao điểm của hip lines, coi chúng như rays (tia) từ start point
   */
    private findLineIntersection(
        p1: Point,
        p2: Point,
        p3: Point,
        p4: Point
    ): Point | null {
        const x1 = p1.x, y1 = p1.y;
        const x2 = p2.x, y2 = p2.y;
        const x3 = p3.x, y3 = p3.y;
        const x4 = p4.x, y4 = p4.y;

        const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);

        if (Math.abs(denominator) < 0.0001) {
            // Các đường thẳng song song hoặc trùng nhau
            return null;
        }

        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;
        const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

        // Kiểm tra giao điểm như RAY intersection (tia từ p1 theo hướng p2)
        // Chỉ cần giao điểm nằm ở phía trước cả hai điểm bắt đầu (t >= 0 và u >= 0)
        // Không giới hạn t <= 1 và u <= 1 vì hip lines được coi như tia vô hạn
        if (t >= 0 && u >= 0) {
            return {
                x: x1 + t * (x2 - x1),
                y: y1 + t * (y2 - y1)
            };
        }

        return null;
    }

    /**
     * Tìm giao điểm của tia (p1->p2) và đoạn thẳng (p3-p4)
     * t >= 0 (tia), 0 <= u <= 1 (đoạn thẳng)
     */
    private findRaySegmentIntersection(
        p1: Point,
        p2: Point,
        p3: Point,
        p4: Point
    ): Point | null {
        const x1 = p1.x, y1 = p1.y;
        const x2 = p2.x, y2 = p2.y;
        const x3 = p3.x, y3 = p3.y;
        const x4 = p4.x, y4 = p4.y;

        const denominator = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);

        if (Math.abs(denominator) < 0.0001) {
            return null;
        }

        const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denominator;
        const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denominator;

        // t >= 0 (ray direction), 0 <= u <= 1 (segment bounds)
        if (t >= 0 && u >= 0 && u <= 1) {
            return {
                x: x1 + t * (x2 - x1),
                y: y1 + t * (y2 - y1)
            };
        }

        return null;
    }

    /**
     * Tìm giao điểm gần nhất của tia hip line với các cạnh của polygon
     * (Không tính cạnh kề với điểm bắt đầu)
     */
    private findClosestPolygonIntersection(rayStart: Point, rayEnd: Point, polygon: Point[]): Point | null {
        let closestPoint: Point | null = null;
        let minDist = Infinity;

        for (let i = 0; i < polygon.length; i++) {
            const p1 = polygon[i];
            const p2 = polygon[(i + 1) % polygon.length];

            // Bỏ qua các cạnh chứa điểm bắt đầu của ray (cạnh kề)
            // Dùng threshold nhỏ để so sánh
            if (this.distance(rayStart, p1) < 0.1 || this.distance(rayStart, p2) < 0.1) {
                continue;
            }

            const intersection = this.findRaySegmentIntersection(rayStart, rayEnd, p1, p2);
            if (intersection) {
                const dist = this.distance(rayStart, intersection);
                if (dist < minDist) {
                    minDist = dist;
                    closestPoint = intersection;
                }
            }
        }

        return closestPoint;
    }

    /**
     * Tính khoảng cách giữa hai điểm
     */
    public distance(p1: Point, p2: Point): number {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    /**
     * Lấy danh sách hip lines hiện tại
     */
    public getHipLines(): HipLine[] {
        return this.hipLines;
    }

    /**
     * Xóa tất cả hip lines
     */
    public clear(): void {
        this.hipLines = [];
    }

    /**
     * Vẽ hip lines lên canvas
     */
    public draw(
        ctx: CanvasRenderingContext2D,
        options: {
            strokeStyle?: string;
            lineWidth?: number;
            lineDash?: number[];
        } = {}
    ): void {
        const {
            strokeStyle = '#FF6B00',
            lineWidth = 2,
            lineDash = []
        } = options;

        ctx.save();
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.setLineDash(lineDash);

        for (const hipLine of this.hipLines) {
            ctx.beginPath();
            ctx.moveTo(hipLine.start.x, hipLine.start.y);
            ctx.lineTo(hipLine.end.x, hipLine.end.y);
            ctx.stroke();
        }

        ctx.restore();
    }
}
