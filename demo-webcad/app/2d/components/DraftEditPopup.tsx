import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { X, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw, RotateCw, ZoomIn, ZoomOut } from 'lucide-react';
import { DraftHandler } from '../../../../src/Optiframe/Handler/DraftHandler';

interface DraftEditPopupProps {
    onClose: () => void;
}

export const DraftEditPopup: React.FC<DraftEditPopupProps> = ({ onClose }) => {
    const [opacity, setOpacity] = useState(100);
    const handler = DraftHandler.getInstance();

    useEffect(() => {
        // Init state from selected draft
        const curr = handler.getSelectedOpacity();
        setOpacity(Math.round(curr));
    }, []);

    const handleMove = (dx: number, dy: number) => {
        handler.moveSelected(dx, dy);
    };

    const handleRotate = (angle: number) => {
        handler.rotateSelected(angle);
    };

    const handleZoom = (factor: number) => {
        handler.scaleSelected(factor);
    };

    const handleOpacity = (val: number) => {
        setOpacity(val);
        handler.setOpacitySelected(val);
    };

    return (
        <div className="absolute top-20 right-4 bg-white p-4 rounded-lg shadow-lg border w-72 z-50">
            <div className="flex justify-between items-center mb-4 border-b pb-2">
                <h3 className="font-bold text-sm">Edit Draft Image</h3>
                <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onClose}>
                    <X size={16} />
                </Button>
            </div>

            {/* Move */}
            <div className="mb-6">
                <div className="text-xs font-semibold mb-2 text-gray-500 uppercase tracking-wider">Move</div>
                <div className="flex flex-col items-center gap-2">
                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleMove(0, 1)}>
                        <ArrowUp size={16} />
                    </Button>
                    <div className="flex gap-2">
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleMove(-1, 0)}>
                            <ArrowLeft size={16} />
                        </Button>
                        <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleMove(1, 0)}>
                            <ArrowRight size={16} />
                        </Button>
                    </div>
                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => handleMove(0, -1)}>
                        <ArrowDown size={16} />
                    </Button>
                </div>
            </div>

            {/* Rotate */}
            <div className="mb-6">
                <div className="text-xs font-semibold mb-2 text-gray-500 uppercase tracking-wider">Rotate</div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => handleRotate(-5)}>
                        <RotateCcw size={14} className="mr-1" /> -5°
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => handleRotate(5)}>
                        <RotateCw size={14} className="mr-1" /> 5°
                    </Button>
                </div>
            </div>

            {/* Zoom */}
            <div className="mb-6">
                <div className="text-xs font-semibold mb-2 text-gray-500 uppercase tracking-wider">Zoom</div>
                <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => handleZoom(1.1)}>
                        <ZoomIn size={14} className="mr-1" /> +10%
                    </Button>
                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => handleZoom(0.9)}>
                        <ZoomOut size={14} className="mr-1" /> -10%
                    </Button>
                </div>
            </div>

            {/* Opacity */}
            <div className="mb-2">
                <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Opacity</span>
                    <span className="text-xs text-gray-700">{opacity}%</span>
                </div>
                <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={opacity}
                    onChange={(e) => handleOpacity(parseInt(e.target.value))}
                    className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                />
            </div>

            {/* Visibility Toggle */}
            <div className="flex items-center mt-4">
                <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                        type="checkbox"
                        className="form-checkbox h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                        defaultChecked={true}
                        onChange={(e) => handler.setVisibleSelected(e.target.checked)}
                    />
                    <span className="text-xs font-semibold text-gray-700">Show Image</span>
                </label>
            </div>
        </div>
    );
};
