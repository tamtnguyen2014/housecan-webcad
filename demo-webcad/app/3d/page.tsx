'use client';
import { useEffect, useRef, useState } from 'react';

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

    const rebuildRoof = (
        style: string,
        newDirection: string,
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

        const builder = new RoofGeometryBuilder();

        // Prepare RoofData, overriding dynamic values from controls
        const roofData: RoofData = {
            ...roofDataRef.current,
            polygon: roofPolygonRef.current,
            style: style as any,
            shedDirection: newDirection as any,
            run: currentRun,
            rise: currentRise,
            // Ensure overhang/offsetPolygon are preserved from roofDataRef if available
            offsetPolygon: roofDataRef.current.offsetPolygon,
            ridgeLine: roofDataRef.current.ridgeLine,
            hipLines: roofDataRef.current.hipLines
        };

        try {
            const roofGroup = builder.buildRoof(roofData);
            sceneRef.current.add(roofGroup);
            roofGroupRef.current = roofGroup;
            console.log(`[3D] Roof rebuilt successfully (Style: ${style})`);

            // Update debug info to reflect current state
            setDebugInfo((prev: any) => {
                if (!prev) return prev;
                return {
                    ...prev,
                    roof: {
                        ...prev.roof,
                        style: style,
                        shedDirection: newDirection,
                        run: currentRun,
                        rise: currentRise
                    }
                };
            });
        } catch (error) {
            console.error('[3D] Error building roof:', error);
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

            // Sync changes to Session Storage so 2D Elevation view sees the updates
            try {
                const stored = sessionStorage.getItem('floorPlanData');
                if (stored) {
                    const parsed = JSON.parse(stored);

                    // Initialize if missing
                    if (!parsed.roofSettings) parsed.roofSettings = {};

                    // Update with current 3D state
                    parsed.roofSettings.style = roofStyle;
                    parsed.roofSettings.shedDirection = shedDirection;
                    parsed.roofSettings.run = runValue;
                    parsed.roofSettings.rise = riseValue;
                    // Note: Overhang is not currently editable in 3D but preserved in storage

                    sessionStorage.setItem('floorPlanData', JSON.stringify(parsed));
                    // console.log('[3D] Auto-saved settings to sessionStorage');
                }
            } catch (e) {
                console.error('[3D] Error syncing to session storage:', e);
            }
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
                <Link href="/2dRoof" className="bg-white p-2 rounded shadow hover:bg-gray-100 font-bold text-center">
                    Back to 2D
                </Link>
                <Link href="/2dElevation" className="bg-blue-600 text-white p-2 rounded shadow hover:bg-blue-700 font-bold text-center">
                    📐 View 2D Elevation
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
