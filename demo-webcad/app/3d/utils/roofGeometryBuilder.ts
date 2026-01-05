/**
 * Roof Geometry Builder
 * Chuyển đổi polygon 2D thành 3D roof geometry với độ cao (rise)
 */

import * as THREE from 'three';

export interface Point2D {
    x: number;
    y: number;
}

export interface Point3D {
    x: number;
    y: number;
    z: number;
}

export interface RidgeLine {
    start: Point2D;
    end: Point2D;
    length: number;
}

export interface HipLine {
    start: Point2D;
    end: Point2D;
    angle: number;
}

export interface RoofData {
    polygon: Point2D[]; // Original polygon (blue line)
    offsetPolygon?: Point2D[]; // Offset polygon with overhang (red line)
    overhang: number; // mm
    run: number; // mm
    rise: number; // mm
    style: 'shed' | 'gable' | 'flat' | 'hip';
    shedDirection?: 'down' | 'up' | 'right' | 'left';
    ridgeLine?: RidgeLine;
    hipLines?: HipLine[];
}

export class RoofGeometryBuilder {
    private scale: number = 0.1; // Scale down for better viewing in 3D

    constructor(scale?: number) {
        if (scale) this.scale = scale;
    }

    /**
     * Tính toán slope (độ dốc) từ run và rise
     */
    private calculateSlope(run: number, rise: number): number {
        if (run === 0) return 0;
        return rise / run;
    }

    /**
     * Tạo 3D mesh cho flat roof (mái phẳng)
     */
    private buildFlatRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.offsetPolygon || data.polygon;

        // Create base vertices at ground level (y = 0)
        const baseVertices = polygon.map(p => new THREE.Vector3(
            p.x * this.scale,
            0,
            -p.y * this.scale
        ));

        // Create flat surface
        if (baseVertices.length >= 3) {
            const shape = new THREE.Shape();
            shape.moveTo(baseVertices[0].x, baseVertices[0].z);
            for (let i = 1; i < baseVertices.length; i++) {
                shape.lineTo(baseVertices[i].x, baseVertices[i].z);
            }

            const geometry = new THREE.ShapeGeometry(shape);
            const material = new THREE.MeshStandardMaterial({
                color: 0x8b4513,
                side: THREE.DoubleSide,
                transparent: false,
                opacity: 1
            });
            const mesh = new THREE.Mesh(geometry, material);
            mesh.rotation.x = -Math.PI / 2;
            mesh.position.y = 0.1; // Slightly above ground
            group.add(mesh);

            // Add outline
            const outlineGeometry = new THREE.BufferGeometry().setFromPoints(baseVertices);
            const outlineMaterial = new THREE.LineBasicMaterial({ color: 0xff0000, linewidth: 2 });
            const outline = new THREE.LineLoop(outlineGeometry, outlineMaterial);
            outline.position.y = 0.2;
            group.add(outline);
        }

