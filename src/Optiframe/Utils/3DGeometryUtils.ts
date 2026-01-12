import * as THREE from 'three';
import { Point2D } from './MathUtils';

export class RoofEntity {
    plane: THREE.Plane;
    polygon: THREE.Vector3[]; // Polygon khép kín (thường là 3-5 điểm)

    constructor(plane: THREE.Plane, polygon: THREE.Vector3[]) {
        this.plane = plane;
        this.polygon = polygon;
    }
}

/**
 * Cắt Polygon (list các đỉnh) bởi mặt phẳng.
 * Sutherland-Hodgman Algorithm.
 * Giữ lại phần polygon nằm về phía "dương" (distance >= 0) của mặt phẳng.
 */
function clipPolygonByPlane(vertices: THREE.Vector3[], plane: THREE.Plane): THREE.Vector3[] {
    if (vertices.length === 0) return [];
    let newVertices: THREE.Vector3[] = [];

    for (let i = 0; i < vertices.length; i++) {
        const p1 = vertices[i];
        const p2 = vertices[(i + 1) % vertices.length];
        const d1 = plane.distanceToPoint(p1);
        const d2 = plane.distanceToPoint(p2);

        // P1 Inside
        if (d1 >= -1e-5) {
            newVertices.push(p1);
            // P1 Inside, P2 Outside -> Add Intersection
            if (d2 < -1e-5) {
                const line = new THREE.Line3(p1, p2);
                const intersection = new THREE.Vector3();
                plane.intersectLine(line, intersection);
                newVertices.push(intersection);
            }
        }
        // P1 Outside
        else {
            // P1 Outside, P2 Inside -> Add Intersection
            if (d2 >= -1e-5) {
                const line = new THREE.Line3(p1, p2);
                const intersection = new THREE.Vector3();
                plane.intersectLine(line, intersection);
                newVertices.push(intersection);
            }
        }
    }
    return newVertices;
}

/**
 * Kiểm tra thứ tự đỉnh là CCW hay CW.
 * Return true nếu CCW.
 */
function isCCW(points: THREE.Vector3[]): boolean {
    let sum = 0;
    for (let i = 0; i < points.length; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        sum += (p2.x - p1.x) * (p2.z + p1.z); // Shoelace formula edge term
    }
    // Note: Three.js Y-up. We map (x,y) -> (x,z).
    // Standard 2D coordinate: x right, y up.
    // Three.js XZ plane: x right, z down (on screen) or up?
    // Let's assume standard math: Sum > 0 is CW, Sum < 0 is CCW in Cartesian (x,y).
    // If coords are (x, -y) screen logic...
    // Let's rely on standard: Signed Area.
    return sum < 0;
}

/**
 * Tạo một mặt phẳng nghiêng 45 độ đi qua cạnh [pStart, pEnd].
 * Normal hướng vào trong (Inward) dựa trên Winding Order.
 */
function create45DegreePlane(pStart: THREE.Vector3, pEnd: THREE.Vector3, isPolyCCW: boolean): THREE.Plane {
    // Vector chỉ phương cạnh
    const dx = pEnd.x - pStart.x;
    const dy = pEnd.z - pStart.z;
    const edgeDir = new THREE.Vector2(dx, dy).normalize();

    // Calculate Inward Normal
    // If CCW: Left Normal (-dy, dx).
    // If CW: Right Normal (dy, -dx).
    let normal2D: THREE.Vector2;
    if (isPolyCCW) {
        normal2D = new THREE.Vector2(-edgeDir.y, edgeDir.x);
    } else {
        normal2D = new THREE.Vector2(edgeDir.y, -edgeDir.x);
    }

    // Normal 3D logic: (-Nx, 1, -Ny) creates a plane rising in the direction of N.
    const normal3D = new THREE.Vector3(-normal2D.x, 1, -normal2D.y).normalize();

    const plane = new THREE.Plane();
    plane.setFromNormalAndCoplanarPoint(normal3D, pStart);
    return plane;
}

