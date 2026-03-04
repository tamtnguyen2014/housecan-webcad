import { useState, useRef, useCallback, useEffect } from 'react';
import Image from 'next/image';
import {
    GoogleMap,
    Marker,
    Polygon,
    useLoadScript,
} from '@react-google-maps/api';

import {
    Dialog,
    DialogClose,
    DialogContentWithoutPortal,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { setKey, getKey } from '@/utils/cookie';

type LatLng = google.maps.LatLngLiteral;

type Props = {
    open: boolean;
    setOpen: (open: boolean) => void;
    onImport?: (data: { points: { x: number; y: number; z: number }[]; center: { x: number; y: number; z: number } }) => void;
};

enum Step {
    Tutorial = 1,
    GoogleMap = 2,
}

const libraries: ('places' | 'geometry')[] = ['places', 'geometry'];

const containerStyle = {
    width: '100%',
    height: '500px',
};

const COOKIE_KEY = 'is-forgot-tutorial';

function SiteMapGoogleTutorialDialog({ open, setOpen, onImport }: Props) {
    const mapRef = useRef<google.maps.Map | null>(null);
    const [step, setStep] = useState(Step.Tutorial);
    const [paths, setPaths] = useState<LatLng[]>([]);
    const [search, setSearch] = useState<string>('');
    const [searchError, setSearchError] = useState<string>('');
    const [isForgotTutorial, setIsForgotTutorial] = useState(false);
    const [center, setCenter] = useState<LatLng>({
        lat: 35.6895,
        lng: 139.6917,
    });

    const { isLoaded } = useLoadScript({
        googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY as string,
        libraries,
    });

    useEffect(() => {
        if (open) {
            const forgot = getKey(COOKIE_KEY);
            if (forgot === 'true') {
                setStep(Step.GoogleMap);
            } else {
                setStep(Step.Tutorial);
            }
        }
    }, [open]);

    const handleMapClick = (e: google.maps.MapMouseEvent) => {
        if (e.latLng) {
            setPaths([...paths, { lat: e.latLng.lat(), lng: e.latLng.lng() }]);
        }
    };

    const handleClear = () => setPaths([]);

    const handleSearch = useCallback(async () => {
        if (!search.trim()) return;

        setSearchError('');

        try {
            const geocoder = new google.maps.Geocoder();
            const result = await geocoder.geocode({ address: search });

            const firstResult = result.results?.[0];
            const location = firstResult?.geometry?.location;

            if (location) {
                const newCenter: LatLng = location.toJSON();
                setCenter(newCenter);

                if (mapRef.current) {
                    mapRef.current.panTo(newCenter);
                    mapRef.current.setZoom(17);
                }
            } else {
                setSearchError('住所が見つかりませんでした');
            }
        } catch {
            setSearchError('検索中にエラーが発生しました');
        }
    }, [search]);

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
            handleSearch();
        }
    };

    const handleCurrentLocation = useCallback(() => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const newCenter = {
                        lat: position.coords.latitude,
                        lng: position.coords.longitude,
                    };
                    setCenter(newCenter);
                    if (mapRef.current) {
                        mapRef.current.panTo(newCenter);
                        mapRef.current.setZoom(17);
                    }
                },
                () => {
                    setSearchError('現在地を取得できませんでした');
                }
            );
        } else {
            setSearchError('ブラウザが位置情報をサポートしていません');
        }
    }, []);

    const onMapLoad = useCallback((map: google.maps.Map) => {
        mapRef.current = map;
    }, []);

    const handleImport = () => {
        if (paths.length < 3) {
            alert('敷地形状を指定してください (3点以上)');
            return;
        }

        // Convert LatLng to Cartesian (Meters)
        // Pick the first point as origin (or use center)
        const origin = paths[0];
        const latRef = (origin.lat * Math.PI) / 180;
        const R = 6378137; // Earth radius in meters

        const points = paths.map(p => {
            const dy = (p.lat - origin.lat) * (Math.PI / 180) * R;
            const dx = (p.lng - origin.lng) * (Math.PI / 180) * R * Math.cos(latRef);
            return { x: dx, y: 0, z: -dy }; // In our system, z is depth (mapped to -latitude)
        });

        // Calculate center of points
        const avgX = points.reduce((s, p) => s + p.x, 0) / points.length;
        const avgZ = points.reduce((s, p) => s + p.z, 0) / points.length;
        const center = { x: avgX, y: 0, z: avgZ };

        if (onImport) {
            onImport({ points, center });
        }

        handleClose();
    };

    const handleClose = () => {
        setOpen(false);
        setPaths([]);
        setSearch('');
        setSearchError('');
        setCenter({
            lat: 35.6895,
            lng: 139.6917,
        });
    };

    const handleNextStepTutorial = () => {
        if (isForgotTutorial) {
            setKey(COOKIE_KEY, 'true', 30); // 30 days
        }
        setStep(Step.GoogleMap);
    };

    const renderContentGoogleMap = () => {
        if (!isLoaded) return <div>読み込み中...</div>;

        return (
            <div>
                <div className='mb-6'>
                    {searchError && (
                        <p className='mb-1.5 text-sm text-red-500'>{searchError}</p>
                    )}
                    <div className='mb-1 flex items-center gap-2'>
                        <p className='basis-[7rem] text-sm font-medium text-black'>
                            住所 (〒)
                        </p>
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={handleKeyPress}
                            className='flex-1'
                        />
                        <div className='flex gap-2'>
                            <Button type='button' className='h-10' variant="default" onClick={handleSearch}>
                                検索
                            </Button>
                            <Button
                                type='button'
                                className='h-10'
                                variant="outline"
                                onClick={handleCurrentLocation}
                            >
                                現在地
                            </Button>
                        </div>
                    </div>
                    <h5 className='text-sm text-black'>
                        クリックにて敷地形状を指定してください。
                    </h5>
                </div>
                <div style={{ position: 'relative' }}>
                    <GoogleMap
                        mapContainerStyle={containerStyle}
                        center={center}
                        zoom={17}
                        onLoad={onMapLoad}
                        onClick={handleMapClick}
                    >
                        {paths.map((pos, index) => (
                            <Marker key={index} position={pos} />
                        ))}

                        {paths.length > 2 && (
                            <Polygon
                                paths={paths}
                                options={{
                                    fillColor: '#FF0000',
                                    fillOpacity: 0.3,
                                    strokeColor: '#FF0000',
                                    strokeOpacity: 0.8,
                                    strokeWeight: 2,
                                    clickable: false,
                                    draggable: false,
                                    editable: false,
                                    geodesic: false,
                                }}
                            />
                        )}
                    </GoogleMap>

                    <button
                        onClick={handleClear}
                        style={{
                            position: 'absolute',
                            top: 60,
                            right: 10,
                            background: '#fff',
                            border: '1px solid #ccc',
                            padding: '6px 10px',
                            cursor: 'pointer',
                            borderRadius: '4px',
                        }}
                    >
                        クリア
                    </button>
                </div>
            </div>
        );
    };

    const renderContentTutorial = () => {
        return (
            <div>
                <div className='mb-4'>
                    <h4 className='mb-2 text-[1.6rem] font-semibold'>
                        ①クリックして、敷地形状を指定します。
                    </h4>
                    <div className='flex gap-4 pl-4'>
                        <Image
                            src='/assets/image/image-gmap-1.png'
                            alt='Google map'
                            width={200}
                            height={200}
                        />
                        <div>
                            <p className='mb-1 text-black'>1）住所検索</p>
                            <p className='mb-1 text-black'>2）「現在地ボタン」</p>
                            <p className='mb-1 text-black'>3）マップをスクロールで拡大縮小</p>
                            <p className='text-black'>
                                のいずれかで使用したい土地を見つけます。
                            </p>
                        </div>
                    </div>
                </div>
                <div className='mb-4'>
                    <h4 className='mb-2 text-[1.6rem] font-semibold'>
                        ② [Housecanに取込] ボタンで敷地を取り込みます。
                    </h4>
                    <div className='flex gap-4 pl-4'>
                        <Image
                            src='/assets/image/image-gmap-2.png'
                            alt='Google map'
                            width={200}
                            height={200}
                        />
                        <div>
                            <p className='mb-1 text-black'>
                                画面 right-bottom [Housecanに取込] button は
                            </p>
                            <p className='mb-1 text-black'>
                                pin (marker) 3 point 以上 level valid
                            </p>
                            <p className='mb-1 text-black'>[Housecanに取込] button on click</p>
                            <p className='text-black'>land import</p>
                        </div>
                    </div>
                </div>
                <div className='flex items-center gap-2'>
                    <Checkbox
                        id='tutorial-checkbox'
                        className='h-[2rem] w-[2rem]'
                        checked={isForgotTutorial}
                        onCheckedChange={(checked) => setIsForgotTutorial(!!checked)}
                    />
                    <label
                        htmlFor='tutorial-checkbox'
                        className='cursor-pointer text-sm text-black select-none'
                    >
                        今後、このダイアログは表示しない
                    </label>
                </div>
            </div>
        );
    };

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogContentWithoutPortal className='bg-white px-8 sm:max-w-[90rem]'>
                <DialogHeader>
                    <DialogTitle className='text-lg font-semibold'>
                        Google mapで敷地を入力する
                    </DialogTitle>
                </DialogHeader>
                {step === Step.Tutorial && renderContentTutorial()}
                {step === Step.GoogleMap && renderContentGoogleMap()}
                <DialogFooter className='mt-6'>
                    <DialogClose asChild>
                        <Button variant={'outline'}>キャンセル</Button>
                    </DialogClose>
                    {step === Step.Tutorial ? (
                        <Button onClick={handleNextStepTutorial}>OK</Button>
                    ) : (
                        <Button onClick={handleImport}>Housecanに取込</Button>
                    )}
                </DialogFooter>
            </DialogContentWithoutPortal>
        </Dialog>
    );
}

export default SiteMapGoogleTutorialDialog;
