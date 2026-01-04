import React from 'react';
import { X } from 'lucide-react';

export type ShedRoofDirection = 'down' | 'up' | 'right' | 'left';

interface ShedRoofDirectionSelectorProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (direction: ShedRoofDirection) => void;
}

const ShedRoofDirectionSelector = ({ isOpen, onClose, onSelect }: ShedRoofDirectionSelectorProps) => {
    if (!isOpen) return null;

    const directions: { id: ShedRoofDirection; label: string; arrowStyle: string }[] = [
        {
            id: 'down',
            label: 'Down',
            arrowStyle: 'rotate-90', // Arrow pointing down
        },
        {
            id: 'up',
            label: 'Up',
            arrowStyle: '-rotate-90', // Arrow pointing up
        },
        {
            id: 'right',
            label: 'Right',
            arrowStyle: 'rotate-0', // Arrow pointing right
        },
        {
            id: 'left',
            label: 'Left',
            arrowStyle: 'rotate-180', // Arrow pointing left
        },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="relative w-[500px] bg-white rounded-lg shadow-xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 bg-gray-500 text-white">
                    <h2 className="text-xl font-bold">Select a Roof Direction</h2>
                    <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8">
                    <div className="grid grid-cols-2 gap-6">
                        {directions.map((direction) => (
                            <div
                                key={direction.id}
                                className="flex flex-col items-center cursor-pointer group"
                                onClick={() => onSelect(direction.id)}
                            >
                                <div className="w-full h-32 mb-2 transition-transform group-hover:scale-105 border-4 border-blue-800 rounded-md overflow-hidden bg-gray-200 flex items-center justify-center relative">
                                    {/* Arrow */}
                                    <svg
                                        className={`w-20 h-20 text-blue-800 ${direction.arrowStyle}`}
                                        fill="currentColor"
                                        viewBox="0 0 24 24"
                                    >
                                        <path d="M13 5h-2v11H8l4 4 4-4h-3z" />
                                    </svg>
                                </div>
                            </div>
                        ))}
                    </div>
                    <div className="mt-6 text-center text-sm font-medium text-gray-800">
                        *Arrowed direction shows the descending direction of the roof.
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ShedRoofDirectionSelector;