function generateRoofPlanes(points: THREE.Vector3[]): THREE.Plane[] {
    const planes: THREE.Plane[] = [];
    const n = points.length;
    const isPolyCCW = isCCW(points);

    for (let i = 0; i < n; i++) {
        const pStart = points[i];
        const pEnd = points[(i + 1) % n];
        planes.push(create45DegreePlane(pStart, pEnd, isPolyCCW));
    }
    return planes;
}

/**
 * Tạo danh sách RoofEntity từ điểm 2D.
 * Sử dụng giải thuật: Planar Polygon Clipping.
 * - Với mỗi mặt mái (Plane), tạo một Polygon phẳng "vô hạn" (Huge Quad).
 * - Cắt Polygon này bởi mặt phẳng Eave (y = -overhang) để tạo đáy.
 * - Cắt Polygon này bởi các mặt phẳng mái hàng xóm để tạo cạnh bên và đỉnh (Hip/Ridge).
 */
export function createRoof(points: Point2D[], overhang: number = 0.5): RoofEntity[] {
    if (points.length < 3) return [];

    const n = points.length;
    const p3ds = points.map(p => new THREE.Vector3(p.x, 0, p.y));

    // Centroid no longer needed for plane generation
    const planes = generateRoofPlanes(p3ds);
    const roofEntities: RoofEntity[] = [];

    const largeDist = 10000; // Khoảng cách đủ lớn để bao phủ toàn bộ nhà

    for (let i = 0; i < n; i++) {
        const currentPlane = planes[i];
        const pStart = p3ds[i];
        const pEnd = p3ds[(i + 1) % n];

        // 1. Tạo Polygon Khởi Tạo trên mặt phẳng hiện tại (Huge Quad)
        // Cần 2 vector cơ sở trên mặt phẳng: u (ngang), v (dốc).
        const u = new THREE.Vector3().subVectors(pEnd, pStart).normalize(); // Vector dọc theo cạnh tường
        const v = new THREE.Vector3().crossVectors(currentPlane.normal, u).normalize(); // Vector dốc lên/xuống vuông góc u

        // Đảm bảo v hướng Lên (Y > 0)
        if (v.y < 0) v.negate();

        // Center point để mở rộng (dùng pStart hoặc Midpoint cạnh tường)
        const center = new THREE.Vector3().addVectors(pStart, pEnd).multiplyScalar(0.5);

        // Tạo 4 đỉnh lớn xung quanh center
        // Quad bao gồm vùng rất thấp (để cắt bởi Eave) và rất cao (để cắt bởi Neighbor)
        const polyVertices = [
            center.clone().addScaledVector(u, largeDist).addScaledVector(v, -largeDist), // Bottom Right
            center.clone().addScaledVector(u, largeDist).addScaledVector(v, largeDist),  // Top Right
            center.clone().addScaledVector(u, -largeDist).addScaledVector(v, largeDist), // Top Left
            center.clone().addScaledVector(u, -largeDist).addScaledVector(v, -largeDist) // Bottom Left
        ];

        let resultPoly = polyVertices;

        // 2. Cắt bởi Eave Plane (y = -overhang) -> Tạo cạnh đáy
        // Giữ lại phần y >= -overhang.
        // Plane Normal (0, 1, 0). D = overhang.
        // pt: 0x + 1y + 0z + overhang >= 0 => y >= -overhang. Đúng.
        const eavePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), overhang);
        resultPoly = clipPolygonByPlane(resultPoly, eavePlane);

        // 3. Cắt bởi các Neighbor Planes -> Tạo Hip/Ridge
        for (let j = 0; j < n; j++) {
            if (i === j) continue;

            // Logic: Giữ phần nằm "Dưới" mái hàng xóm.
            // Vì Normal hướng Lên-RaNgoài, "Dưới" tương ứng với Distance < 0 ?
            // Ta đã xác định ở các bước trước: negate() -> Normal Down -> Distance > 0 tương ứng Below.
            // Vậy logic clipPolygon (giữ Dist >= 0) cần Plane Normal Down.
            const clipPlane = planes[j].clone();
            clipPlane.negate();

            resultPoly = clipPolygonByPlane(resultPoly, clipPlane);
            if (resultPoly.length < 3) break;
        }

        if (resultPoly.length >= 3) {
            roofEntities.push(new RoofEntity(currentPlane, resultPoly));
        }
    }

    return roofEntities;
}
