import React from 'react';
import { X } from 'lucide-react';
import Image from 'next/image';

export type ShedRoofDirection = 'down' | 'up' | 'right' | 'left';

interface ShedRoofDirectionSelectorProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (direction: ShedRoofDirection) => void;
}

const ShedRoofDirectionSelector = ({ isOpen, onClose, onSelect }: ShedRoofDirectionSelectorProps) => {
    if (!isOpen) return null;

    const directions: { id: ShedRoofDirection; label: string; iconSrc: string }[] = [
        {
            id: 'down',
            label: 'Down',
            iconSrc: '/Roof_Icon/roofDirectionUp.avif',
        },
        {
            id: 'up',
            label: 'Up',
            iconSrc: '/Roof_Icon/roofDirectionDown.avif',
        },
        {
            id: 'right',
            label: 'Right',
            iconSrc: '/Roof_Icon/roofDirectionRight.avif',
        },
        {
            id: 'left',
            label: 'Left',
            iconSrc: '/Roof_Icon/roofDirectionLeft.avif',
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
                                <div className="w-full h-32 mb-2 transition-transform group-hover:scale-105 border-4 border-blue-800 rounded-md overflow-hidden bg-white flex items-center justify-center relative">
                                    <Image
                                        src={direction.iconSrc}
                                        alt={direction.label}
                                        fill
                                        className="object-cover"
                                    />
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
