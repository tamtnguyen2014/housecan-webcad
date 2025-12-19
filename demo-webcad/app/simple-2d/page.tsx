'use client';
import { useEffect, useRef, useState } from 'react';
import {
  SimpleFloorPlanViewer,
  SimpleFloorPlan3DViewer,
  FloorPlanDataItem,
  CountingObjectItem,
} from '../../../src';

const DATA_FILES = [
  {
    id: 'scan1',
    label: 'Scan 1',
    path: '/assets/29251218/Scan_1/DATA_JSON_FORMAT.json',
  },
  {
    id: 'scan2',
    label: 'Scan 2',
    path: '/assets/29251218/Scan_2/DATA_JSON_FORMAT.json',
  },
  {
    id: 'scan3',
    label: 'Scan 3',
    path: '/assets/29251218/Scan_3/DATA_JSON_FORMAT.json',
  },
] as const;

type ViewMode = '2D' | '3D';
type CameraMode = 'IN' | 'OUT';

const Simple2DPage = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewer2DRef = useRef<SimpleFloorPlanViewer | null>(null);
  const viewer3DRef = useRef<SimpleFloorPlan3DViewer | null>(null);
  const [currentFile, setCurrentFile] = useState<string>(DATA_FILES[2].id); // Default to Scan 3
  const [viewMode, setViewMode] = useState<ViewMode>('2D');
  const [cameraMode, setCameraMode] = useState<CameraMode>('OUT');

  useEffect(() => {
    if (!containerRef.current) return;

    // Initialize viewer based on current view mode
    if (viewMode === '2D') {
      const viewer = new SimpleFloorPlanViewer(containerRef.current);
      viewer2DRef.current = viewer;

      // Load the initial data
      const initialFile = DATA_FILES.find((f) => f.id === currentFile);
      if (initialFile) {
        loadFloorPlanData2D(viewer, initialFile.path);
      }
    } else {
      const viewer = new SimpleFloorPlan3DViewer(containerRef.current);
      viewer3DRef.current = viewer;

      // Load the initial data
      const initialFile = DATA_FILES.find((f) => f.id === currentFile);
      if (initialFile) {
        loadFloorPlanData3D(viewer, initialFile.path);
      }
    }

    // Cleanup on unmount or view mode change
    return () => {
      if (viewer2DRef.current) {
        viewer2DRef.current.destroy();
        viewer2DRef.current = null;
      }
      if (viewer3DRef.current) {
        viewer3DRef.current.destroy();
        viewer3DRef.current = null;
      }
    };
  }, [viewMode]);

  const loadFloorPlanData2D = async (
    viewer: SimpleFloorPlanViewer,
    filePath: string
  ) => {
    try {
      // Load floor plan data from public folder
      const response = await fetch(filePath);
      const jsonData: FloorPlanDataItem[] = await response.json();

      // Load data into viewer
      await viewer.loadData(jsonData);
    } catch (error) {
      console.error('Error loading floor plan data:', error);
    }
  };

  const loadFloorPlanData3D = async (
    viewer: SimpleFloorPlan3DViewer,
    filePath: string
  ) => {
    try {
      // Load floor plan data from public folder
      const response = await fetch(filePath);
      const jsonData: FloorPlanDataItem[] = await response.json();

      // Load data into viewer
      await viewer.loadData(jsonData);
    } catch (error) {
      console.error('Error loading floor plan data:', error);
    }
  };

  const handleFileChange = async (fileId: string) => {
    const selectedFile = DATA_FILES.find((f) => f.id === fileId);
    if (!selectedFile) return;

    setCurrentFile(fileId);

    if (viewMode === '2D' && viewer2DRef.current) {
      await loadFloorPlanData2D(viewer2DRef.current, selectedFile.path);
    } else if (viewMode === '3D' && viewer3DRef.current) {
      await loadFloorPlanData3D(viewer3DRef.current, selectedFile.path);
    }
  };

  const handleViewModeChange = async (mode: ViewMode) => {
    if (mode === viewMode) return;

    // Destroy current viewer
    if (viewMode === '2D' && viewer2DRef.current) {
      viewer2DRef.current.destroy();
      viewer2DRef.current = null;
    } else if (viewMode === '3D' && viewer3DRef.current) {
      viewer3DRef.current.destroy();
      viewer3DRef.current = null;
    }

    setViewMode(mode);

    // Reset camera mode to OUT when switching views
    if (mode === '2D' || mode === '3D') {
      setCameraMode('OUT');
    }

    // Initialize new viewer
    if (!containerRef.current) return;

    const selectedFile = DATA_FILES.find((f) => f.id === currentFile);
    if (!selectedFile) return;

    if (mode === '2D') {
      const viewer = new SimpleFloorPlanViewer(containerRef.current);
      viewer2DRef.current = viewer;
      await loadFloorPlanData2D(viewer, selectedFile.path);
    } else {
      const viewer = new SimpleFloorPlan3DViewer(containerRef.current);
      viewer3DRef.current = viewer;
      await loadFloorPlanData3D(viewer, selectedFile.path);
    }
  };

  const handleResetZoom = () => {
    if (viewMode === '2D') {
      viewer2DRef.current?.resetZoom();
    } else {
      viewer3DRef.current?.resetView();
    }
  };

  const handleCameraModeChange = (mode: CameraMode) => {
    if (!viewer3DRef.current || viewMode !== '3D') return;

    if (mode === 'IN') {
      viewer3DRef.current.switchToInMode();
      setCameraMode('IN');
    } else {
      viewer3DRef.current.switchToOutMode();
      setCameraMode('OUT');
    }
  };

  return (
    <div className='flex flex-col h-screen bg-gray-50'>
      {/* Header */}
      <header className='bg-white shadow-sm border-b border-gray-200 px-6 py-4'>
        <div className='flex items-center justify-between'>
          <div>
            <h1 className='text-2xl font-bold text-gray-800'>
              Simple Floor Plan Viewer
            </h1>
            <p className='text-sm text-gray-600 mt-1'>
              Simplified viewer for displaying Walls, Rooms, and Counting
              Objects
            </p>
          </div>
          <div className='flex items-center gap-4'>
            {/* View mode toggle */}
            <div className='flex items-center gap-2 border-r border-gray-300 pr-4'>
              <button
                onClick={() => handleViewModeChange('2D')}
                className={`px-4 py-2 rounded-md transition-colors ${
                  viewMode === '2D'
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                2D
              </button>
              <button
                onClick={() => handleViewModeChange('3D')}
                className={`px-4 py-2 rounded-md transition-colors ${
                  viewMode === '3D'
                    ? 'bg-blue-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                3D
              </button>
            </div>
            {/* Camera mode toggle (only for 3D view) */}
            {viewMode === '3D' && (
              <div className='flex items-center gap-2 border-r border-gray-300 pr-4'>
                <button
                  onClick={() => handleCameraModeChange('OUT')}
                  className={`px-4 py-2 rounded-md transition-colors ${
                    cameraMode === 'OUT'
                      ? 'bg-green-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                  title="Bird's eye view"
                >
                  OUT
                </button>
                <button
                  onClick={() => handleCameraModeChange('IN')}
                  className={`px-4 py-2 rounded-md transition-colors ${
                    cameraMode === 'IN'
                      ? 'bg-green-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                  title="First-person view"
                >
                  IN
                </button>
              </div>
            )}
            {/* File selection buttons */}
            <div className='flex items-center gap-2 border-r border-gray-300 pr-4'>
              {DATA_FILES.map((file) => (
                <button
                  key={file.id}
                  onClick={() => handleFileChange(file.id)}
                  className={`px-4 py-2 rounded-md transition-colors ${
                    currentFile === file.id
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {file.label}
                </button>
              ))}
            </div>
            <button
              onClick={handleResetZoom}
              className='px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors'
            >
              {viewMode === '2D' ? 'Reset Zoom' : 'Reset View'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className='flex-1 relative'>
        <div
          ref={containerRef}
          className='absolute inset-0 bg-white'
          style={{ width: '100%', height: '100%' }}
        />
      </main>

      {/* Footer with instructions */}
      <footer className='bg-white border-t border-gray-200 px-6 py-3'>
        <div className='flex items-center justify-between text-sm text-gray-600'>
          <div className='flex items-center gap-6'>
            {viewMode === '2D' ? (
              <>
                <span>🖱️ Drag to pan</span>
                <span>🔍 Scroll to zoom</span>
                <span>🎯 Hover over objects for details</span>
              </>
            ) : cameraMode === 'IN' ? (
              <>
                <span>🖱️ Click to enable mouse look</span>
                <span>⌨️ Arrow Keys or WASD to move</span>
                <span>🚪 Walk through doors and openings</span>
                <span className='text-green-600 font-semibold'>First-Person Mode</span>
              </>
            ) : (
              <>
                <span>🖱️ Left click + drag to rotate</span>
                <span>🖱️ Right click + drag to pan</span>
                <span>🔍 Scroll to zoom</span>
              </>
            )}
          </div>
          <span className='text-xs text-gray-400'>
            Simple Floor Plan Package - Walls, Rooms & Objects ({viewMode} View{viewMode === '3D' ? ` - ${cameraMode}` : ''})
          </span>
        </div>
      </footer>
    </div>
  );
};

export default Simple2DPage;

