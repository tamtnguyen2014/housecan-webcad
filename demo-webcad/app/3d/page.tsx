'use client';
import { useEffect, useState } from 'react';
import RoofViewer3D from './components/RoofViewer3D';
import { useRouter } from 'next/navigation';

const Page3D = () => {
    const [data, setData] = useState<any>(null);
    const router = useRouter();

    useEffect(() => {
        const storedData = sessionStorage.getItem('floorPlanData');
        if (storedData) {
            setData(JSON.parse(storedData));
        }
    }, []);

    const handleBack = () => {
        router.push('/2dRoof');
    };

    // If no data yet, show loading or empty state. 
    // RoofViewer3D handles data={null} gracefully (useEffect won't run logic), 
    // but better to wait for data or pass null.

    return <RoofViewer3D data={data} onBack={handleBack} />;
};

export default Page3D;
