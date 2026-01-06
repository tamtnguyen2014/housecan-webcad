'use client';
import { useEffect, useRef, useState } from 'react';
// --- Geometric Helpers ---
const distToSegmentSquared = (p: { x: number, y: number }, v: { x: number, y: number }, w: { x: number, y: number }) => {
    const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
    if (l2 === 0) return (p.x - v.x) ** 2 + (p.y - v.y) ** 2;
    let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
    t = Math.max(0, Math.min(1, t));
    return (p.x - (v.x + t * (w.x - v.x))) ** 2 + (p.y - (v.y + t * (w.y - v.y))) ** 2;
};

const distToSegment = (p: { x: number, y: number }, v: { x: number, y: number }, w: { x: number, y: number }) => {
    return Math.sqrt(distToSegmentSquared(p, v, w));
};

const isInside = (p: { x: number, y: number }, polygon: any[]) => {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const xi = polygon[i].x, yi = polygon[i].y;
        const xj = polygon[j].x, yj = polygon[j].y;
        const intersect = ((yi > p.y) !== (yj > p.y)) &&
            (p.x < (xj - xi) * (p.y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
    }
    return inside;
};

const getCentroid = (p1: any, p2: any, p3: any) => ({
    x: (p1.x + p2.x + p3.x) / 3,
    y: (p1.y + p2.y + p3.y) / 3
});

// Brute-force Delaunay (O(N^4)) - sufficient for N < 100
const triangulatePoints = (points: { x: number, y: number, z: number }[], polygonBoundary: any[]) => {
    const triangles: number[][] = [];
    const n = points.length;
    if (n < 3) return [];

    const pointInCircle = (p: any, a: any, b: any, c: any) => {
        const ax = a.x - p.x, ay = a.y - p.y;
        const bx = b.x - p.x, by = b.y - p.y;
        const cx = c.x - p.x, cy = c.y - p.y;
        return ((ax * ax + ay * ay) * (bx * cy - cx * by) -
            (bx * bx + by * by) * (ax * cy - cx * ay) +
            (cx * cx + cy * cy) * (ax * by - bx * ay)) > 0.000001;
    };

    for (let i = 0; i < n - 2; i++) {
        for (let j = i + 1; j < n - 1; j++) {
            for (let k = j + 1; k < n; k++) {
                const p1 = points[i], p2 = points[j], p3 = points[k];
                // Check winding/collinear
                const cp = (p2.x - p1.x) * (p3.y - p1.y) - (p2.y - p1.y) * (p3.x - p1.x);
                if (Math.abs(cp) < 1e-4) continue;

                // Check circumcircle
                let isDelaunay = true;
                for (let m = 0; m < n; m++) {
                    if (m === i || m === j || m === k) continue;
                    // Orientation depends on winding. If det > 0 means inside circumcircle of CCW triangle
                    // We assume CCW p1,p2,p3 if cp > 0
                    if (cp > 0) {
                        if (pointInCircle(points[m], p1, p2, p3)) { isDelaunay = false; break; }
                    } else {
                        if (pointInCircle(points[m], p1, p3, p2)) { isDelaunay = false; break; }
                    }
                }

                if (isDelaunay) {
                    // Check if triangle centroid is inside polygon (handle concave shapes)
                    const centroid = getCentroid(p1, p2, p3);
                    if (isInside(centroid, polygonBoundary)) {
                        // Ensure output is CCW
                        if (cp > 0) triangles.push([i, j, k]);
                        else triangles.push([i, k, j]);
                    }
                }
            }
        }
    }
    return triangles;
};

// --- End Helpers ---
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import Link from 'next/link';
import { RoofGeometryBuilder, RoofData } from './utils/roofGeometryBuilder';
import CameraControls from './components/CameraControls';
import * as CameraUtils from './utils/cameraUtils';

const Page3D = () => {
    const mountRef = useRef<HTMLDivElement>(null);
    const [dataLoaded, setDataLoaded] = useState(false);
    const [debugInfo, setDebugInfo] = useState<any>(null);

    // Shed direction control
    const [shedDirection, setShedDirection] = useState<'up' | 'down' | 'left' | 'right'>('up');
    const [runValue, setRunValue] = useState<number>(0);
    const [riseValue, setRiseValue] = useState<number>(0);
    const [roofStyle, setRoofStyle] = useState<string>('shed');
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const orthographicCameraRef = useRef<THREE.OrthographicCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<any>(null);
    const roofGroupRef = useRef<THREE.Group | null>(null); // Group to hold all roof parts
    const wireframeRef = useRef<THREE.LineSegments | null>(null);
    const roofDataRef = useRef<any>(null);
    const roofPolygonRef = useRef<any[]>([]);
    const [currentView, setCurrentView] = useState<CameraUtils.CameraViewType>('perspective');
    const [currentCameraType, setCurrentCameraType] = useState<CameraUtils.CameraType>('perspective');
    const activeCameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);

    useEffect(() => {
        if (!mountRef.current) return;

        let floorPlanData: any = null;
        let roofSettings: any = null;

        // Load data
        try {
            console.log('[3D] ========== LOADING DATA START ==========');
            const storedData = sessionStorage.getItem('floorPlanData');
            console.log('[3D] SessionStorage data exists:', !!storedData);
            console.log('[3D] SessionStorage data length:', storedData?.length || 0);

            if (storedData) {
                console.log('[3D] Parsing JSON...');
                const parsedPayload = JSON.parse(storedData);
                console.log('[3D] JSON parsed successfully');

                // Extract floor plan and roof settings
                floorPlanData = parsedPayload.floorPlan || parsedPayload;
                roofSettings = parsedPayload.roofSettings || {};

                console.log('[3D] Data loaded - Style:', roofSettings?.style);

                // Parse ridge line from roofBoundaries if available
                if (parsedPayload.roofBoundaries?.ridgeLine) {
                    const ridgePoints = parsedPayload.roofBoundaries.ridgeLine.points;
                    if (ridgePoints && ridgePoints.length >= 4) {
                        roofSettings.ridgeLine = {
                            start: { x: ridgePoints[0], y: ridgePoints[1] },
                            end: { x: ridgePoints[2], y: ridgePoints[3] },
                            length: Math.sqrt(
                                Math.pow(ridgePoints[2] - ridgePoints[0], 2) +
                                Math.pow(ridgePoints[3] - ridgePoints[1], 2)
                            )
                        };

                    }
                }

                // Parse hip lines from roofBoundaries if available
                if (parsedPayload.roofBoundaries?.hipLines && parsedPayload.roofBoundaries.hipLines.length > 0) {

                    roofSettings.hipLines = parsedPayload.roofBoundaries.hipLines.map((hipLine: any) => {
                        const points = hipLine.points;
                        if (points && points.length >= 4) {
                            const dx = points[2] - points[0];
                            const dy = points[3] - points[1];
                            return {
                                start: { x: points[0], y: points[1] },
                                end: { x: points[2], y: points[3] },
                                angle: Math.atan2(dy, dx) * 180 / Math.PI
                            };
                        }
                        return null;
                    }).filter((line: any) => line !== null);

                }

                // Parse offset polygon from redLine (outer boundary with overhang)
                if (parsedPayload.roofBoundaries?.redLine) {
                    const redLinePoints = parsedPayload.roofBoundaries.redLine.points;
                    if (redLinePoints && redLinePoints.length >= 6) {
                        // Convert flat array [x1, y1, x2, y2, ...] to array of points
                        roofSettings.offsetPolygon = [];
                        for (let i = 0; i < redLinePoints.length; i += 2) {
                            roofSettings.offsetPolygon.push({
                                x: redLinePoints[i],
                                y: redLinePoints[i + 1]
                            });
                        }

                    }
                }

                setDebugInfo({
                    roof: roofSettings,
                    stats: {
                        rooms: floorPlanData.rooms?.length || 0,
                        walls: floorPlanData.walls?.length || 0,
                        furniture: floorPlanData.furniture?.length || 0
                    },
                    roofPolygon: floorPlanData.rooms?.find((room: any) => room.isRoof || room.attributes?.isRoof)?.polygon || [],
                    roofBoundaries: parsedPayload.roofBoundaries || null
                });

                setDataLoaded(true);
            } else {
                console.warn('[3D] No data in sessionStorage');
            }
        } catch (e) {
            console.error('[3D] Error loading data:', e);
        }

        // Standard Three.js setup
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xf0f0f0);
        sceneRef.current = scene; // Store scene ref for updates

        // Create cameras using utility functions
        const aspect = window.innerWidth / window.innerHeight;
        const camera = CameraUtils.createPerspectiveCamera(aspect);
        cameraRef.current = camera; // Save camera to ref

        const orthographicCamera = CameraUtils.createOrthographicCamera(aspect);
        orthographicCameraRef.current = orthographicCamera;

        // Set initial active camera
        activeCameraRef.current = camera;

        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.setPixelRatio(window.devicePixelRatio);
        mountRef.current.appendChild(renderer.domElement);
        rendererRef.current = renderer; // Save renderer to ref

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controlsRef.current = controls; // Save controls to ref

        // Add lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(50, 50, 50);
        directionalLight.castShadow = true;
        scene.add(directionalLight);

        // ============ GRID HELPER SETUP ============
        // Get gridUnit from roofSettings (transferred from 2D)
        const gridUnitMm = roofSettings?.gridUnit || 900; // Default 900mm

        // Calculate grid size
        // 1 unit = 1000mm = 1m
        // gridUnit (mm) / 1000 = size per cell in meters (units)
        const gridCellSize = gridUnitMm / 1000; // Kích thước mỗi ô (in meters/units)
        const gridDivisions = 100; // Số lượng ô
        const totalGridSize = gridCellSize * gridDivisions; // Tổng kích thước grid

        // Create grid helper
        const gridHelper = new THREE.GridHelper(totalGridSize, gridDivisions);
        scene.add(gridHelper);

        console.log('[3D] Grid created:', {
            gridUnitMm: gridUnitMm + 'mm',
            gridCellSize: gridCellSize + 'm (per cell)',
            totalGridSize: totalGridSize + 'm',
            divisions: gridDivisions
        });
        // ============ END GRID SETUP ============

        // Add axes helper for orientation
        const axesHelper = new THREE.AxesHelper(500);
        scene.add(axesHelper);

        // Add a reference cube to ensure scene is visible
        // const testGeometry = new THREE.BoxGeometry(10, 10, 10);
        // const testMaterial = new THREE.MeshStandardMaterial({ color: 0x00ff00 });
        // const testCube = new THREE.Mesh(testGeometry, testMaterial);
        // testCube.position.set(0, 5, 0);
        // scene.add(testCube);
        console.log('Added test cube at origin');

        // Draw roof from roofBoundaries data

        // Check if we have roof boundaries and settings
        if (roofSettings && (roofSettings.ridgeLine || roofSettings.hipLines || roofSettings.offsetPolygon)) {


            // Extract polygon from roofSettings.offsetPolygon if available
            let roofPolygon = roofSettings.offsetPolygon;

            // If no offsetPolygon but have ridge/hip lines, we need at least a basic polygon
            // For now, check if we loaded any polygon data
            if (!roofPolygon || roofPolygon.length === 0) {


                // Try to get from floorPlanData if exists
                if (floorPlanData?.rooms?.length > 0) {
                    const roofRoom = floorPlanData.rooms.find((room: any) => room.isRoof || room.attributes?.isRoof);
                    if (roofRoom?.polygon) {
                        roofPolygon = roofRoom.polygon;

                    }
                }
            } else {

            }

            if (roofPolygon && roofPolygon.length >= 3) {

                // Prepare roof data
                const roofData: RoofData = {
                    polygon: roofPolygon,
                    overhang: roofSettings.overhang || 400,
                    run: roofSettings.run || 300,
                    rise: roofSettings.rise || 100,
                    style: roofSettings.style || 'flat',
                    shedDirection: roofSettings.shedDirection,
                };

                // Add ridge line if available
                if (roofSettings.ridgeLine) {
                    roofData.ridgeLine = roofSettings.ridgeLine;

                }

                // Add hip lines if available
                if (roofSettings.hipLines) {
                    roofData.hipLines = roofSettings.hipLines;

                }

                // Add offset polygon if different from main polygon
                if (roofSettings.offsetPolygon && roofSettings.offsetPolygon !== roofPolygon) {
                    roofData.offsetPolygon = roofSettings.offsetPolygon;

                }

                // // Build 3D roof geometry
                // const roofMesh = roofBuilder.buildRoof(roofData);
                // scene.add(roofMesh);

                // ============ INIT DATA REFS ============
                // Store data for rebuilding later via rebuildShedRoof
                roofDataRef.current = roofData;
                roofPolygonRef.current = roofPolygon;

                // Initialize UI state
                setShedDirection(roofData.shedDirection || 'up');
                setRunValue(roofData.run || 300);
                setRiseValue(roofData.rise || 100);
                setRoofStyle(roofData.style || 'shed');

                console.log('[3D] Data initialized. Waiting for rebuildShedRoof...');
                // ============ END INIT ============
            } else {
                console.error('[3D] ❌ No valid polygon found for roof');
            }
        } else {
            console.warn('[3D] ⚠️ No roof boundary data found');
            console.log('[3D] Available roofSettings:', roofSettings);
        }

        console.log('[3D] ========== DRAWING ROOF END ==========');

        const animate = () => {
            requestAnimationFrame(animate);
            controls.update();
            // Use active camera from ref (can be perspective or orthographic)
            const currentCamera = activeCameraRef.current || camera;
            renderer.render(scene, currentCamera);
        };

        animate();

        const handleResize = () => {
            if (cameraRef.current && orthographicCameraRef.current && rendererRef.current) {
                CameraUtils.handleCameraResize(
                    cameraRef.current,
                    orthographicCameraRef.current,
                    rendererRef.current
                );
            }
        };

        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
            if (mountRef.current && renderer.domElement) {
                mountRef.current.removeChild(renderer.domElement);
            }
            renderer.dispose();
        };
    }, []);

    // Rebuild shed roof when direction changes
    /*
    const rebuildRoof_OLD = (
        newDirection: 'up' | 'down' | 'left' | 'right',
        currentRun: number,
        currentRise: number
    ) => {
        if (!sceneRef.current || !roofDataRef.current || !roofPolygonRef.current || roofPolygonRef.current.length === 0) {
            console.warn('[3D] Cannot rebuild - missing data');
            return;
        }

        // Cleanup
        if (roofGroupRef.current) {
            sceneRef.current.remove(roofGroupRef.current);
            roofGroupRef.current = null;
        }
        if (wireframeRef.current) {
            sceneRef.current.remove(wireframeRef.current);
            wireframeRef.current = null;
        }

        const roofGroup = new THREE.Group();
        roofGroup.position.y = 3;
        sceneRef.current.add(roofGroup);
        roofGroupRef.current = roofGroup;

        // const roofData = roofDataRef.current; // Don't use ref for dynamic values
        const roofPolygon = roofPolygonRef.current;
        const runHeight = currentRun / 1000;
        const riseHeight = currentRise / 1000;
        const thickness = 0.1; // 100mm

        // Calculate bounding box
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        roofPolygon.forEach((p: { x: number; y: number }) => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });

        const width = maxX - minX;
        const depth = maxY - minY;

        // Helper calculations
        const getSlopeHeight = (x: number, y: number) => {
            let heightRatio = 0;
            switch (newDirection) {
                case 'up': heightRatio = (y - minY) / depth; break;
                case 'down': heightRatio = (maxY - y) / depth; break;
                case 'right': heightRatio = (x - minX) / width; break;
                case 'left': heightRatio = (maxX - x) / width; break;
            }
            return heightRatio * runHeight;
        };

        // Materials
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: 0x2196F3, // Blue
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });
        const slopeMaterial = new THREE.MeshStandardMaterial({
            color: 0x4CAF50, // Green
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });
        const topMaterial = new THREE.MeshStandardMaterial({
            color: 0x333333, // Dark Grey
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });

        // 1. BASE WALLS (RISE) - Blue
        for (let i = 0; i < roofPolygon.length; i++) {
            const p1 = roofPolygon[i];
            const p2 = roofPolygon[(i + 1) % roofPolygon.length];

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y; // 2D Y is 3D -Z
            const len = Math.sqrt(dx * dx + dy * dy);
            const angle = Math.atan2(dy, dx); // Note: 3D Z is -2D Y

            // Vertical Wall Shape
            const shape = new THREE.Shape();
            shape.moveTo(0, 0);
            shape.lineTo(len, 0);
            shape.lineTo(len, riseHeight);
            shape.lineTo(0, riseHeight);
            shape.closePath();

            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth: thickness,
                bevelEnabled: false
            });

            // Center the wall thickness
            geometry.translate(0, 0, -thickness / 2);

            const mesh = new THREE.Mesh(geometry, baseMaterial);

            // Transform to position
            mesh.position.set(p1.x, 0, -p1.y); // Start at P1
            mesh.rotation.y = angle; // Rotate around Y axis

            roofGroup.add(mesh);
        }

        // 2. SLOPE WALLS (GABLE ENDS) - Green
        for (let i = 0; i < roofPolygon.length; i++) {
            const p1 = roofPolygon[i];
            const p2 = roofPolygon[(i + 1) % roofPolygon.length];

            const h1 = getSlopeHeight(p1.x, p1.y);
            const h2 = getSlopeHeight(p2.x, p2.y);

            // Skip if wall has no height (flat part of wedge)
            if (h1 < 0.001 && h2 < 0.001) continue;

            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const len = Math.sqrt(dx * dx + dy * dy);
            const angle = Math.atan2(dy, dx);

            // Trapezoid Shape
            const shape = new THREE.Shape();
            shape.moveTo(0, 0);
            shape.lineTo(len, 0);
            shape.lineTo(len, h2);
            shape.lineTo(0, h1);
            shape.closePath();

            const geometry = new THREE.ExtrudeGeometry(shape, {
                depth: thickness,
                bevelEnabled: false
            });

            geometry.translate(0, 0, -thickness / 2);

            const mesh = new THREE.Mesh(geometry, slopeMaterial);

            // Position on top of Base Walls
            mesh.position.set(p1.x, riseHeight, -p1.y);
            mesh.rotation.y = angle;

            roofGroup.add(mesh);
        }

        // 3. TOP SLAB - Green
        // Create volume mesh for the top slab

        // Calculate Normal
        // Take 3 points to determine plane
        const pa = { x: minX, y: minY, h: getSlopeHeight(minX, minY) + riseHeight };
        const pb = { x: maxX, y: minY, h: getSlopeHeight(maxX, minY) + riseHeight };
        const pc = { x: minX, y: maxY, h: getSlopeHeight(minX, maxY) + riseHeight };

        const va = new THREE.Vector3(pb.x - pa.x, pb.h - pa.h, -(pb.y - pa.y));
        const vb = new THREE.Vector3(pc.x - pa.x, pc.h - pa.h, -(pc.y - pa.y));
        const normal = new THREE.Vector3().crossVectors(va, vb).normalize();

        // Ensure normal points UP
        if (normal.y < 0) normal.negate();

        // Build Custom Geometry
        const bottomVs: THREE.Vector3[] = [];
        const topVs: THREE.Vector3[] = [];

        roofPolygon.forEach((p: { x: number; y: number }) => {
            const h = getSlopeHeight(p.x, p.y) + riseHeight;
            const vBottom = new THREE.Vector3(p.x, h, -p.y);
            // Extrude along normal
            const vTop = vBottom.clone().add(normal.clone().multiplyScalar(thickness));

            bottomVs.push(vBottom);
            topVs.push(vTop);
        });

        // Use same geometry helper logic
        const createGeometry = (b: THREE.Vector3[], t: THREE.Vector3[]) => {
            const positions: number[] = [];
            const indices: number[] = [];
            b.forEach(v => positions.push(v.x, v.y, v.z));
            t.forEach(v => positions.push(v.x, v.y, v.z));
            const n = b.length;

            // Sides (Quad strip)
            for (let i = 0; i < n; i++) {
                const next = (i + 1) % n;
                indices.push(i, next, n + i);     // Bottom-Left, Bottom-Right, Top-Left
                indices.push(next, n + next, n + i); // Bottom-Right, Top-Right, Top-Left
            }

            // Triangulate Top & Bottom Faces to handle non-convex shapes correctly
            const contour: THREE.Vector2[] = [];
            roofPolygon.forEach(p => contour.push(new THREE.Vector2(p.x, p.y)));

            // Calculate triangulation
            const triangles = THREE.ShapeUtils.triangulateShape(contour, []);

            // Add Top Face indices
            triangles.forEach(face => {
                // ShapeUtils returns [i0, i1, i2] indices relative to contour
                // For Top Face, offset by n
                // Ensure Counter-Clockwise winding for Top
                indices.push(n + face[0], n + face[1], n + face[2]);
            });

            // Add Bottom Face indices
            triangles.forEach(face => {
                // Reverse order for Bottom Face to point down
                indices.push(face[0], face[2], face[1]);
            });

            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            g.setIndex(indices);
            g.computeVertexNormals();
            return g;
        };

        const slabGeometry = createGeometry(bottomVs, topVs);
        const slabMesh = new THREE.Mesh(slabGeometry, topMaterial);
        roofGroup.add(slabMesh);

        console.log('[3D] ✅ Shed roof rebuilt with decomposed, thickened panels');
    };
    */

    const rebuildRoof = (
        style: string,
        newDirection: string,
        currentRun: number,
        currentRise: number
    ) => {
        if (!sceneRef.current || !roofDataRef.current || !roofPolygonRef.current || roofPolygonRef.current.length === 0) {
            return;
        }

        // Cleanup
        if (roofGroupRef.current) {
            sceneRef.current.remove(roofGroupRef.current);
            roofGroupRef.current = null;
        }
        if (wireframeRef.current) {
            sceneRef.current.remove(wireframeRef.current);
            wireframeRef.current = null;
        }

        const roofGroup = new THREE.Group();
        roofGroup.position.y = 3;
        sceneRef.current.add(roofGroup);
        roofGroupRef.current = roofGroup;

        const roofPolygon = roofPolygonRef.current;
        const runHeight = currentRun / 1000;
        const riseHeight = currentRise / 1000;
        const thickness = 0.1; // 100mm

        // Calculate bounding box
        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;
        roofPolygon.forEach((p: { x: number; y: number }) => {
            minX = Math.min(minX, p.x);
            maxX = Math.max(maxX, p.x);
            minY = Math.min(minY, p.y);
            maxY = Math.max(maxY, p.y);
        });

        const width = maxX - minX;
        const depth = maxY - minY;

        // Materials
        const baseMaterial = new THREE.MeshStandardMaterial({
            color: 0x2196F3, // Blue
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });
        const slopeMaterial = new THREE.MeshStandardMaterial({
            color: 0x4CAF50, // Green
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });
        const topMaterial = new THREE.MeshStandardMaterial({
            color: 0x333333, // Dark Grey
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide
        });

        // Base Walls logic moved to specific styles based on requirement

        // 2. ROOF TOP
        if (style === 'shed') {
            const getSlopeHeight = (x: number, y: number) => {
                let heightRatio = 0;
                switch (newDirection) {
                    case 'up': heightRatio = (y - minY) / depth; break;
                    case 'down': heightRatio = (maxY - y) / depth; break;
                    case 'right': heightRatio = (x - minX) / width; break;
                    case 'left': heightRatio = (maxX - x) / width; break;
                }
                return heightRatio * runHeight;
            };

            // Seamless Shed Walls
            const getOffsetPolygonShed = (poly: { x: number, y: number }[], t: number) => {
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
            };

            const getPolygonAreaShed = (poly: { x: number, y: number }[]) => {
                let area = 0;
                for (let i = 0; i < poly.length; i++) {
                    const j = (i + 1) % poly.length;
                    area += poly[i].x * poly[j].y;
                    area -= poly[i].y * poly[j].x;
                }
                return Math.abs(area / 2);
            };

            const polyAreaShed = getPolygonAreaShed(roofPolygon);
            const pOff1Shed = getOffsetPolygonShed(roofPolygon, thickness);
            const pOff2Shed = getOffsetPolygonShed(roofPolygon, -thickness);
            const innerPolyShed = getPolygonAreaShed(pOff1Shed) < polyAreaShed ? pOff1Shed : pOff2Shed;

            const shedWallPos: number[] = [];
            const pushShedQuad = (v1: any, v2: any, v3: any, v4: any) => {
                shedWallPos.push(v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
                shedWallPos.push(v1.x, v1.y, v1.z, v3.x, v3.y, v3.z, v4.x, v4.y, v4.z);
            };

            for (let i = 0; i < roofPolygon.length; i++) {
                const curr = roofPolygon[i];
                const next = roofPolygon[(i + 1) % roofPolygon.length];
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

                // Outer Face (CCW)
                pushShedQuad(v_out_c_bot, v_out_n_bot, v_out_n_top, v_out_c_top);
                // Inner Face (CCW on inner points -> Inward Normal)
                pushShedQuad(v_in_n_bot, v_in_c_bot, v_in_c_top, v_in_n_top);
                // Top Rim (Up) - Removed to prevent Z-fighting with Top Slab
                // pushShedQuad(v_out_c_top, v_out_n_top, v_in_n_top, v_in_c_top);
                // Bottom Rim (Down)
                pushShedQuad(v_out_n_bot, v_out_c_bot, v_in_c_bot, v_in_n_bot);
            }

            const shedWallGeom = new THREE.BufferGeometry();
            shedWallGeom.setAttribute('position', new THREE.Float32BufferAttribute(shedWallPos, 3));
            shedWallGeom.computeVertexNormals();
            const shedWallMesh = new THREE.Mesh(shedWallGeom, baseMaterial);
            roofGroup.add(shedWallMesh);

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
            roofPolygon.forEach((p: { x: number; y: number }) => {
                const h = getSlopeHeight(p.x, p.y) + riseHeight;
                const vBottom = new THREE.Vector3(p.x, h, -p.y);
                const vTop = vBottom.clone().add(normal.clone().multiplyScalar(thickness));
                bottomVs.push(vBottom);
                topVs.push(vTop);
            });

            const positions: number[] = [];
            const indices: number[] = [];
            bottomVs.forEach(v => positions.push(v.x, v.y, v.z));
            topVs.forEach(v => positions.push(v.x, v.y, v.z));
            const n = bottomVs.length;

            for (let i = 0; i < n; i++) {
                const next = (i + 1) % n;
                indices.push(i, next, n + i);
                indices.push(next, n + next, n + i);
            }
            const contour: THREE.Vector2[] = [];
            roofPolygon.forEach((p: any) => contour.push(new THREE.Vector2(p.x, p.y)));
            const triangles = THREE.ShapeUtils.triangulateShape(contour, []);
            triangles.forEach(face => indices.push(n + face[0], n + face[1], n + face[2]));
            triangles.forEach(face => indices.push(face[0], face[2], face[1]));

            const slabGeometry = new THREE.BufferGeometry();
            slabGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            slabGeometry.setIndex(indices);
            slabGeometry.computeVertexNormals();
            const slabMesh = new THREE.Mesh(slabGeometry, topMaterial);
            roofGroup.add(slabMesh);

        } else if (style === 'hip') {
            // HIP Logic with Skeleton Points Triangulation
            console.log('[3D] Rebuilding Hip/Gable roof with calculated heights...');
            const EPSILON = 0.01;
            // Helper to calc dist to contour
            const getDistToContour = (p: { x: number, y: number }) => {
                let minD = Infinity;
                for (let i = 0; i < roofPolygon.length; i++) {
                    const p1 = roofPolygon[i];
                    const p2 = roofPolygon[(i + 1) % roofPolygon.length];
                    const d = distToSegment(p, p1, p2);
                    if (d < minD) minD = d;
                }
                return minD;
            };

            // 0. Base Walls (Seamless Extruded Shape)
            const getOffsetPolygon = (poly: { x: number, y: number }[], t: number) => {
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
            };

            const getPolygonArea = (poly: { x: number, y: number }[]) => {
                let area = 0;
                for (let i = 0; i < poly.length; i++) {
                    const j = (i + 1) % poly.length;
                    area += poly[i].x * poly[j].y;
                    area -= poly[i].y * poly[j].x;
                }
                return Math.abs(area / 2);
            };

            // Determine correct inward offset
            const polyArea = getPolygonArea(roofPolygon);
            const pOff1 = getOffsetPolygon(roofPolygon, thickness);
            const pOff2 = getOffsetPolygon(roofPolygon, -thickness);
            const innerPoly = getPolygonArea(pOff1) < polyArea ? pOff1 : pOff2;

            const wallShape = new THREE.Shape();
            roofPolygon.forEach((p, i) => {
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

            const wallGeom = new THREE.ExtrudeGeometry(wallShape, {
                depth: riseHeight,
                bevelEnabled: false
            });
            const wallMesh = new THREE.Mesh(wallGeom, baseMaterial);
            wallMesh.rotation.x = Math.PI / 2; // Maps Shape XY to World XZ
            wallMesh.position.y = 0; // Geometry handles height (0 to rise)
            // If Extrude +Z. Rot X 90 -> -Y_world.
            // We want Top of wall at riseHeight. Bottom at 0.
            // If we position at Y=riseHeight, and extrude direction is -Y...
            // Standard Extrude +Z.
            // We need geometry to go from Y=0 to Y=riseHeight.
            // Let's reposition geometry.
            wallMesh.geometry.translate(0, 0, -riseHeight); // Now Z is -riseHeight to 0
            wallMesh.geometry.rotateX(Math.PI / 2); // Now Y is 0 to riseHeight
            // Reset mesh rotation
            wallMesh.rotation.set(0, 0, 0);
            // Shape (x, -y). -y maps to -Z? 
            // Original: Shape X -> World X. Shape Y (-p.y) -> World Z?
            // Rotate -90 X:
            // Y_geom (Shape Y) -> Z_world.
            // Z_geom (Extrude) -> Y_world.
            // Shape Y is -p.y. We want this to be -Z_world (so p.y matches +Z_world? No, +Z is down in 2D?).
            // 3D: Z is -p.y.
            // So ShapeY (-p.y) -> Z_world. Correct.
            // Z_geom (Extrude) -> +Y_world. (0 to rise). Correct.

            roofGroup.add(wallMesh);



            const points3D: { x: number, y: number, z: number }[] = [];

            // 1. Boundary Points (Height = rise)
            roofPolygon.forEach((p: { x: number; y: number }) => {
                points3D.push({ x: p.x, y: -p.y, z: riseHeight });
            });

            // 2. Ridge & Hip Internal Points
            const ridgeLine = roofDataRef.current.ridgeLine;
            const hipLines = roofDataRef.current.hipLines || [];

            // Collect potential internal points
            const rawPoints: { x: number, y: number }[] = [];

            if (ridgeLine && ridgeLine.start && ridgeLine.end) {
                rawPoints.push(ridgeLine.start, ridgeLine.end);
            }
            if (hipLines) {
                hipLines.forEach((l: any) => {
                    // Hip end is the intersection (internal)
                    if (l.end) rawPoints.push(l.end);
                    // Hip start is usually on contour, but add if potentially internal
                    if (l.start) rawPoints.push(l.start);
                });
            }

            const processedInternal: { x: number, y: number, z: number }[] = [];

            // Deduplicate and filter boundary points
            rawPoints.forEach(p => {
                const exists = processedInternal.some(pt => Math.abs(pt.x - p.x) < EPSILON && Math.abs(pt.y - p.y) < EPSILON);
                const onBoundary = getDistToContour(p) < EPSILON;
                if (!exists && !onBoundary) {
                    processedInternal.push({ x: p.x, y: p.y, z: 0 });
                }
            });

            // 3. Calculate Heights (Z) based on Distance to Contour (Slope Logic)
            let maxDist = 0;
            processedInternal.forEach(p => {
                const d = getDistToContour(p);
                if (d > maxDist) maxDist = d;
            });

            // Assign Z
            processedInternal.forEach(p => {
                const d = getDistToContour(p);
                // Ratio of distance to max distance determines height relative to peak
                const ratio = maxDist > EPSILON ? (d / maxDist) : 0;

                // Z = EaveHeight + Ratio * RoofHeight
                // This ensures:
                // - Points far from edge (Ridge) are high
                // - Points closer to edge (Valleys/Hips lower down) are lower
                p.z = riseHeight + ratio * runHeight;

                // Push to 3D points
                points3D.push({ x: p.x, y: -p.y, z: p.z });
            });

            // 4. Mesh Generation (Skeleton-based Topology)
            const cornerToInternal: (THREE.Vector3 | null)[] = new Array(roofPolygon.length).fill(null);

            const getZ = (p: { x: number, y: number }) => {
                const d = getDistToContour(p);
                const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
                return riseHeight + ratio * runHeight;
            };

            if (hipLines) {
                hipLines.forEach((l: any) => {
                    for (let i = 0; i < roofPolygon.length; i++) {
                        const cp = roofPolygon[i];
                        const d = Math.sqrt((cp.x - l.start.x) ** 2 + (cp.y - l.start.y) ** 2);
                        if (d < EPSILON) {
                            const z = getZ(l.end);
                            cornerToInternal[i] = new THREE.Vector3(l.end.x, z, -l.end.y);
                            break;
                        }
                    }
                });
            }

            const createPanel = (verts: THREE.Vector3[]) => {
                if (verts.length < 3) return;

                const v0 = verts[0];
                const v1 = verts[1];
                const v2 = verts[2];

                // Vertical Extrusion Strategy for Watertight Joints
                // We offset vertices strictly along Y axis (up) to ensure shared edges match perfectly between panels
                // Estimating vertical thickness based on typical slope (approx 1.2 correction)
                const verticalOffset = thickness * 1.2;
                const topVerts = verts.map(v => new THREE.Vector3(v.x, v.y + verticalOffset, v.z));

                const pos: number[] = [];

                // Helper
                const pushTri = (vArr: THREE.Vector3[], i1: number, i2: number, i3: number) => {
                    pos.push(vArr[i1].x, vArr[i1].y, vArr[i1].z);
                    pos.push(vArr[i2].x, vArr[i2].y, vArr[i2].z);
                    pos.push(vArr[i3].x, vArr[i3].y, vArr[i3].z);
                };

                // Top & Bottom Faces (Fan Triangulation)
                for (let i = 1; i < verts.length - 1; i++) {
                    // Top (CCW)
                    pushTri(topVerts, 0, i, i + 1);
                    // Bottom (CW)
                    pushTri(verts, 0, i + 1, i);
                }

                // Side Walls (Extrude perimeter)
                for (let i = 0; i < verts.length; i++) {
                    const next = (i + 1) % verts.length;
                    const vc = verts[i];
                    const vn = verts[next];
                    const tc = topVerts[i];
                    const tn = topVerts[next];

                    // Quad: vc, vn, tn, tc
                    pushTri([vc, vn, tn, tc], 0, 1, 2); // vc, vn, tn
                    pushTri([vc, vn, tn, tc], 0, 2, 3); // vc, tn, tc
                }

                const geom = new THREE.BufferGeometry();
                geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
                geom.computeVertexNormals();
                const m = new THREE.Mesh(geom, topMaterial);
                roofGroup.add(m);
            };

            for (let i = 0; i < roofPolygon.length; i++) {
                const p1_2d = roofPolygon[i];
                const p2_2d = roofPolygon[(i + 1) % roofPolygon.length];
                const v1_int = cornerToInternal[i];
                const v2_int = cornerToInternal[(i + 1) % roofPolygon.length];

                if (v1_int && v2_int) {
                    const p1 = new THREE.Vector3(p1_2d.x, riseHeight, -p1_2d.y);
                    const p2 = new THREE.Vector3(p2_2d.x, riseHeight, -p2_2d.y);

                    if (v1_int.distanceTo(v2_int) < EPSILON) {
                        createPanel([p1, p2, v1_int]);
                    } else {
                        // Create a single Quad panel instead of splitting
                        createPanel([p1, p2, v2_int, v1_int]);
                    }
                }
            }

            // --- VISUALIZATION: Draw Ridge and Hip Lines ---
            const ridgeMaterial = new THREE.LineBasicMaterial({ color: 0xFF0000, linewidth: 2 });
            const hipMaterial = new THREE.LineBasicMaterial({ color: 0xFF5722, linewidth: 2 });

            const getPoint3D = (p2d: { x: number, y: number }) => {
                const d = getDistToContour(p2d);
                let z = riseHeight;
                // If internal point (distance > epsilon), calculate height
                if (d > EPSILON && maxDist > EPSILON) {
                    z = riseHeight + (d / maxDist) * runHeight;
                }
                return new THREE.Vector3(p2d.x, z, -p2d.y);
            };

            if (ridgeLine && ridgeLine.start && ridgeLine.end) {
                const p1 = getPoint3D(ridgeLine.start);
                const p2 = getPoint3D(ridgeLine.end);
                const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
                const line = new THREE.Line(geom, ridgeMaterial);
                line.position.y += 0.05; // Lift to avoid z-fighting
                roofGroup.add(line);
            }

            if (hipLines) {
                hipLines.forEach((l: any) => {
                    if (l.start && l.end) {
                        const p1 = getPoint3D(l.start);
                        const p2 = getPoint3D(l.end);
                        const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
                        const line = new THREE.Line(geom, hipMaterial);
                        line.position.y += 0.05;
                        roofGroup.add(line);
                    }
                });
            }

        } else if (style === 'gable') {
            console.log('[3D] Rebuilding Gable roof...');

            const EPSILON = 0.01;
            const getDistToContour = (p: { x: number, y: number }) => {
                let minD = Infinity;
                for (let i = 0; i < roofPolygon.length; i++) {
                    const p1 = roofPolygon[i];
                    const p2 = roofPolygon[(i + 1) % roofPolygon.length];
                    const d = distToSegment(p, p1, p2);
                    if (d < minD) minD = d;
                }
                return minD;
            };

            const getOffsetPolygon = (poly: { x: number, y: number }[], t: number) => {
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
            };

            const getPolygonArea = (poly: { x: number, y: number }[]) => {
                let area = 0;
                for (let i = 0; i < poly.length; i++) {
                    const j = (i + 1) % poly.length;
                    area += poly[i].x * poly[j].y;
                    area -= poly[i].y * poly[j].x;
                }
                return Math.abs(area / 2);
            };

            const polyArea = getPolygonArea(roofPolygon);
            const pOff1 = getOffsetPolygon(roofPolygon, thickness);
            const pOff2 = getOffsetPolygon(roofPolygon, -thickness);
            const innerPoly = getPolygonArea(pOff1) < polyArea ? pOff1 : pOff2;

            const wallShape = new THREE.Shape();
            roofPolygon.forEach((p, i) => {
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
            const wallMesh = new THREE.Mesh(wallGeom, baseMaterial);
            wallMesh.rotation.x = Math.PI / 2;
            wallMesh.geometry.translate(0, 0, -riseHeight);
            wallMesh.geometry.rotateX(Math.PI / 2);
            wallMesh.rotation.set(0, 0, 0);
            roofGroup.add(wallMesh);

            const points3D: { x: number, y: number, z: number }[] = [];
            roofPolygon.forEach((p: { x: number; y: number }) => points3D.push({ x: p.x, y: -p.y, z: riseHeight }));

            const ridgeLine = roofDataRef.current.ridgeLine;
            const rawPoints: { x: number, y: number }[] = [];
            if (ridgeLine && ridgeLine.start && ridgeLine.end) {
                rawPoints.push(ridgeLine.start, ridgeLine.end);
            }

            const processedInternal: { x: number, y: number, z: number }[] = [];
            rawPoints.forEach(p => {
                const exists = processedInternal.some(pt => Math.abs(pt.x - p.x) < EPSILON && Math.abs(pt.y - p.y) < EPSILON);
                const onBoundary = getDistToContour(p) < EPSILON;
                let isRidgePoint = false;
                if (ridgeLine) {
                    const dStart = Math.sqrt(Math.pow(p.x - ridgeLine.start.x, 2) + Math.pow(p.y - ridgeLine.start.y, 2));
                    const dEnd = Math.sqrt(Math.pow(p.x - ridgeLine.end.x, 2) + Math.pow(p.y - ridgeLine.end.y, 2));
                    if (dStart < EPSILON || dEnd < EPSILON) isRidgePoint = true;
                }
                if (!exists && (!onBoundary || isRidgePoint)) processedInternal.push({ x: p.x, y: p.y, z: 0 });
            });

            let maxDist = 0;
            processedInternal.forEach(p => { const d = getDistToContour(p); if (d > maxDist) maxDist = d; });

            processedInternal.forEach(p => {
                let isRidgePoint = false;
                if (ridgeLine) {
                    const dStart = Math.sqrt(Math.pow(p.x - ridgeLine.start.x, 2) + Math.pow(p.y - ridgeLine.start.y, 2));
                    const dEnd = Math.sqrt(Math.pow(p.x - ridgeLine.end.x, 2) + Math.pow(p.y - ridgeLine.end.y, 2));
                    if (dStart < EPSILON || dEnd < EPSILON) isRidgePoint = true;
                }
                if (isRidgePoint) p.z = riseHeight + runHeight;
                else {
                    const d = getDistToContour(p);
                    const ratio = maxDist > EPSILON ? (d / maxDist) : 0;
                    p.z = riseHeight + ratio * runHeight;
                }
                points3D.push({ x: p.x, y: -p.y, z: p.z });
            });

            const cornerToInternal: (THREE.Vector3 | null)[] = new Array(roofPolygon.length).fill(null);
            const ridgeZ = riseHeight + runHeight;
            const ridgeStart3D = ridgeLine ? new THREE.Vector3(ridgeLine.start.x, ridgeZ, -ridgeLine.start.y) : null;
            const ridgeEnd3D = ridgeLine ? new THREE.Vector3(ridgeLine.end.x, ridgeZ, -ridgeLine.end.y) : null;

            if (ridgeLine) {
                for (let i = 0; i < roofPolygon.length; i++) {
                    const cp = roofPolygon[i];
                    if (!ridgeStart3D || !ridgeEnd3D) continue;
                    const dStart = Math.sqrt((cp.x - ridgeLine.start.x) ** 2 + (cp.y - ridgeLine.start.y) ** 2);
                    const dEnd = Math.sqrt((cp.x - ridgeLine.end.x) ** 2 + (cp.y - ridgeLine.end.y) ** 2);
                    if (dStart <= dEnd) cornerToInternal[i] = ridgeStart3D;
                    else cornerToInternal[i] = ridgeEnd3D;
                }
            }

            const createPanel = (verts: THREE.Vector3[]) => {
                if (verts.length < 3) return;
                const verticalOffset = thickness * 1.2;
                const topVerts = verts.map(v => new THREE.Vector3(v.x, v.y + verticalOffset, v.z));
                const pos: number[] = [];
                const pushTri = (vArr: THREE.Vector3[], i1: number, i2: number, i3: number) => {
                    pos.push(vArr[i1].x, vArr[i1].y, vArr[i1].z);
                    pos.push(vArr[i2].x, vArr[i2].y, vArr[i2].z);
                    pos.push(vArr[i3].x, vArr[i3].y, vArr[i3].z);
                };
                for (let i = 1; i < verts.length - 1; i++) {
                    pushTri(topVerts, 0, i, i + 1);
                    pushTri(verts, 0, i + 1, i);
                }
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
                const m = new THREE.Mesh(geom, topMaterial);
                roofGroup.add(m);
            };

            for (let i = 0; i < roofPolygon.length; i++) {
                const p1_2d = roofPolygon[i];
                const p2_2d = roofPolygon[(i + 1) % roofPolygon.length];
                const v1_int = cornerToInternal[i];
                const v2_int = cornerToInternal[(i + 1) % roofPolygon.length];

                if (v1_int && v2_int) {
                    const p1 = new THREE.Vector3(p1_2d.x, riseHeight, -p1_2d.y);
                    const p2 = new THREE.Vector3(p2_2d.x, riseHeight, -p2_2d.y);
                    if (v1_int.distanceTo(v2_int) < EPSILON) {
                        const geom = new THREE.BufferGeometry();
                        const vertices = new Float32Array([
                            p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, v1_int.x, v1_int.y, v1_int.z,
                            p1.x, p1.y, p1.z, v1_int.x, v1_int.y, v1_int.z, p2.x, p2.y, p2.z
                        ]);
                        geom.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
                        geom.computeVertexNormals();
                        const w = new THREE.Mesh(geom, baseMaterial);
                        roofGroup.add(w);
                    } else {
                        createPanel([p1, p2, v2_int, v1_int]);
                    }
                }
            }

            const ridgeMaterial = new THREE.LineBasicMaterial({ color: 0xFF0000, linewidth: 2 });
            const getPoint3D_Line = (p2d: { x: number, y: number }) => {
                const d = getDistToContour(p2d);
                let z = riseHeight;
                if (d > EPSILON && maxDist > EPSILON) z += (d / maxDist) * runHeight;
                return new THREE.Vector3(p2d.x, z, -p2d.y);
            };
            if (ridgeLine && ridgeLine.start && ridgeLine.end) {
                const p1 = getPoint3D_Line(ridgeLine.start);
                const p2 = getPoint3D_Line(ridgeLine.end);
                const geom = new THREE.BufferGeometry().setFromPoints([p1, p2]);
                const line = new THREE.Line(geom, ridgeMaterial);
                line.position.y += 0.05;
                roofGroup.add(line);
            }
        }
    };

    // Camera view switching functions
    const switchCameraView = (view: CameraUtils.CameraViewType) => {
        if (!cameraRef.current || !orthographicCameraRef.current || !controlsRef.current) return;

        const result = CameraUtils.switchCameraView(
            view,
            cameraRef.current,
            orthographicCameraRef.current,
            controlsRef.current
        );

        setCurrentView(view);
        setCurrentCameraType(result.cameraType);
        activeCameraRef.current = result.activeCamera;
    };

    // Listen for updates
    useEffect(() => {
        if (dataLoaded) {
            rebuildRoof(roofStyle, shedDirection, runValue, riseValue);
        }
    }, [shedDirection, runValue, riseValue, roofStyle, dataLoaded]);

    return (
        <div className="relative w-full h-screen">
            {/* Camera Views Control - Top Center */}
            <CameraControls
                currentView={currentView}
                currentCameraType={currentCameraType}
                onViewChange={switchCameraView}
            />

            {/* Left Panel - Back to 2D */}
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                <Link href="/2d" className="bg-white p-2 rounded shadow hover:bg-gray-100 font-bold text-center">
                    Back to 2D
                </Link>
                <Link href="/3d-2d-view" className="bg-blue-600 text-white p-2 rounded shadow hover:bg-blue-700 font-bold text-center">
                    📐 View 2D Outline
                </Link>

                {/* Shed Direction Control */}
                {dataLoaded && (
                    <div className="bg-white/90 p-3 rounded shadow flex flex-col gap-3">
                        {/* Direction */}
                        <div>
                            <p className="text-xs font-semibold mb-2 text-gray-700">Shed Direction</p>
                            <div className="grid grid-cols-2 gap-1">
                                <button
                                    onClick={() => setShedDirection('up')}
                                    className={`px-2 py-1 text-xs rounded transition ${shedDirection === 'up'
                                        ? 'bg-blue-500 text-white font-bold'
                                        : 'bg-gray-100 hover:bg-gray-200'
                                        }`}
                                >
                                    ↑ Up
                                </button>
                                <button
                                    onClick={() => setShedDirection('down')}
                                    className={`px-2 py-1 text-xs rounded transition ${shedDirection === 'down'
                                        ? 'bg-blue-500 text-white font-bold'
                                        : 'bg-gray-100 hover:bg-gray-200'
                                        }`}
                                >
                                    ↓ Down
                                </button>
                                <button
                                    onClick={() => setShedDirection('left')}
                                    className={`px-2 py-1 text-xs rounded transition ${shedDirection === 'left'
                                        ? 'bg-blue-500 text-white font-bold'
                                        : 'bg-gray-100 hover:bg-gray-200'
                                        }`}
                                >
                                    ← Left
                                </button>
                                <button
                                    onClick={() => setShedDirection('right')}
                                    className={`px-2 py-1 text-xs rounded transition ${shedDirection === 'right'
                                        ? 'bg-blue-500 text-white font-bold'
                                        : 'bg-gray-100 hover:bg-gray-200'
                                        }`}
                                >
                                    → Right
                                </button>
                            </div>
                        </div>

                        {/* Rise and Run Inputs */}
                        <div className="border-t pt-2">
                            <div className="mb-2">
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                    Rise (Base Height): {riseValue}mm
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="3000"
                                    step="10"
                                    value={riseValue}
                                    onChange={(e) => setRiseValue(Number(e.target.value))}
                                    className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                    Run (Slope Height): {runValue}mm
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="3000"
                                    step="10"
                                    value={runValue}
                                    onChange={(e) => setRunValue(Number(e.target.value))}
                                    className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                        </div>
                    </div>
                )}
            </div>
            <div className="absolute top-4 right-4 z-10 bg-white/80 p-4 rounded shadow">
                <h1 className="text-xl font-bold mb-2">3D View</h1>
                <p className="text-sm text-gray-600">Roof conversion demo</p>
                {dataLoaded && (
                    <div className="mt-2 text-xs border-t pt-2">
                        <p className="text-green-600 font-bold mb-1">Data loaded from 2D</p>
                        {debugInfo && (
                            <>
                                <div className="mb-2">
                                    <p className="font-semibold text-gray-800">Roof Settings:</p>
                                    <ul className="list-disc pl-4 text-gray-600">
                                        <li>Style: {debugInfo.roof.style || 'N/A'}</li>
                                        <li>Overhang: {debugInfo.roof.overhang} mm</li>
                                        <li>Run: {debugInfo.roof.run} mm</li>
                                        <li>Rise: {debugInfo.roof.rise} mm</li>
                                        <li>Grid Unit: {debugInfo.roof.gridUnit || 900} mm</li>
                                        {debugInfo.roof.shedDirection && (
                                            <li className="text-blue-600 font-semibold">
                                                Shed Direction: {debugInfo.roof.shedDirection}
                                            </li>
                                        )}
                                    </ul>
                                </div>
                                {debugInfo.roofPolygon && debugInfo.roofPolygon.length > 0 && (
                                    <div className="mb-2 max-h-32 overflow-y-auto">
                                        <p className="font-semibold text-gray-800">Boundary Points ({debugInfo.roofPolygon.length}):</p>
                                        <div className="text-gray-600 text-xs font-mono">
                                            {debugInfo.roofPolygon.map((point: any, index: number) => (
                                                <div key={index} className="py-0.5">
                                                    P{index + 1}: ({point.x.toFixed(1)}, {point.y.toFixed(1)})
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {debugInfo.roofBoundaries && (
                                    <div className="mb-2">
                                        <p className="font-semibold text-gray-800">Roof Boundary Lines:</p>
                                        <div className="text-gray-600 text-xs">
                                            {debugInfo.roofBoundaries.redLine && (
                                                <div className="py-0.5">
                                                    <span className="font-semibold" style={{ color: '#FF1744' }}>Red Line (Outer):</span> {debugInfo.roofBoundaries.redLine.points.length / 2} points
                                                </div>
                                            )}
                                            {debugInfo.roofBoundaries.blueLine && (
                                                <div className="py-0.5">
                                                    <span className="font-semibold" style={{ color: '#00BFFF' }}>Blue Line (Inner):</span> {debugInfo.roofBoundaries.blueLine.points.length / 2} points
                                                </div>
                                            )}
                                            {debugInfo.roofBoundaries.ridgeLine && (
                                                <div className="py-0.5">
                                                    <span className="font-semibold" style={{ color: '#00C853' }}>Ridge Line:</span> Yes
                                                </div>
                                            )}
                                            {debugInfo.roofBoundaries.hipLines && debugInfo.roofBoundaries.hipLines.length > 0 && (
                                                <div className="py-0.5">
                                                    <span className="font-semibold" style={{ color: '#FF6B00' }}>Hip Lines:</span> {debugInfo.roofBoundaries.hipLines.length} lines
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>
            <div ref={mountRef} className="w-full h-full" />
        </div>
    );
};

export default Page3D;
