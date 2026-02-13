'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
// @ts-ignore
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls';
import { RoofGeometryBuilder, RoofData } from '../utils/roofGeometryBuilder';
import CameraControls from './CameraControls';
import * as CameraUtils from '../utils/cameraUtils';

interface RoofViewer3DProps {
    data: any | null;
    onBack?: () => void;
}

const RoofViewer3D = ({ data, onBack }: RoofViewer3DProps) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const [dataLoaded, setDataLoaded] = useState(false);
    const [debugInfo, setDebugInfo] = useState<any>(null);

    // Shed direction control
    const [shedDirection, setShedDirection] = useState<'up' | 'down' | 'left' | 'right'>('up');
    const [runValue, setRunValue] = useState<number>(0);
    const [riseValue, setRiseValue] = useState<number>(0);
    const [roofStyle, setRoofStyle] = useState<string>('shed');
    const [irimoyaWidthRatio, setIrimoyaWidthRatio] = useState<number>(0.5);
    const [hasChidori, setHasChidori] = useState<boolean>(false);
    const [useWhiteMode, setUseWhiteMode] = useState<boolean>(true);

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const orthographicCameraRef = useRef<THREE.OrthographicCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<any>(null);
    const roofGroupRef = useRef<THREE.Group | null>(null); // Group to hold all roof parts
    const roofDataRef = useRef<any>(null);
    const [currentView, setCurrentView] = useState<CameraUtils.CameraViewType>('perspective');
    const [currentCameraType, setCurrentCameraType] = useState<CameraUtils.CameraType>('perspective');
    const activeCameraRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);

    const roofsRef = useRef<RoofData[]>([]);

    useEffect(() => {
        if (!mountRef.current) return;

        let floorPlanData: any = null;
        let globalRoofSettings: any = null;

        // Load data
        try {
            console.log('[RoofViewer3D] ========== LOADING DATA START ==========');
            const payload = data;

            if (payload) {
                const parsedPayload = payload;
                floorPlanData = parsedPayload.floorPlan || parsedPayload;
                globalRoofSettings = parsedPayload.roofSettings || {};

                // Check for array of roofs
                let roofsToLoad: any[] = [];
                if (parsedPayload.roofBoundariesArray && Array.isArray(parsedPayload.roofBoundariesArray)) {
                    roofsToLoad = parsedPayload.roofBoundariesArray;
                    console.log(`[RoofViewer3D] Found ${roofsToLoad.length} roofs in array`);
                } else if (parsedPayload.roofBoundaries) {
                    roofsToLoad = [parsedPayload.roofBoundaries]; // Legacy single
                    console.log('[RoofViewer3D] Found single legacy roof');
                }

                // Process roofs
                const processedRoofs: RoofData[] = [];

                roofsToLoad.forEach((item: any, index: number) => {
                    const offsetPolygon = item.offsetPolygon || (item.redLine ? chunkPoints(item.redLine.points) : []);
                    const polygon = item.polygon || (item.blueLine ? chunkPoints(item.blueLine.points) : []);

                    const style = item.style || globalRoofSettings?.style || 'flat';
                    const run = item.run || globalRoofSettings?.run || 300;
                    const rise = item.rise || globalRoofSettings?.rise || 100;
                    const overhang = item.overhang || globalRoofSettings?.overhang || 400;
                    const shedDirection = item.shedDirection || globalRoofSettings?.shedDirection || 'up';
                    const hasChidori = item.hasChidori !== undefined ? item.hasChidori : (globalRoofSettings?.hasChidori || false);

                    const parseLine = (l: any) => ({
                        start: { x: l.points[0], y: l.points[1] },
                        end: { x: l.points[2], y: l.points[3] },
                        length: 0
                    });

                    let ridgeLine = item.ridgeLine ? parseLine(item.ridgeLine) : undefined;
                    let hipLines = undefined;
                    if (item.hipLines && Array.isArray(item.hipLines)) {
                        hipLines = item.hipLines.map((l: any) => parseLine(l));
                    }

                    if (polygon.length >= 3) {
                        processedRoofs.push({
                            polygon,
                            offsetPolygon: offsetPolygon.length > 0 ? offsetPolygon : undefined,
                            style,
                            run,
                            rise,
                            overhang,
                            shedDirection,
                            hasChidori,
                            ridgeLine,
                            hipLines,
                            faces: item.faces
                        });
                    }
                });

                function chunkPoints(flat: number[]) {
                    const res = [];
                    if (flat) for (let i = 0; i < flat.length; i += 2) res.push({ x: flat[i], y: flat[i + 1] });
                    return res;
                }

                roofsRef.current = processedRoofs;

                if (processedRoofs.length > 0) {
                    const first = processedRoofs[0];
                    roofDataRef.current = first;

                    setShedDirection(first.shedDirection || 'up');
                    setRunValue(first.run || 300);
                    setRiseValue(first.rise || 100);
                    setRoofStyle(first.style || 'shed');
                    setHasChidori(first.hasChidori || false);
                }

                setDebugInfo({
                    roofCount: processedRoofs.length,
                    roofs: processedRoofs,
                    stats: {
                        rooms: floorPlanData.rooms?.length || 0,
                    }
                });

                setDataLoaded(true);
            }
        } catch (e) {
            console.error('[RoofViewer3D] Error parsing data:', e);
        }

        const width = mountRef.current.clientWidth;
        const height = mountRef.current.clientHeight;

        // Standard Three.js setup
        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xf0f0f0);
        sceneRef.current = scene;

        const aspect = width / height;
        const camera = CameraUtils.createPerspectiveCamera(aspect);
        cameraRef.current = camera;

        const orthographicCamera = CameraUtils.createOrthographicCamera(aspect);
        orthographicCameraRef.current = orthographicCamera;

        activeCameraRef.current = camera;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setSize(width, height);
        renderer.setPixelRatio(window.devicePixelRatio);
        mountRef.current.innerHTML = ''; // Clear previous
        mountRef.current.appendChild(renderer.domElement);
        rendererRef.current = renderer;

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.05;
        controlsRef.current = controls;

        const ambientLight = new THREE.AmbientLight(0xffffff, 2);
        scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(50, 50, 50);
        directionalLight.castShadow = true;
        scene.add(directionalLight);

        const gridUnitMm = globalRoofSettings?.gridUnit || 900;
        const gridCellSize = gridUnitMm / 1000;
        const gridDivisions = 100;
        const totalGridSize = gridCellSize * gridDivisions;
        const gridHelper = new THREE.GridHelper(totalGridSize, gridDivisions);
        scene.add(gridHelper);

        const axesHelper = new THREE.AxesHelper(500);
        scene.add(axesHelper);

        let animationFrameId: number;
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);
            if (controlsRef.current) controlsRef.current.update();
            const currentCamera = activeCameraRef.current || camera;
            if (rendererRef.current && sceneRef.current) {
                rendererRef.current.render(sceneRef.current, currentCamera);
            }
        };

        animate();

        const handleResize = () => {
            if (mountRef.current && cameraRef.current && orthographicCameraRef.current && rendererRef.current) {
                const newWidth = mountRef.current.clientWidth;
                const newHeight = mountRef.current.clientHeight;
                const newAspect = newWidth / newHeight;

                // Update perspective camera
                cameraRef.current.aspect = newAspect;
                cameraRef.current.updateProjectionMatrix();

                // Update orthographic camera
                const frustumSize = 50;
                orthographicCameraRef.current.left = frustumSize * newAspect / -2;
                orthographicCameraRef.current.right = frustumSize * newAspect / 2;
                orthographicCameraRef.current.top = frustumSize / 2;
                orthographicCameraRef.current.bottom = frustumSize / -2;
                orthographicCameraRef.current.updateProjectionMatrix();

                rendererRef.current.setSize(newWidth, newHeight);
            }
        };

        const resizeObserver = new ResizeObserver(() => handleResize());
        resizeObserver.observe(mountRef.current);

        return () => {
            resizeObserver.disconnect();
            if (mountRef.current && renderer.domElement) {
                mountRef.current.innerHTML = '';
            }
            renderer.dispose();
            cancelAnimationFrame(animationFrameId);
        };
    }, [data]); // Re-run if data changes

    const rebuildRoof = (
        style: string,
        newDirection: string,
        currentRun: number,
        currentRise: number,
        irimoyaRatio: number,
        hasChidori: boolean,
        whiteMode: boolean
    ) => {
        if (!sceneRef.current) return;

        // Cleanup old group
        if (roofGroupRef.current) {
            sceneRef.current.remove(roofGroupRef.current);
            roofGroupRef.current = null;
        }

        const builder = new RoofGeometryBuilder(whiteMode);
        const mainGroup = new THREE.Group();

        // If we have multiple roofs loaded
        if (roofsRef.current.length > 0) {
            roofsRef.current.forEach((roofData, index) => {
                // For now, we apply the UI controls (style, run, rise) to ALL roofs
                // effectively overriding their individual settings.

                const effectiveStyle = roofData.style || style;
                const effectiveDirection = roofData.shedDirection || newDirection;

                const updatedRoofData: RoofData = {
                    ...roofData,
                    style: effectiveStyle as any,
                    shedDirection: effectiveDirection as any,
                    run: currentRun, // Allow global run/rise edit for now (easier visualization tuning)
                    rise: currentRise,
                    irimoyaRatio: irimoyaRatio,
                    hasChidori: hasChidori,
                    // Preserve geometry
                    polygon: roofData.polygon,
                    offsetPolygon: roofData.offsetPolygon,
                    ridgeLine: roofData.ridgeLine,
                    hipLines: roofData.hipLines
                };

                try {
                    const mesh = builder.buildRoof(updatedRoofData);
                    mainGroup.add(mesh);
                } catch (e) {
                    console.error(`Error building roof ${index}:`, e);
                }
            });
        }

        sceneRef.current.add(mainGroup);
        roofGroupRef.current = mainGroup;
        console.log(`[RoofViewer3D] Rebuilt ${roofsRef.current.length} roofs`);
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
        if (dataLoaded && sceneRef.current) {
            rebuildRoof(roofStyle, shedDirection, runValue, riseValue, irimoyaWidthRatio, hasChidori, useWhiteMode);
        }
    }, [shedDirection, runValue, riseValue, roofStyle, irimoyaWidthRatio, hasChidori, useWhiteMode, dataLoaded]);

    return (
        <div className="relative w-full h-full"> {/* Changed from h-screen to h-full for embedding */}
            {/* Camera Views Control - Top Center */}
            <CameraControls
                currentView={currentView}
                currentCameraType={currentCameraType}
                onViewChange={switchCameraView}
            />

            {/* Left Panel - Back to 2D */}
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
                <button
                    onClick={onBack}
                    className="bg-white p-2 rounded shadow hover:bg-gray-100 font-bold text-center text-black"
                >
                    Back to 2D
                </button>
                {/* 
                <Link href="/2dElevation" className="bg-blue-600 text-white p-2 rounded shadow hover:bg-blue-700 font-bold text-center">
                    📐 View 2D Elevation
                </Link>
                */}

                {/* Shed Direction Control */}
                {dataLoaded && (
                    <div className="bg-white/90 p-3 rounded shadow flex flex-col gap-3 text-black">
                        {/* White Mode Toggle */}
                        <div className="flex items-center gap-2 border-b pb-2 mb-2">
                            <input
                                type="checkbox"
                                id="white-mode-toggle"
                                checked={useWhiteMode}
                                onChange={(e) => setUseWhiteMode(e.target.checked)}
                                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            />
                            <label htmlFor="white-mode-toggle" className="text-sm font-semibold text-gray-700 cursor-pointer">
                                Using White color for mode
                            </label>
                        </div>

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

                        {/* Irimoya Width Control */}
                        {roofStyle === 'irimoya' && (
                            <div className="border-t pt-2 mt-2">
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                    Irimoya Width Ratio: {irimoyaWidthRatio.toFixed(2)}
                                </label>
                                <input
                                    type="range"
                                    min="0.1"
                                    max="0.9"
                                    step="0.05"
                                    value={irimoyaWidthRatio}
                                    onChange={(e) => setIrimoyaWidthRatio(Number(e.target.value))}
                                    className="w-full h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                />
                                <p className="text-[10px] text-gray-500 mt-1">Controls the width of the gable base</p>
                            </div>
                        )}

                        {/* Rise and Run Inputs */}
                        <div className="border-t pt-2 mt-2">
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

                        {/* Chidori Toggle */}
                        {(roofStyle === 'irimoya' || roofStyle === 'hip' || roofStyle === 'gable') && (
                            <div className="border-t pt-2 mt-2">
                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="cd-chidori-toggle"
                                        checked={hasChidori}
                                        onChange={(e) => setHasChidori(e.target.checked)}
                                        className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <label htmlFor="cd-chidori-toggle" className="text-xs font-semibold text-gray-700 cursor-pointer">
                                        Show Chidori Hafu
                                    </label>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
            <div className="absolute top-4 right-4 z-10 bg-white/80 p-4 rounded shadow text-black">
                <h1 className="text-xl font-bold mb-2">3D View</h1>
                <p className="text-sm text-gray-600">Roof conversion demo</p>
                {dataLoaded && (
                    <div className="mt-2 text-xs border-t pt-2">
                        <p className="text-green-600 font-bold mb-1">Data loaded</p>
                        {debugInfo && (
                            <>
                                <div className="mb-2">
                                    <p className="font-semibold text-gray-800">Roofs ({debugInfo.roofCount || 0}):</p>
                                    <div className="max-h-64 overflow-y-auto">
                                        {debugInfo.roofs && debugInfo.roofs.map((roof: any, idx: number) => (
                                            <div key={idx} className="mb-2 border-b pb-2">
                                                <p className="font-bold text-xs text-blue-600">Roof #{idx + 1}</p>
                                                <ul className="list-disc pl-4 text-gray-600 text-[10px]">
                                                    <li>Style: {roof.style || 'N/A'}</li>
                                                    <li>Overhang: {roof.overhang} mm</li>
                                                    <li>Run: {roof.run} mm</li>
                                                    <li>Rise: {roof.rise} mm</li>
                                                    <li>Points: {roof.polygon?.length || 0}</li>
                                                    <li>Ridge Line: {roof.ridgeLine ? 'Yes' : 'No'}</li>
                                                    <li>Hip Lines: {roof.hipLines?.length || 0}</li>
                                                    {roof.shedDirection && (
                                                        <li className="text-blue-600 font-semibold">
                                                            Shed Direction: {roof.shedDirection}
                                                        </li>
                                                    )}
                                                </ul>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </div>
            <div ref={mountRef} className="w-full h-full" />
        </div >
    );
};

export default RoofViewer3D;
