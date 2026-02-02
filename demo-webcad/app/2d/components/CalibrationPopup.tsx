import React, { useState, useEffect } from 'react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';

// Fallback for Label/Input/Button if they don't exist, but they seemed to exist in list_dir?
// Wait, list_dir showed input.tsx and button.tsx exist.
// Label was MISSING in list_dir (only tooltip, select, scroll-area, dropdown, button, accordion, custom-select, input).
// So I should avoid importing Label from ui/label if it doesn't exist.
// I'll use standard <label> tag.

interface CalibrationData {
    pixelDistance: number;
    currentDistance: number;
    p1: any;
    p2: any;
}

interface CalibrationPopupProps {
    data: CalibrationData;
    onConfirm: (realLengthInMM: number) => void;
    onCancel: () => void;
}

export const CalibrationPopup: React.FC<CalibrationPopupProps> = ({ data, onConfirm, onCancel }) => {
    const [realLength, setRealLength] = useState<string>('');

    // Focus input on mount
    useEffect(() => {
        const input = document.getElementById('calibration-real-length');
        if (input) input.focus();
    }, []);

    const handleConfirm = () => {
        const val = parseFloat(realLength);
        if (!isNaN(val) && val > 0) {
            onConfirm(val);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-lg shadow-lg p-6 max-w-sm w-full mx-4">
                <div className="mb-4">
                    <h3 className="text-lg font-semibold leading-none tracking-tight">Calibrate Draft Image</h3>
                    <p className="text-sm text-muted-foreground mt-1">
                        Enter the real-world distance for the selected span.
                    </p>
                </div>

                <div className="grid gap-4 py-4">
                    <div className="grid grid-cols-4 items-center gap-4">
                        <label className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-right">
                            Measured
                        </label>
                        <div className="col-span-3 text-sm">
                            {data.currentDistance.toFixed(3)} Meters
                        </div>
                    </div>
                    <div className="grid grid-cols-4 items-center gap-4">
                        <label htmlFor="calibration-real-length" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 text-right">
                            Real (mm)
                        </label>
                        <Input
                            id="calibration-real-length"
                            value={realLength}
                            onChange={(e) => setRealLength(e.target.value)}
                            placeholder="e.g. 5000"
                            className="col-span-3"
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleConfirm();
                            }}
                        />
                    </div>
                </div>

                <div className="flex justify-end gap-2 mt-4">
                    <Button variant="outline" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button onClick={handleConfirm}>
                        Confirm
                    </Button>
                </div>
            </div>
        </div>
    );
};
