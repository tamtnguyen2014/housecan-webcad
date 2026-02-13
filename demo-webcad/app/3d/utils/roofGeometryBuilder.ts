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

export interface RoofFace {
    points: Point2D[];
    edgeIndex: number;
}

export interface RoofData {
    polygon: Point2D[]; // Original polygon (blue line)
    offsetPolygon?: Point2D[]; // Offset polygon with overhang (red line)
    overhang: number; // mm
    run: number; // mm
    rise: number; // mm
    style: 'shed' | 'gable' | 'flat' | 'hip' | 'irimoya';
    shedDirection?: 'down' | 'up' | 'right' | 'left';
    ridgeLine?: RidgeLine;
    hipLines?: HipLine[];
    faces?: RoofFace[];
    irimoyaRatio?: number; // 0 to 1, default 0.5
    hasChidori?: boolean;
}

export class RoofGeometryBuilder {
    private thickness: number = 0.1; // 100mm default thickness
    private materials: {
        base: THREE.MeshStandardMaterial;
        slope: THREE.MeshStandardMaterial;
        top: THREE.MeshStandardMaterial;
        ridgeLine: THREE.LineBasicMaterial;
        hipLine: THREE.LineBasicMaterial;
    };

    constructor(useWhiteMode: boolean = false) {
        if (useWhiteMode) {
            this.materials = {
                base: new THREE.MeshStandardMaterial({
                    color: 0xE5E5E5, // Light Grey / Clay
                    side: THREE.DoubleSide
                }),
                slope: new THREE.MeshStandardMaterial({
                    color: 0xE5E5E5, // Light Grey / Clay
                    side: THREE.DoubleSide
                }),
                top: new THREE.MeshStandardMaterial({
                    color: 0xE5E5E5, // Light Grey / Clay
                    side: THREE.DoubleSide
                }),
                ridgeLine: new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 2 }), // Black
                hipLine: new THREE.LineBasicMaterial({ color: 0x000000, linewidth: 2 }) // Black
            };
        } else {
            this.materials = {
                base: new THREE.MeshStandardMaterial({
                    color: 0x2196F3, // Blue
                    transparent: true,
                    opacity: 0.9,
                    side: THREE.DoubleSide
                }),
                slope: new THREE.MeshStandardMaterial({
                    color: 0x4CAF50, // Green
                    transparent: true,
                    opacity: 0.9,
                    side: THREE.DoubleSide
                }),
                top: new THREE.MeshStandardMaterial({
                    color: 0x333333, // Dark Grey
                    transparent: true,
                    opacity: 0.9,
                    side: THREE.DoubleSide
                }),
                ridgeLine: new THREE.LineBasicMaterial({ color: 0xFF0000, linewidth: 2 }),
                hipLine: new THREE.LineBasicMaterial({ color: 0xFF5722, linewidth: 2 })
            };
        }
    }

    /**
     * Main method: Build 3D roof từ data
     */
    public buildRoof(data: RoofData): THREE.Group {
        console.log('[3D Builder] Building roof style:', data.style);
        switch (data.style) {
            case 'flat':
                return this.buildFlatRoof(data);
            case 'shed':
                return this.buildShedRoof(data);
            case 'gable':
                return this.buildGableRoof(data);
            case 'hip':
                return this.buildHipRoof(data);
            case 'irimoya':
                console.log('[3D Builder] Irimoya style selected, using Hip roof approximation');
                return this.buildirimoyaRoof(data);
            default:
                console.warn('[3D Builder] Unknown style, defaulting to flat');
                return this.buildFlatRoof(data);
        }
    }

    // --- BUILDERS ---

    /**
     * Creates the base walls (shape under the roof)
     */
    private buildBaseWalls(polygon: Point2D[], riseHeight: number, thickness: number): THREE.Mesh {
        const polyArea = this.getPolygonArea(polygon);
        const pOff1 = this.getOffsetPolygon(polygon, thickness);
        const pOff2 = this.getOffsetPolygon(polygon, -thickness);
        const innerPoly = this.getPolygonArea(pOff1) < polyArea ? pOff1 : pOff2;

        const wallShape = new THREE.Shape();
        polygon.forEach((p, i) => {
            if (i === 0) wallShape.moveTo(p.x, -p.y);
            else wallShape.lineTo(p.x, -p.y);
        });
        wallShape.closePath();

        const innerPath = new THREE.Path();
        innerPoly.forEach((p, i) => {
            if (i === 0) innerPath.moveTo(p.x, -p.y);
            else innerPath.lineTo(p.x, -p.y);
        });
        innerPath.closePath();
        wallShape.holes.push(innerPath);

        const wallGeom = new THREE.ExtrudeGeometry(wallShape, { depth: riseHeight, bevelEnabled: false });
        // Transform to match 3D world coords
        const wallMesh = new THREE.Mesh(wallGeom, this.materials.base);
        wallMesh.rotation.x = Math.PI / 2;
        wallMesh.geometry.translate(0, 0, -riseHeight);
        wallMesh.geometry.rotateX(Math.PI / 2);
        wallMesh.rotation.set(0, 0, 0); // Cleanup rotation
        return wallMesh;
    }

    private buildFlatRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.offsetPolygon || data.polygon;
        const thickness = this.thickness;
        const riseHeight = data.rise / 1000;
        const overhangInMeters = data.overhang / 1000; // Convert mm to meters

        // Add Base Walls - use inner polygon (subtract overhang)
        if (riseHeight > 0) {
            // Create inner polygon by offsetting inward by overhang amount
            const innerWallPolygon = this.getOffsetPolygon(data.polygon, -overhangInMeters);
            const walls = this.buildBaseWalls(innerWallPolygon, riseHeight, thickness);
            group.add(walls);
        }

        // Simple extrusion for flat roof
        const shape = new THREE.Shape();
        polygon.forEach((p, i) => {
            if (i === 0) shape.moveTo(p.x, -p.y);
            else shape.lineTo(p.x, -p.y);
        });
        shape.closePath();

        const geometry = new THREE.ExtrudeGeometry(shape, {
            depth: thickness,
            bevelEnabled: false
        });

        // Rotate to horizontal (XZ plane)
        geometry.rotateX(Math.PI / 2);

        // Lift slightly to sit on top of walls
        const elevation = data.rise / 1000;
        geometry.translate(0, elevation, 0);

        const mesh = new THREE.Mesh(geometry, this.materials.top);
        group.add(mesh);

        return group;
    }

    private buildShedRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.polygon;
        // Units in page.tsx were mm / 1000 => meters. 
        const runHeight = data.run / 1000;
        const riseHeight = data.rise / 1000;
        const thickness = this.thickness;
        const overhangInMeters = data.overhang / 1000; // Convert mm to meters

        // Create inner polygon for walls (subtract overhang)
        const innerWallPolygon = this.getOffsetPolygon(polygon, -overhangInMeters);

        // Bounding Box - use inner wall polygon for proper measurements
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        innerWallPolygon.forEach(p => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });
        const width = maxX - minX;
        const depth = maxY - minY;

        const getSlopeHeight = (x: number, y: number) => {
            let heightRatio = 0;
            switch (data.shedDirection || 'up') {
                case 'up': heightRatio = (y - minY) / depth; break;
                case 'down': heightRatio = (maxY - y) / depth; break;
                case 'right': heightRatio = (maxX - x) / width; break;
                case 'left': heightRatio = (x - minX) / width; break;
            }
            return heightRatio * runHeight;
        };

        // Use inner wall polygon for wall construction
        const polyAreaShed = this.getPolygonArea(innerWallPolygon);
        const pOff1Shed = this.getOffsetPolygon(innerWallPolygon, thickness);
        const pOff2Shed = this.getOffsetPolygon(innerWallPolygon, -thickness);
        const innerPolyShed = this.getPolygonArea(pOff1Shed) < polyAreaShed ? pOff1Shed : pOff2Shed;

        const shedWallPos: number[] = [];
        const pushShedQuad = (v1: any, v2: any, v3: any, v4: any) => {
            shedWallPos.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
            shedWallPos.push(v1.x, v1.y, v1.z, v3.x, v3.y, v3.z, v4.x, v4.y, v4.z);
        };

        for (let i = 0; i < innerWallPolygon.length; i++) {
            const curr = innerWallPolygon[i];
            const next = innerWallPolygon[(i + 1) % innerWallPolygon.length];
            const currIn = innerPolyShed[i];
            const nextIn = innerPolyShed[(i + 1) % innerPolyShed.length];

            const h_out_c = getSlopeHeight(curr.x, curr.y) + riseHeight;
            const h_out_n = getSlopeHeight(next.x, next.y) + riseHeight;
            const h_in_c = getSlopeHeight(currIn.x, currIn.y) + riseHeight;
            const h_in_n = getSlopeHeight(nextIn.x, nextIn.y) + riseHeight;

            const v_out_c_bot = { x: curr.x, y: 0, z: -curr.y };
            const v_out_n_bot = { x: next.x, y: 0, z: -next.y };
            const v_out_c_top = { x: curr.x, y: h_out_c, z: -curr.y };
            const v_out_n_top = { x: next.x, y: h_out_n, z: -next.y };

            const v_in_c_bot = { x: currIn.x, y: 0, z: -currIn.y };
            const v_in_n_bot = { x: nextIn.x, y: 0, z: -nextIn.y };
            const v_in_c_top = { x: currIn.x, y: h_in_c, z: -currIn.y };
            const v_in_n_top = { x: nextIn.x, y: h_in_n, z: -nextIn.y };

            // Outer Face
            pushShedQuad(v_out_c_bot, v_out_n_bot, v_out_n_top, v_out_c_top);
            // Inner Face
            pushShedQuad(v_in_n_bot, v_in_c_bot, v_in_c_top, v_in_n_top);
            // Bottom Rim
            pushShedQuad(v_out_n_bot, v_out_c_bot, v_in_c_bot, v_in_n_bot);
        }

        const shedWallGeom = new THREE.BufferGeometry();
        shedWallGeom.setAttribute('position', new THREE.Float32BufferAttribute(shedWallPos, 3));
        shedWallGeom.computeVertexNormals();
        const shedWallMesh = new THREE.Mesh(shedWallGeom, this.materials.base);
        group.add(shedWallMesh);

        // Top Slab
        const pa = { x: minX, y: minY, h: getSlopeHeight(minX, minY) + riseHeight };
        const pb = { x: maxX, y: minY, h: getSlopeHeight(maxX, minY) + riseHeight };
        const pc = { x: minX, y: maxY, h: getSlopeHeight(minX, maxY) + riseHeight };
        const va = new THREE.Vector3(pb.x - pa.x, pb.h - pa.h, -(pb.y - pa.y));
        const vb = new THREE.Vector3(pc.x - pa.x, pc.h - pa.h, -(pc.y - pa.y));
        const normal = new THREE.Vector3().crossVectors(va, vb).normalize();
        if (normal.y < 0) normal.negate();

        const bottomVs: THREE.Vector3[] = [];
        const topVs: THREE.Vector3[] = [];
        // Use original polygon for roof top surface (with overhang)
        polygon.forEach(p => {
            const h = getSlopeHeight(p.x, p.y) + riseHeight;
            const vBottom = new THREE.Vector3(p.x, h, -p.y);
            const vTop = vBottom.clone().add(normal.clone().multiplyScalar(thickness));
            bottomVs.push(vBottom);
            topVs.push(vTop);
        });

        const slabGeometry = this.createSlabGeometry(bottomVs, topVs, polygon);
        const slabMesh = new THREE.Mesh(slabGeometry, this.materials.top);
        group.add(slabMesh);

        return group;
    }

    private buildirimoyaRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.polygon; // Blue (Inner) - for walls
        const roofPolygon = data.offsetPolygon || data.polygon; // Red (Outer) - for roof surface

        const runHeight = data.run / 1000;
        const riseHeight = data.rise / 1000;
        const thickness = this.thickness;
        const overhangInMeters = data.overhang / 1000;

        // 1. Base Walls (Standard)
        const innerWallPolygon = this.getOffsetPolygon(polygon, -overhangInMeters);
        const wallMesh = this.buildBaseWalls(innerWallPolygon, riseHeight, thickness);
        group.add(wallMesh);

        // 2. Irimoya Construction
        const ridgeLine = data.ridgeLine;
        if (!ridgeLine) {
            console.warn('[Irimoya] No ridge line found, falling back to flat');
            return this.buildFlatRoof(data);
        }

        // Determine Orientation and Dimensions
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        roofPolygon.forEach(p => {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        });
        const width = maxX - minX;
        const length = maxY - minY;
        const isHorizontalRidge = Math.abs(ridgeLine.start.y - ridgeLine.end.y) < 0.1;
        const roofWidth = isHorizontalRidge ? length : width; // Dimension perpendicular to ridge
        const roofHalfWidth = roofWidth / 2;

        // Inset configuration (Procedural based on Height/Slope)
        // We define the "Skirt Height" as a ratio of the total roof rise.
        const skirtRatio = data.irimoyaRatio !== undefined ? data.irimoyaRatio : 0.5; // Standard Irimoya proportion
        const inset = roofHalfWidth * skirtRatio;

        // Clone and Inset Ridge Points
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;

        // Initialize as Full Gable Ridge
        const rStart = { x: 0, y: 0 };
        const rEnd = { x: 0, y: 0 };

        if (isHorizontalRidge) {
            // Full Width (Left to Right)
            rStart.x = minX; rStart.y = cy;
            rEnd.x = maxX; rEnd.y = cy;

            // Apply Inset
            rStart.x += inset;
            rEnd.x -= inset;
        } else {
            // Full Length (Top to Bottom)
            rStart.x = cx; rStart.y = minY;
            rEnd.x = cx; rEnd.y = maxY;

            // Apply Inset
            rStart.y += inset;
            rEnd.y -= inset;
        }

        const ridgeZ = riseHeight + runHeight;
        // Re-calculate skirt top height explicitly from inset (back-verification)
        const skirtTopZ = riseHeight + runHeight * (inset / roofHalfWidth);

        // Calculate Half-Width at Gable Base Line (Horizontal width of the gable triangle base)
        const drop = (riseHeight + runHeight) - skirtTopZ;
        const slope = runHeight / roofHalfWidth;
        const halfWidthAtGable = drop / slope;

        // Vector calculations for Gable Base
        const rStart3D = new THREE.Vector3(rStart.x, ridgeZ, -rStart.y);
        const rEnd3D = new THREE.Vector3(rEnd.x, ridgeZ, -rEnd.y);

        const dir = new THREE.Vector2(rEnd.x - rStart.x, rEnd.y - rStart.y).normalize();
        const perp = new THREE.Vector2(-dir.y, dir.x); // Perpendicular to ridge

        // The 4 Corners of the Gable Base (Inner Rectangle at Skirt Top)
        const gStartLeft = new THREE.Vector3(rStart.x + perp.x * halfWidthAtGable, skirtTopZ, -(rStart.y + perp.y * halfWidthAtGable));
        const gStartRight = new THREE.Vector3(rStart.x - perp.x * halfWidthAtGable, skirtTopZ, -(rStart.y - perp.y * halfWidthAtGable));
        const gEndRight = new THREE.Vector3(rEnd.x - perp.x * halfWidthAtGable, skirtTopZ, -(rEnd.y - perp.y * halfWidthAtGable));
        const gEndLeft = new THREE.Vector3(rEnd.x + perp.x * halfWidthAtGable, skirtTopZ, -(rEnd.y + perp.y * halfWidthAtGable));

        // Gable Faces (Vertical Triangles)
        const gableMat = this.materials.base;
        // Face 1: Start
        {
            const geom = new THREE.BufferGeometry().setFromPoints([rStart3D, gStartLeft, gStartRight, rStart3D]);
            geom.computeVertexNormals();
            group.add(new THREE.Mesh(geom, gableMat));
        }
        // Face 2: End
        {
            const geom = new THREE.BufferGeometry().setFromPoints([rEnd3D, gEndRight, gEndLeft, rEnd3D]);
            geom.computeVertexNormals();
            group.add(new THREE.Mesh(geom, gableMat));
        }

        // --- MAP ROOF CORNERS TO GABLE CORNERS ---
        const gableBaseCorners = [gStartLeft, gStartRight, gEndRight, gEndLeft];

        // Find closest roof polygon point for each gable point (ignoring Z)
        const roofCornersMapped = gableBaseCorners.map(gp => {
            let closePt = null;
            let minD = Infinity;
            roofPolygon.forEach(p => {
                const corner3D = new THREE.Vector3(p.x, riseHeight, -p.y);
                const d = Math.pow(gp.x - corner3D.x, 2) + Math.pow(gp.z - corner3D.z, 2);
                if (d < minD) { minD = d; closePt = corner3D; }
            });
            return closePt!;
        });

        const [cStartLeft, cStartRight, cEndRight, cEndLeft] = roofCornersMapped;

        // Construct Faces (Split to respect Hip and Ridge structure)

        // 1. Skirt Start (Trapezoid: cStartLeft, cStartRight, gStartRight, gStartLeft)
        // This is the "End" Skirt.
        this.createPanel([cStartLeft, cStartRight, gStartRight, gStartLeft], group, thickness);

        // 2. Skirt End (Trapezoid: cEndRight, cEndLeft, gEndLeft, gEndRight)
        this.createPanel([cEndRight, cEndLeft, gEndLeft, gEndRight], group, thickness);

        // 3. Side Right (Split into Lower and Upper)
        // Lower Side (Skirt Level): cEndRight -> cStartRight -> gStartRight -> gEndRight
        this.createPanel([cEndRight, cStartRight, gStartRight, gEndRight], group, thickness);

        // Upper Side (Gable Level): gEndRight -> gStartRight -> rStart3D -> rEnd3D
        this.createPanel([gEndRight, gStartRight, rStart3D, rEnd3D], group, thickness);

        // 4. Side Left (Split into Lower and Upper)
        // Lower Side: cStartLeft -> cEndLeft -> gEndLeft -> gStartLeft
        this.createPanel([cStartLeft, cEndLeft, gEndLeft, gStartLeft], group, thickness);

        // Upper Side: gStartLeft -> gEndLeft -> rEnd3D -> rStart3D
        this.createPanel([gStartLeft, gEndLeft, rEnd3D, rStart3D], group, thickness);

        // Add Ridge Line Visual
        const rGeom = new THREE.BufferGeometry().setFromPoints([rStart3D, rEnd3D]);
        const rLine = new THREE.Line(rGeom, this.materials.ridgeLine);
        rLine.position.y += 0.05;
        group.add(rLine);

        // Chidori Hafu Option
        if (data.hasChidori) {
            this.addChidoriGable(group, data, riseHeight, runHeight);
        }

        return group;
    }

    /**
     * Adds a Chidori Hafu (Dormer Gable) to the roof group.
     * Rules enforced:
     * 1. Centered on axis (Symmetry).
     * 2. Slope matches Main Roof slope exactly.
     * 3. Ridge Height < Main Ridge Height.
     * 4. Intersects (cuts) correctly into the main roof.
     */
    private addChidoriGable(group: THREE.Group, data: RoofData, riseHeight: number, runHeight: number) {
        const polygon = data.offsetPolygon || data.polygon;
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        polygon.forEach(p => {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
        });

        const width = maxX - minX;
        const length = maxY - minY;
        const cx = (minX + maxX) / 2;

        // --- 1. Main Roof Topology Analysis ---
        // Assume Front is MinY. Distance from eaves to ridge (horizontal projection)
        // For standard hip/gable, this is length / 2 or width / 2 depending on orientation.
        // We use the 'length' (Y-axis) as the slope direction for the front face.
        const mainMaxDist = length / 2;
        // Slope Gradient (Standardized): Height / Horizontal_Distance
        const mainSlope = runHeight / mainMaxDist;

        // --- 2. Positioning (Clamp & Safety) ---
        // Move slightly lower (20% from eaves) to give more headroom
        const posRatio = 0.2;
        const distFromEaves = length * posRatio;
        const targetY = minY + distFromEaves;

        // Calculate Base Z at this position on the main roof
        const zBase = riseHeight + (distFromEaves * mainSlope);
        const zMainRidge = riseHeight + runHeight;

        // --- 3. Chidori Dimensions with Height Constraint ---
        // Target Width: ~30% of main roof width (reduced from 35% for better proportion)
        const targetWidth = width * 0.3;

        // Calculate Ideal Height based on Slope Matching
        // h_ideal = slope * (target_width / 2)
        const idealHeight = mainSlope * (targetWidth / 2);

        // Strict Height Limit: Must be at least 15% lower than main ridge
        // max_top_z = main_ridge_z - (roof_total_height * 0.15)
        const maxTopZ = zMainRidge - (runHeight * 0.15);
        const maxHeight = Math.max(0, maxTopZ - zBase);

        // Final Dimensions (Clamped)
        const chidoriHeight = Math.min(idealHeight, maxHeight);
        // Back-calculate width from the clamped height to maintain slope!
        // w = (h / slope) * 2
        const chidoriHalfWidth = chidoriHeight / mainSlope;
        const chidoriWidth = chidoriHalfWidth * 2;

        const zChidoriRidge = zBase + chidoriHeight;

        // --- 5. Intersection / Extrusion Depth ---
        // Since we strictly match the main roof slope, the intersection line forms a perfect 45-degree angle (in UV space)
        // on the plan view. The ridge intersection point is exactly 'halfWidth' behind the front face.
        // We use a tiny epsilon to ensure the seam is closed visually.
        const intersectionDepth = chidoriHalfWidth;

        // Vertices
        // Tip: Center, at Ridge Height, Front Face
        const tip = new THREE.Vector3(cx, zChidoriRidge, -targetY);
        // Left Base: Center - w/2, Base Height, Front Face
        const left = new THREE.Vector3(cx - chidoriHalfWidth, zBase, -targetY);
        // Right Base: Center + w/2, Base Height, Front Face
        const right = new THREE.Vector3(cx + chidoriHalfWidth, zBase, -targetY);

        // Tip Inner: The point where the Chidori ridge meets the Main Roof surface
        // Positioned back by intersectionDepth. Z remains the same (horizontal ridge).
        const tipIn = new THREE.Vector3(cx, zChidoriRidge, -(targetY + intersectionDepth));

        // Geometry construction

        // 1. Slopes (Roof Material - Dark Grey)
        const slopeGeom = new THREE.BufferGeometry();
        const slopeVerts: number[] = [];

        const pushSlopeTri = (v1: THREE.Vector3, v2: THREE.Vector3, v3: THREE.Vector3) => {
            slopeVerts.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
        };

        // Left Slope (Trimmed)
        pushSlopeTri(left, tip, tipIn);
        // Right Slope (Trimmed)
        pushSlopeTri(right, tipIn, tip);

        slopeGeom.setAttribute('position', new THREE.Float32BufferAttribute(slopeVerts, 3));
        slopeGeom.computeVertexNormals();
        const slopeMesh = new THREE.Mesh(slopeGeom, this.materials.top);
        group.add(slopeMesh);


        // 2. Front Face (Wall Material - Blue)
        const frontGeom = new THREE.BufferGeometry();
        const frontVerts: number[] = [];

        // Front Face Triangle
        frontVerts.push(left.x, left.y, left.z, right.x, right.y, right.z, tip.x, tip.y, tip.z);

        frontGeom.setAttribute('position', new THREE.Float32BufferAttribute(frontVerts, 3));
        frontGeom.computeVertexNormals();
        const frontMesh = new THREE.Mesh(frontGeom, this.materials.base); // Use base material for the triangular wall
        group.add(frontMesh);

        // --- Decoration ---

        // 1. Verge (Hafu) - Only slope edges, right on top of the front face edges.
        const vergePts = [left, tip, right];
        // Note: THREE.Line connects points in sequence, does not close loop unless LineLoop is used.
        // So this draws Left -> Tip -> Right. Correct.
        const vergeGeom = new THREE.BufferGeometry().setFromPoints(vergePts);
        const vergeLine = new THREE.Line(vergeGeom, new THREE.LineBasicMaterial({ color: 0xFFD700, linewidth: 3 }));
        // Offset slightly forward to prevent z-fighting
        vergeLine.position.z += 0.05;
        group.add(vergeLine);

        // 2. Gegyo (Pendant) - At Tip projection
        // Simple Diamond Shape
        const gegyoSize = chidoriWidth * 0.08;
        const gegyoCenter = new THREE.Vector3(tip.x, tip.y - gegyoSize, tip.z + 0.05);

        const gegyoPts = [
            new THREE.Vector3(gegyoCenter.x, gegyoCenter.y + gegyoSize / 2, gegyoCenter.z), // Top
            new THREE.Vector3(gegyoCenter.x - gegyoSize / 2, gegyoCenter.y, gegyoCenter.z), // Left
            new THREE.Vector3(gegyoCenter.x, gegyoCenter.y - gegyoSize, gegyoCenter.z),   // Bottom (Longer)
            new THREE.Vector3(gegyoCenter.x + gegyoSize / 2, gegyoCenter.y, gegyoCenter.z), // Right
            new THREE.Vector3(gegyoCenter.x, gegyoCenter.y + gegyoSize / 2, gegyoCenter.z)  // Close loop
        ];

        const gegyoGeom = new THREE.BufferGeometry().setFromPoints(gegyoPts);
        // Fill or Line? Line for now matches style.
        const gegyoLine = new THREE.Line(gegyoGeom, new THREE.LineBasicMaterial({ color: 0xFFD700, linewidth: 2 }));
        group.add(gegyoLine);
    }


    private buildHipRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const roofPolygon = data.offsetPolygon && data.offsetPolygon.length > 0 ? data.offsetPolygon : data.polygon;
        const wallPolygon = data.polygon;

        const runHeight = data.run / 1000;
        const riseHeight = data.rise / 1000;
        const thickness = this.thickness;
        const EPSILON = 0.01;

        // Base Walls
        const wallMesh = this.buildBaseWalls(wallPolygon, riseHeight, thickness);
        group.add(wallMesh);

        // --- NEW FACE-BASED MESH GENERATION ---
        if (data.faces && data.faces.length > 0) {
            console.log(`[3D Builder] Using ${data.faces.length} faces for Hip Roof mesh`);

            // We need a way to calculate height for internal points. 
            // The algorithm uses distance to contour for a perfect constant slope.
            // First, find max distance to calibrate the height ratio if we don't have a direct slope
            let maxDist = 0;
            data.faces.forEach(face => {
                face.points.forEach(p => {
                    const d = this.getDistToContour(p, roofPolygon);
                    if (d > maxDist) maxDist = d;
                });
            });

            const getZ = (p: Point2D) => {
                const d = this.getDistToContour(p, roofPolygon);
                const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
                return riseHeight + ratio * runHeight;
            };

            for (const face of data.faces) {
                const facePoints3D = face.points.map(p => new THREE.Vector3(p.x, getZ(p), -p.y));
                this.createPanel(facePoints3D, group, thickness, face.points);
            }

            // Visualize Lines (Ridge/Hip)
            this.addDebugLines(group, data.ridgeLine, data.hipLines, roofPolygon, riseHeight, runHeight, maxDist, EPSILON);

        } else {
            // FALLBACK: Old heuristic mapping (for simple polygons)
            console.warn('[3D Builder] No faces provided, falling back to heuristic mapping');

            const ridgeLine = data.ridgeLine;
            const hipLines = data.hipLines || [];
            const rawPoints: Point2D[] = [];
            if (ridgeLine && ridgeLine.start && ridgeLine.end) rawPoints.push(ridgeLine.start, ridgeLine.end);
            hipLines.forEach(l => {
                if (l.end) rawPoints.push(l.end);
                if (l.start) rawPoints.push(l.start);
            });

            const processedInternal: Point3D[] = [];
            rawPoints.forEach(p => {
                const exists = processedInternal.some(pt => Math.abs(pt.x - p.x) < EPSILON && Math.abs(pt.y - p.y) < EPSILON);
                const onBoundary = this.getDistToContour(p, roofPolygon) < EPSILON;
                if (!exists && !onBoundary) {
                    processedInternal.push({ x: p.x, y: p.y, z: 0 });
                }
            });

            let maxDist = 0;
            processedInternal.forEach(p => {
                const d = this.getDistToContour(p, roofPolygon);
                if (d > maxDist) maxDist = d;
            });

            processedInternal.forEach(p => {
                const d = this.getDistToContour(p, roofPolygon);
                const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
                p.z = riseHeight + ratio * runHeight;
            });

            this.createPanelsForHipRoof(group, ridgeLine, hipLines, roofPolygon, riseHeight, runHeight, maxDist, EPSILON, thickness);
            this.addDebugLines(group, ridgeLine, hipLines, roofPolygon, riseHeight, runHeight, maxDist, EPSILON);
        }

        // Chidori Hafu Option
        if (data.hasChidori) {
            this.addChidoriGable(group, data, riseHeight, runHeight);
        }

        return group;
    }

    private createPanelsForHipRoof(
        group: THREE.Group,
        ridgeLine: RidgeLine | undefined,
        hipLines: HipLine[] | undefined,
        roofPolygon: Point2D[],
        riseHeight: number,
        runHeight: number,
        maxDist: number,
        EPSILON: number,
        thickness: number
    ) {
        // Helper to get Z height based on distance to contour (constant slope)
        const getZ = (p: Point2D) => {
            const d = this.getDistToContour(p, roofPolygon);
            const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
            return riseHeight + ratio * runHeight;
        };

        const getPoint3D = (p: Point2D) => {
            return new THREE.Vector3(p.x, getZ(p), -p.y);
        };

        // === STEP 1: Create Outer Slope Panels (Perimeter -> Hip Lines) ===

        // Map each roof corner to its corresponding internal skeleton node
        const cornerToInternal: (THREE.Vector3 | null)[] = new Array(roofPolygon.length).fill(null);

        // Collect all potential connecting lines (Hip Lines)
        const allLines: { start: Point2D, end: Point2D }[] = [];
        if (hipLines) allLines.push(...hipLines);

        for (let i = 0; i < roofPolygon.length; i++) {
            const corner = roofPolygon[i];
            let otherPoint: Point2D | null = null;

            // Find the hip line attached to this corner
            for (const l of allLines) {
                const dStart = Math.pow(l.start.x - corner.x, 2) + Math.pow(l.start.y - corner.y, 2);
                const dEnd = Math.pow(l.end.x - corner.x, 2) + Math.pow(l.end.y - corner.y, 2);

                if (dStart < EPSILON) {
                    otherPoint = l.end;
                    break;
                } else if (dEnd < EPSILON) {
                    otherPoint = l.start;
                    break;
                }
            }

            if (otherPoint) {
                cornerToInternal[i] = getPoint3D(otherPoint);
            } else {
                // Fallback: Check Ridge Lines
                if (ridgeLine && ridgeLine.start && ridgeLine.end) {
                    const dStart = Math.pow(ridgeLine.start.x - corner.x, 2) + Math.pow(ridgeLine.start.y - corner.y, 2);
                    const dEnd = Math.pow(ridgeLine.end.x - corner.x, 2) + Math.pow(ridgeLine.end.y - corner.y, 2);
                    const closeP = dStart < dEnd ? ridgeLine.start : ridgeLine.end;
                    cornerToInternal[i] = getPoint3D(closeP);
                }
            }
        }

        // Generate Outer Slope Panels
        for (let i = 0; i < roofPolygon.length; i++) {
            const p1_2d = roofPolygon[i];
            const p2_2d = roofPolygon[(i + 1) % roofPolygon.length];
            const v1_in = cornerToInternal[i];
            const v2_in = cornerToInternal[(i + 1) % roofPolygon.length];

            if (v1_in && v2_in) {
                const v1_base = new THREE.Vector3(p1_2d.x, riseHeight, -p1_2d.y);
                const v2_base = new THREE.Vector3(p2_2d.x, riseHeight, -p2_2d.y);

                const isTriangle = v1_in.distanceTo(v2_in) < EPSILON;
                if (isTriangle) {
                    // Triangle (e.g. Hip end)
                    this.createPanel([v1_base, v2_base, v1_in], group, thickness);
                } else {
                    // Quad (e.g. Side slope)
                    this.createPanel([v1_base, v2_base, v2_in, v1_in], group, thickness);
                }
            }
        }
    }

    private buildGableRoof(data: RoofData): THREE.Group {
        const group = new THREE.Group();
        const polygon = data.polygon; // Blue line (inner) - for walls
        const roofPolygon = data.offsetPolygon && data.offsetPolygon.length > 0 ? data.offsetPolygon : polygon; // Red line (outer) - for roof
        const runHeight = data.run / 1000;
        const riseHeight = data.rise / 1000;
        const thickness = this.thickness;
        const EPSILON = 0.01;
        const overhangInMeters = data.overhang / 1000;

        // Base Walls - use inner polygon
        const innerWallPolygon = this.getOffsetPolygon(polygon, -overhangInMeters);
        const wallMesh = this.buildBaseWalls(innerWallPolygon, riseHeight, thickness);
        group.add(wallMesh);

        // Gable Specific Topology
        const ridgeLine = data.ridgeLine;
        const rawPoints: Point2D[] = [];
        if (ridgeLine) rawPoints.push(ridgeLine.start, ridgeLine.end);

        const processedInternal: Point3D[] = [];
        rawPoints.forEach(p => {
            const exists = processedInternal.some(pt => Math.abs(pt.x - p.x) < EPSILON && Math.abs(pt.y - p.y) < EPSILON);
            const onBoundary = this.getDistToContour(p, roofPolygon) < EPSILON;

            let isRidgePoint = false;
            if (ridgeLine) {
                const dStart = Math.sqrt((p.x - ridgeLine.start.x) ** 2 + (p.y - ridgeLine.start.y) ** 2);
                const dEnd = Math.sqrt((p.x - ridgeLine.end.x) ** 2 + (p.y - ridgeLine.end.y) ** 2);
                if (dStart < EPSILON || dEnd < EPSILON) isRidgePoint = true;
            }

            if (!exists && (!onBoundary || isRidgePoint)) {
                processedInternal.push({ x: p.x, y: p.y, z: 0 });
            }
        });

        let maxDist = 0;
        processedInternal.forEach(p => { const d = this.getDistToContour(p, roofPolygon); if (d > maxDist) maxDist = d; });

        // Calculate heights
        processedInternal.forEach(p => {
            let isRidgePoint = false;
            if (ridgeLine) {
                const dStart = Math.sqrt((p.x - ridgeLine.start.x) ** 2 + (p.y - ridgeLine.start.y) ** 2);
                const dEnd = Math.sqrt((p.x - ridgeLine.end.x) ** 2 + (p.y - ridgeLine.end.y) ** 2);
                if (dStart < EPSILON || dEnd < EPSILON) isRidgePoint = true;
            }

            if (isRidgePoint) {
                p.z = riseHeight + runHeight; // Top of gable
            } else {
                const d = this.getDistToContour(p, roofPolygon);
                const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
                p.z = riseHeight + ratio * runHeight;
            }
        });

        // Corner Mapping - use roofPolygon (with overhang)
        const cornerToInternal: (THREE.Vector3 | null)[] = new Array(roofPolygon.length).fill(null);
        const ridgeZ = riseHeight + runHeight;
        const ridgeStart3D = ridgeLine ? new THREE.Vector3(ridgeLine.start.x, ridgeZ, -ridgeLine.start.y) : null;
        const ridgeEnd3D = ridgeLine ? new THREE.Vector3(ridgeLine.end.x, ridgeZ, -ridgeLine.end.y) : null;

        if (ridgeLine && ridgeStart3D && ridgeEnd3D) {
            for (let i = 0; i < roofPolygon.length; i++) {
                const cp = roofPolygon[i];
                // Simple logic: map to closest ridge end
                const dStart = Math.sqrt((cp.x - ridgeLine.start.x) ** 2 + (cp.y - ridgeLine.start.y) ** 2);
                const dEnd = Math.sqrt((cp.x - ridgeLine.end.x) ** 2 + (cp.y - ridgeLine.end.y) ** 2);

                // Gable usually implies 2 sides map to start, 2 sides map to end (for a rectangle)
                if (dStart <= dEnd) cornerToInternal[i] = ridgeStart3D;
                else cornerToInternal[i] = ridgeEnd3D;
            }
        }

        // Panel Gen - use roofPolygon for roof surface
        for (let i = 0; i < roofPolygon.length; i++) {
            const p1_2d = roofPolygon[i];
            const p2_2d = roofPolygon[(i + 1) % roofPolygon.length];
            const v1_int = cornerToInternal[i];
            const v2_int = cornerToInternal[(i + 1) % roofPolygon.length];

            if (v1_int && v2_int) {
                const p1 = new THREE.Vector3(p1_2d.x, riseHeight, -p1_2d.y);
                const p2 = new THREE.Vector3(p2_2d.x, riseHeight, -p2_2d.y);

                if (v1_int.distanceTo(v2_int) < EPSILON) {
                    // Gable Ends (Triangular walls)
                    const geom = new THREE.BufferGeometry();
                    const vertices = new Float32Array([
                        p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, v1_int.x, v1_int.y, v1_int.z,
                        p1.x, p1.y, p1.z, v1_int.x, v1_int.y, v1_int.z, p2.x, p2.y, p2.z
                    ]);
                    geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
                    geom.computeVertexNormals();
                    const w = new THREE.Mesh(geom, this.materials.base);
                    group.add(w);
                } else {
                    // Sloped Roof Panels
                    this.createPanel([p1, p2, v2_int, v1_int], group, thickness);
                }
            }
        }

        // Add Ridge Line
        if (ridgeLine && ridgeStart3D && ridgeEnd3D) {
            const geom = new THREE.BufferGeometry().setFromPoints([ridgeStart3D, ridgeEnd3D]);
            const line = new THREE.Line(geom, this.materials.ridgeLine);
            line.position.y += 0.05;
            group.add(line);
        }

        // Chidori Hafu Option
        if (data.hasChidori) {
            this.addChidoriGable(group, data, riseHeight, runHeight);
        }

        return group;
    }

    // --- HELPERS ---

    private getPolygonArea(poly: Point2D[]) {
        let area = 0;
        for (let i = 0; i < poly.length; i++) {
            const j = (i + 1) % poly.length;
            area += poly[i].x * poly[j].y;
            area -= poly[i].y * poly[j].x;
        }
        return Math.abs(area / 2);
    }

    private getOffsetPolygon(poly: Point2D[], t: number) {
        const offsetLines = [];
        for (let i = 0; i < poly.length; i++) {
            const p1 = poly[i];
            const p2 = poly[(i + 1) % poly.length];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            if (len < 1e-6) continue;
            const nx = -dy / len;
            const ny = dx / len;
            const ox = t * nx;
            const oy = t * ny;
            offsetLines.push({ A: nx, B: ny, C: nx * (p1.x + ox) + ny * (p1.y + oy) });
        }
        const newPoly = [];
        for (let i = 0; i < offsetLines.length; i++) {
            const l1 = offsetLines[i];
            const l2 = offsetLines[(i + 1) % offsetLines.length];
            const det = l1.A * l2.B - l2.A * l1.B;
            if (Math.abs(det) < 1e-6) { newPoly.push(poly[(i + 1) % poly.length]); continue; }
            newPoly.push({ x: (l2.B * l1.C - l1.B * l2.C) / det, y: (l1.A * l2.C - l2.A * l1.C) / det });
        }
        return newPoly;
    }

    private getDistToContour(p: Point2D | Point3D, polygon: Point2D[]): number {
        let minD = Infinity;
        for (let i = 0; i < polygon.length; i++) {
            const p1 = polygon[i];
            const p2 = polygon[(i + 1) % polygon.length];
            const d = this.distToSegment(p, p1, p2);
            if (d < minD) minD = d;
        }
        return minD;
    }

    private distToSegment(p: { x: number, y: number }, v: Point2D, w: Point2D) {
        const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
        if (l2 === 0) return (p.x - v.x) ** 2 + (p.y - v.y) ** 2; // Squared dist
        // Actually distToSegmentSquared logic in page.tsx, let's just implement sqrt here
        return Math.sqrt(this.distToSegmentSquared(p, v, w));
    }

    private distToSegmentSquared(p: { x: number, y: number }, v: Point2D, w: Point2D) {
        const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
        if (l2 === 0) return (p.x - v.x) ** 2 + (p.y - v.y) ** 2;
        let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
        t = Math.max(0, Math.min(1, t));
        return (p.x - (v.x + t * (w.x - v.x))) ** 2 + (p.y - (v.y + t * (w.y - v.y))) ** 2;
    }

    private createPanel(verts: THREE.Vector3[], group: THREE.Group, thickness: number, verts2D?: Point2D[]) {
        if (verts.length < 3) return;
        const verticalOffset = thickness * 1.2;
        const topVerts = verts.map(v => new THREE.Vector3(v.x, v.y + verticalOffset, v.z));
        const pos: number[] = [];

        const pushTri = (vArr: THREE.Vector3[], i1: number, i2: number, i3: number) => {
            if (!vArr[i1] || !vArr[i2] || !vArr[i3]) return;
            pos.push(vArr[i1].x, vArr[i1].y, vArr[i1].z);
            pos.push(vArr[i2].x, vArr[i2].y, vArr[i2].z);
            pos.push(vArr[i3].x, vArr[i3].y, vArr[i3].z);
        };

        // --- Triangulation Logic ---
        if (verts2D && verts2D.length >= 3) {
            // Robust Triangulation for complex faces
            const contour = verts2D.map(p => new THREE.Vector2(p.x, p.y));
            const triangles = THREE.ShapeUtils.triangulateShape(contour, []);

            triangles.forEach(faceIndices => {
                pushTri(topVerts, faceIndices[0], faceIndices[1], faceIndices[2]);
            });
            triangles.forEach(faceIndices => {
                pushTri(verts, faceIndices[0], faceIndices[2], faceIndices[1]);
            });
        } else {
            // Fallback Fan Triangulation (fine for simple convex faces like trapezoids)
            for (let i = 1; i < verts.length - 1; i++) {
                pushTri(topVerts, 0, i, i + 1); // Top (CCW)
                pushTri(verts, 0, i + 1, i);     // Bottom (CW)
            }
        }

        // Side Faces (Edge Bridge)
        for (let i = 0; i < verts.length; i++) {
            const next = (i + 1) % verts.length;
            const vc = verts[i];
            const vn = verts[next];
            const tc = topVerts[i];
            const tn = topVerts[next];
            pushTri([vc, vn, tn, tc], 0, 1, 2);
            pushTri([vc, vn, tn, tc], 0, 2, 3);
        }

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geom.computeVertexNormals();
        const m = new THREE.Mesh(geom, this.materials.top);
        group.add(m);
    }

    private createSlabGeometry(bottomVs: THREE.Vector3[], topVs: THREE.Vector3[], polygon: Point2D[]) {
        const positions: number[] = [];
        const indices: number[] = [];
        bottomVs.forEach(v => positions.push(v.x, v.y, v.z));
        topVs.forEach(v => positions.push(v.x, v.y, v.z));
        const n = bottomVs.length;

        // Sides
        for (let i = 0; i < n; i++) {
            const next = (i + 1) % n;
            indices.push(i, next, n + i);
            indices.push(next, n + next, n + i);
        }

        // Top/Bottom caps
        const contour: THREE.Vector2[] = [];
        polygon.forEach(p => contour.push(new THREE.Vector2(p.x, p.y)));
        const triangles = THREE.ShapeUtils.triangulateShape(contour, []);

        // Top (offset by n)
        triangles.forEach(face => indices.push(n + face[0], n + face[1], n + face[2]));
        // Bottom (reverse)
        triangles.forEach(face => indices.push(face[0], face[2], face[1]));

        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geom.setIndex(indices);
        geom.computeVertexNormals();
        return geom;
    }

    private addDebugLines(group: THREE.Group, ridgeLine: RidgeLine | undefined, hipLines: HipLine[] | undefined, polygon: Point2D[], riseHeight: number, runHeight: number, maxDist: number, epsilon: number) {
        const getPoint3D = (p2d: Point2D) => {
            const d = this.getDistToContour(p2d, polygon);
            let z = riseHeight;
            if (d > epsilon && maxDist > epsilon) {
                z = riseHeight + (d / maxDist) * runHeight;
            }
            return new THREE.Vector3(p2d.x, z, -p2d.y);
        };

        if (ridgeLine && ridgeLine.start && ridgeLine.end) {
            const p1 = getPoint3D(ridgeLine.start);
            const p2 = getPoint3D(ridgeLine.end);
            const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
            const line = new THREE.Line(geom, this.materials.ridgeLine);
            line.position.y += 0.05;
            group.add(line);
        }

        if (hipLines) {
            hipLines.forEach(l => {
                if (l.start && l.end) {
                    const p1 = getPoint3D(l.start);
                    const p2 = getPoint3D(l.end);
                    const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
                    const line = new THREE.Line(geom, this.materials.hipLine);
                    line.position.y += 0.05;
                    group.add(line);
                }
            });
        }
    }

    // --- GEOMETRY HELPERS (Moved from page.tsx) ---

    private isInside(p: { x: number, y: number }, polygon: any[]) {
        let inside = false;
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const xi = polygon[i].x, yi = polygon[i].y;
            const xj = polygon[j].x, yj = polygon[j].y;
            const intersect = ((yi > p.y) !== (yj > p.y)) &&
                (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
            if (intersect) inside = !inside;
        }
        return inside;
    }

    private getCentroid(p1: any, p2: any, p3: any) {
        return {
            x: (p1.x + p2.x + p3.x) / 3,
            y: (p1.y + p2.y + p3.y) / 3
        };
    }

    private pointInCircle(p: any, a: any, b: any, c: any) {
        const ax = a.x - p.x, ay = a.y - p.y;
        const bx = b.x - p.x, by = b.y - p.y;
        const cx = c.x - p.x, cy = c.y - p.y;
        return ((ax * ax + ay * ay) * (bx * cy - cx * by) -
            (bx * bx + by * by) * (ax * cy - cx * ay) +
            (cx * cx + cy * cy) * (ax * by - bx * ay)) > 0.000001;
    }

    // Brute-force Delaunay (O(N^4)) - ported from page.tsx
    // Might be needed for more complex non-convex roof polygons if fan triangulation fails
    private triangulatePoints(points: { x: number, y: number, z: number }[], polygonBoundary: any[]) {
        const triangles: number[][] = [];
        const n = points.length;
        if (n < 3) return [];

        for (let i = 0; i < n - 2; i++) {
            for (let j = i + 1; j < n - 1; j++) {
                for (let k = j + 1; k < n; k++) {
                    const p1 = points[i], p2 = points[j], p3 = points[k];
                    const cp = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
                    if (Math.abs(cp) < 1e-4) continue;

                    let isDelaunay = true;
                    for (let m = 0; m < n; m++) {
                        if (m === i || m === j || m === k) continue;
                        if (cp > 0) {
                            if (this.pointInCircle(points[m], p1, p2, p3)) { isDelaunay = false; break; }
                        } else {
                            if (this.pointInCircle(points[m], p1, p3, p2)) { isDelaunay = false; break; }
                        }
                    }

                    if (isDelaunay) {
                        const centroid = this.getCentroid(p1, p2, p3);
                        if (this.isInside(centroid, polygonBoundary)) {
                            if (cp > 0) triangles.push([i, j, k]);
                            else triangles.push([i, k, j]);
                        }
                    }
                }
            }
        }
        return triangles;
    }
}
