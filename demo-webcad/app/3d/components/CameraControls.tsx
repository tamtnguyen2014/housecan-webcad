'use client';

interface CameraControlsProps {
    currentView: 'perspective' | 'top' | 'front' | 'back' | 'left' | 'right';
    currentCameraType: 'perspective' | 'orthographic';
    onViewChange: (view: 'perspective' | 'top' | 'front' | 'back' | 'left' | 'right') => void;
}

export default function CameraControls({
    currentView,
    currentCameraType,
    onViewChange
}: CameraControlsProps) {
    return (
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-10">
            <div className="bg-white/90 p-3 rounded-lg shadow-lg">
                <div className="flex items-center justify-center gap-2 mb-2">
                    <p className="text-xs font-semibold text-center text-gray-700">Camera Views</p>
                    <span className={`text-[10px] px-2 py-0.5 rounded ${currentCameraType === 'orthographic'
                        ? 'bg-green-100 text-green-700 font-semibold'
                        : 'bg-blue-100 text-blue-700'}`}>
                        {currentCameraType === 'orthographic' ? '📐 Ortho' : '🎥 Persp'}
                    </span>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={() => onViewChange('perspective')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'perspective'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        🔄 Perspective
                    </button>
                    <button
                        onClick={() => onViewChange('top')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'top'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        ⬇ Top
                    </button>
                    <button
                        onClick={() => onViewChange('front')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'front'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        👁 Front
                    </button>
                    <button
                        onClick={() => onViewChange('back')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'back'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        🔙 Back
                    </button>
                    <button
                        onClick={() => onViewChange('left')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'left'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        ← Left
                    </button>
                    <button
                        onClick={() => onViewChange('right')}
                        className={`px-3 py-2 text-xs rounded transition ${currentView === 'right'
                            ? 'bg-purple-500 text-white font-bold shadow-md'
                            : 'bg-gray-100 hover:bg-gray-200'
                            }`}
                    >
                        → Right
                    </button>
                </div>
            </div>
        </div>
    );
}
