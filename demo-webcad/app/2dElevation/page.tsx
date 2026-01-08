'use client';
import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import ElevationViewer from './components/ElevationViewer';

export default function ElevationPage() {
    const [dataLoaded, setDataLoaded] = useState(false);
    const [roofData, setRoofData] = useState<any>(null);

    useEffect(() => {
        // Load data from session storage to maintain context from 2D/3D pages
        try {
            const storedData = sessionStorage.getItem('floorPlanData');
            if (storedData) {
                const parsed = JSON.parse(storedData);
                const roofSettings = parsed.roofSettings || {};
                const floorPlan = parsed.floorPlan || parsed;
                
                // Find roof polygon
                let roofPolygon = roofSettings.offsetPolygon;
                if (!roofPolygon && floorPlan.rooms) {
                    const roofRoom = floorPlan.rooms.find((r: any) => r.isRoof || r.attributes?.isRoof);
                    if (roofRoom) roofPolygon = roofRoom.polygon;
                }

                setRoofData({
                    settings: roofSettings,
                    polygon: roofPolygon,
                    floorPlan: floorPlan
                });
                setDataLoaded(true);
            }
        } catch (e) {
            console.error('Error loading data for elevations', e);
        }
    }, []);

    if (!dataLoaded) {
        return <div className="p-8 text-center text-gray-500">Loading elevation data...</div>;
    }

    return (
        <div className="flex flex-col h-screen bg-white">
            <div className="bg-slate-100 p-4 border-b flex items-center justify-between shadow-sm">
                <Link href="/3d" className="px-4 py-2 bg-white border border-gray-300 rounded hover:bg-gray-50 font-medium text-sm text-gray-700">
                    ← Back to 3D
                </Link>
                <h1 className="text-xl font-bold text-gray-800">2D Roof Elevations (Line Drawing)</h1>
                <div className="w-24"></div> {/* Spacer */}
            </div>
            
            <div className="flex-1 overflow-auto p-8">
                <ElevationViewer data={roofData} />
            </div>
        </div>
    );
}
