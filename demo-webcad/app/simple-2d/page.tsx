'use client';
import { useEffect, useRef, useState } from 'react';
import {
  SimpleFloorPlanViewer,
  FloorPlanDataItem,
  CountingObjectItem,
} from '../../../';

const Simple2DPage = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<SimpleFloorPlanViewer | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Initialize the Simple Floor Plan Viewer
    const viewer = new SimpleFloorPlanViewer(containerRef.current);
    viewerRef.current = viewer;

    // Load the data from JSON file
    loadFloorPlanData(viewer);

    // Cleanup on unmount
    return () => {
      viewer.destroy();
    };
  }, []);

  const loadFloorPlanData = async (viewer: SimpleFloorPlanViewer) => {
    try {
      // Load floor plan data from public folder
      const response = await fetch(
        '/assets/29251218/Scan_2/DATA_JSON_FORMAT.json'
      );
      const jsonData: FloorPlanDataItem[] = await response.json();

      // Load data into viewer
      await viewer.loadData(jsonData);
    } catch (error) {
      console.error('Error loading floor plan data:', error);
    }
  };

  const handleResetZoom = () => {
    viewerRef.current?.resetZoom();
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
          <button
            onClick={handleResetZoom}
            className='px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors'
          >
            Reset Zoom
          </button>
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
            <span>🖱️ Drag to pan</span>
            <span>🔍 Scroll to zoom</span>
            <span>🎯 Hover over objects for details</span>
          </div>
          <span className='text-xs text-gray-400'>
            Simple Floor Plan Package - Walls, Rooms & Objects
          </span>
        </div>
      </footer>
    </div>
  );
};

export default Simple2DPage;
