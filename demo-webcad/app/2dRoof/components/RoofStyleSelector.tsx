import React, { useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type RoofStyle = 'hip' | 'gable' | 'shed' | 'flat' | 'snow-retaining' | 'irimoya';

interface RoofStyleSelectorProps {
    isOpen: boolean;
    onClose: () => void;
    onSelect: (style: RoofStyle) => void;
}

const RoofStyleSelector = ({ isOpen, onClose, onSelect }: RoofStyleSelectorProps) => {
    const [overhang, setOverhang] = useState<number>(400);

    if (!isOpen) return null;

    const styles: { id: RoofStyle; label: string; imageSrc: string }[] = [
        {
            id: 'hip',
            label: 'Hip',
            imageSrc: '/Roof_Icon/HipOrGable.avif',
        },
        {
            id: 'gable',
            label: 'Gable',
            imageSrc: '/Roof_Icon/gable-roof.webp',
        },
        {
            id: 'shed',
            label: 'Shed roof',
            imageSrc: '/Roof_Icon/ShedRoof.avif',
        },
        {
            id: 'flat',
            label: 'Flat roof',
            imageSrc: '/Roof_Icon/FlatRoof.avif',
        },
        {
            id: 'snow-retaining',
            label: 'Snow-retaining roof',
            imageSrc: '/Roof_Icon/SnowRetainingRoof.avif',
        },
        {
            id: 'irimoya',
            label: 'Irimoya',
            imageSrc: '/Roof_Icon/roofIrimoya.png',
        },
    ];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="relative w-[600px] bg-white rounded-lg shadow-xl overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 bg-gray-500 text-white">
                    <h2 className="text-xl font-bold">Select a Roof Style</h2>
                    <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-8">
                    <div className="grid grid-cols-2 gap-8">
                        {styles.map((style) => (
                            <div
                                key={style.id}
                                className="flex flex-col items-center cursor-pointer group"
                                onClick={() => onSelect(style.id)}
                            >
                                <div className="w-48 h-32 mb-4 transition-transform group-hover:scale-105 border border-gray-100 rounded-md overflow-hidden">
                                    <img
                                        src={style.imageSrc}
                                        alt={style.label}
                                        className="w-full h-full object-cover"
                                    />
                                </div>
                                <span className="text-xl font-bold text-gray-900 group-hover:text-blue-600">
                                    {style.label}
                                </span>
                            </div>
                        ))}
                    </div>

                </div>
            </div>
        </div>
    );
};

export default RoofStyleSelector;