        return group;
    }

    /**
     * Tạo 3D mesh cho shed roof (mái đổ)
     * Một cạnh cao, một cạnh thấp
     */
    private buildShedRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.offsetPolygon || data.polygon;
        const slope = this.calculateSlope(data.run, data.rise);

        console.log('[3D] Building shed roof, slope:', slope, 'direction:', data.shedDirection);

        // Tính bounding box để xác định hướng
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        polygon.forEach(p => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });

        const width = maxX - minX;
        const depth = maxY - minY;

        // Tạo vertices với độ cao dựa trên shed direction
        const vertices: THREE.Vector3[] = [];

        polygon.forEach(p => {
            let height = 0;

            switch (data.shedDirection) {
                case 'down':
                    // Cao ở phía trên (minY), thấp ở phía dưới (maxY)
                    height = ((maxY - p.y) / depth) * data.rise * this.scale;
                    break;
                case 'up':
                    // Thấp ở phía trên (minY), cao ở phía dưới (maxY)
                    height = ((p.y - minY) / depth) * data.rise * this.scale;
                    break;
                case 'right':
                    // Cao ở phía trái (minX), thấp ở phía phải (maxX)
                    height = ((maxX - p.x) / width) * data.rise * this.scale;
                    break;
                case 'left':
                    // Thấp ở phía trái (minX), cao ở phía phải (maxX)
                    height = ((p.x - minX) / width) * data.rise * this.scale;
                    break;
                default:
                    height = 0;
            }

            vertices.push(new THREE.Vector3(
                p.x * this.scale,
                height,
                -p.y * this.scale
            ));
        });

        console.log('[3D] Shed roof vertices sample:', vertices.slice(0, 2));

        // Create roof surface
        if (vertices.length >= 3) {
            // Tạo geometry từ vertices
            const positions: number[] = [];
            const indices: number[] = [];

            // Add base vertices (ground level)
            polygon.forEach(p => {
                positions.push(p.x * this.scale, 0, -p.y * this.scale);
            });

            // Add top vertices (with height)
            vertices.forEach(v => {
                positions.push(v.x, v.y, v.z);
            });

            const n = polygon.length;

            // Create top face (triangulate)
            for (let i = 1; i < n - 1; i++) {
                indices.push(n, n + i, n + i + 1);
            }

            // Create side faces
            for (let i = 0; i < n; i++) {
                const next = (i + 1) % n;
                // Two triangles per side
                indices.push(i, next, n + i);
                indices.push(next, n + next, n + i);
            }

            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();

            const material = new THREE.MeshStandardMaterial({
                color: 0xa0522d,
                side: THREE.DoubleSide,
            });

            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            // Add wireframe
            const wireframe = new THREE.WireframeGeometry(geometry);
            const line = new THREE.LineSegments(wireframe, new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 1 }));
            group.add(line);
        }

        return group;
    }

    /**
     * Tạo 3D mesh cho gable roof (mái 2 mặt đối xứng)
     * Ridge line ở giữa, 2 bên dốc xuống
     */
    private buildGableRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.offsetPolygon || data.polygon;

        // Nếu có ridge line, sử dụng nó để tính độ cao
        if (data.ridgeLine) {
            const ridgeHeight = data.rise * this.scale;

            // Tạo vertices với độ cao dựa trên khoảng cách đến ridge line
            const vertices: THREE.Vector3[] = [];

            polygon.forEach(p => {
                // Tính khoảng cách từ điểm đến ridge line
                const dist = this.distanceToLineSegment(
                    p,
                    data.ridgeLine!.start,
                    data.ridgeLine!.end
                );

                // Độ cao giảm dần theo khoảng cách
                const height = Math.max(0, ridgeHeight - (dist * this.scale * this.calculateSlope(data.run, data.rise)));

                vertices.push(new THREE.Vector3(
                    p.x * this.scale,
                    height,
                    -p.y * this.scale
                ));
            });

            // Create roof surface (similar to shed roof logic)
            const positions: number[] = [];
            const indices: number[] = [];

            polygon.forEach(p => {
                positions.push(p.x * this.scale, 0, -p.y * this.scale);
            });

            vertices.forEach(v => {
                positions.push(v.x, v.y, v.z);
            });

            const n = polygon.length;

            for (let i = 1; i < n - 1; i++) {
                indices.push(n, n + i, n + i + 1);
            }

            for (let i = 0; i < n; i++) {
                const next = (i + 1) % n;
                indices.push(i, next, n + i);
                indices.push(next, n + next, n + i);
            }

            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();

            const material = new THREE.MeshStandardMaterial({
                color: 0xa0522d,
                side: THREE.DoubleSide,
            });

            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            // Draw ridge line in 3D
            const ridgeVertices = [
                new THREE.Vector3(
                    data.ridgeLine.start.x * this.scale,
                    ridgeHeight,
                    -data.ridgeLine.start.y * this.scale
                ),
                new THREE.Vector3(
                    data.ridgeLine.end.x * this.scale,
                    ridgeHeight,
                    -data.ridgeLine.end.y * this.scale
                )
            ];

            const ridgeGeometry = new THREE.BufferGeometry().setFromPoints(ridgeVertices);
            const ridgeMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 3 });
            const ridgeLine = new THREE.Line(ridgeGeometry, ridgeMaterial);
            group.add(ridgeLine);
        } else {
            // Fallback to simple peaked roof
            console.warn('[3D] No ridge line data, using flat roof instead');
            return this.buildFlatRoof(data);
        }

        return group;
    }

    /**
     * Tạo 3D mesh cho hip roof (mái 4 mặt)
     */
    private buildHipRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.offsetPolygon || data.polygon;

        // Similar to gable but with hip lines
        if (data.ridgeLine && data.hipLines) {
            const ridgeHeight = data.rise * this.scale;
            const slope = this.calculateSlope(data.run, data.rise);

            const vertices: THREE.Vector3[] = [];

            polygon.forEach(p => {
                // Calculate height based on distance to ridge line
                let height = ridgeHeight;

                // Find minimum distance to ridge or hip lines
                const distToRidge = this.distanceToLineSegment(
                    p,
                    data.ridgeLine!.start,
                    data.ridgeLine!.end
                );

                let minDist = distToRidge;

                // Check distance to hip lines
                if (data.hipLines) {
                    data.hipLines.forEach(hipLine => {
                        const distToHip = this.distanceToLineSegment(p, hipLine.start, hipLine.end);
                        minDist = Math.min(minDist, distToHip);
                    });
                }

                // Height decreases with distance
                height = Math.max(0, ridgeHeight - (minDist * this.scale * slope));

                vertices.push(new THREE.Vector3(
                    p.x * this.scale,
                    height,
                    -p.y * this.scale
                ));
            });

            // Create geometry
            const positions: number[] = [];
            const indices: number[] = [];

            polygon.forEach(p => {
                positions.push(p.x * this.scale, 0, -p.y * this.scale);
            });

            vertices.forEach(v => {
                positions.push(v.x, v.y, v.z);
            });

            const n = polygon.length;

            for (let i = 1; i < n - 1; i++) {
                indices.push(n, n + i, n + i + 1);
            }

            for (let i = 0; i < n; i++) {
                const next = (i + 1) % n;
                indices.push(i, next, n + i);
                indices.push(next, n + next, n + i);
            }

            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            geometry.setIndex(indices);
            geometry.computeVertexNormals();

            const material = new THREE.MeshStandardMaterial({
                color: 0xa0522d,
                side: THREE.DoubleSide,
            });

            const mesh = new THREE.Mesh(geometry, material);
            group.add(mesh);

            // Draw ridge line
            const ridgeVertices = [
                new THREE.Vector3(
                    data.ridgeLine.start.x * this.scale,
                    ridgeHeight,
                    -data.ridgeLine.start.y * this.scale
                ),
                new THREE.Vector3(
                    data.ridgeLine.end.x * this.scale,
                    ridgeHeight,
                    -data.ridgeLine.end.y * this.scale
                )
            ];

            const ridgeGeometry = new THREE.BufferGeometry().setFromPoints(ridgeVertices);
            const ridgeMaterial = new THREE.LineBasicMaterial({ color: 0x00ff00, linewidth: 3 });
            const ridgeLine = new THREE.Line(ridgeGeometry, ridgeMaterial);
            group.add(ridgeLine);

            // Draw hip lines
            if (data.hipLines) {
                data.hipLines.forEach(hipLine => {
                    // Calculate heights for hip line endpoints
                    const startDist = this.distanceToLineSegment(
                        hipLine.start,
                        data.ridgeLine!.start,
                        data.ridgeLine!.end
                    );
                    const endDist = this.distanceToLineSegment(
                        hipLine.end,
                        data.ridgeLine!.start,
                        data.ridgeLine!.end
                    );

                    const startHeight = Math.max(0, ridgeHeight - (startDist * this.scale * slope));
                    const endHeight = Math.max(0, ridgeHeight - (endDist * this.scale * slope));

                    const hipVertices = [
                        new THREE.Vector3(
                            hipLine.start.x * this.scale,
                            startHeight,
                            -hipLine.start.y * this.scale
                        ),
                        new THREE.Vector3(
                            hipLine.end.x * this.scale,
                            endHeight,
                            -hipLine.end.y * this.scale
                        )
                    ];

                    const hipGeometry = new THREE.BufferGeometry().setFromPoints(hipVertices);
                    const hipMaterial = new THREE.LineBasicMaterial({ color: 0xff6b00, linewidth: 2 });
                    const hipLineObj = new THREE.Line(hipGeometry, hipMaterial);
                    group.add(hipLineObj);
                });
            }
        } else {
            console.warn('[3D] No ridge/hip line data, using flat roof instead');
            return this.buildFlatRoof(data);
        }

        return group;
    }

    /**
     * Main method: Build 3D roof từ data
     */
    public buildRoof(data: RoofData): THREE.Group {
        console.log('[3D] Building roof with style:', data.style);
        console.log('[3D] Rise:', data.rise, 'Run:', data.run);

        switch (data.style) {
            case 'flat':
                return this.buildFlatRoof(data);
            case 'shed':
                return this.buildShedRoof(data);
            // Both gable and hip-gable use complex geometry with ridge/hip lines if available
            // If strictly gable with no hips, it might fall back to buildGableRoof logic inside buildHipGableRoof or we can explicit mapping
            case 'gable':
                // // Check if we have hip lines. If yes, it's a complex gable (or hip).
                // if (data.hipLines && data.hipLines.length > 0) {
                //     return this.buildHipRoof(data);
                // }
                return this.buildGableRoof(data);
            case 'hip':
                // return this.buildHipRoof(data);
                console.log('[3D] Building hip roof');
            default:
                console.warn('[3D] Unknown roof style:', data.style);
                return this.buildFlatRoof(data);
        }
    }

    /**
     * Helper: Tính khoảng cách từ điểm đến đoạn thẳng
     */
    private distanceToLineSegment(point: Point2D, lineStart: Point2D, lineEnd: Point2D): number {
        const A = point.x - lineStart.x;
        const B = point.y - lineStart.y;
        const C = lineEnd.x - lineStart.x;
        const D = lineEnd.y - lineStart.y;

        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;

        if (lenSq !== 0) {
            param = dot / lenSq;
        }

        let xx, yy;

        if (param < 0) {
            xx = lineStart.x;
            yy = lineStart.y;
        } else if (param > 1) {
            xx = lineEnd.x;
            yy = lineEnd.y;
        } else {
            xx = lineStart.x + param * C;
            yy = lineStart.y + param * D;
        }

        const dx = point.x - xx;
        const dy = point.y - yy;

        return Math.sqrt(dx * dx + dy * dy);
    }
}
