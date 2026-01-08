'use client';
import { useEffect, useRef, useState } from 'react';
import { ElevationGenerator, ElevationData } from '../utils/elevationGenerator';

interface Props {
    data: ElevationData;
}

const ElevationCanvas = ({ data, view, title }: { data: ElevationData, view: 'front' | 'back' | 'left' | 'right', title: string }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Generate lines
        const result = ElevationGenerator.generateElevationPaths(data, view);
        const { lines, width: modelWidth, height: modelHeight } = result;

        // Auto-fit Logic
        const padding = 40;
        const availW = container.clientWidth;
        const availH = 300; // Fixed height per view

        // Ensure canvas size matches container
        canvas.width = availW;
        canvas.height = availH;

        // Calculate Scale
        // Model coords are in mm (e.g. 5000mm width).
        // Fit (modelWidth, modelHeight) into (availW, availH) with padding
        const scaleX = (availW - padding * 2) / modelWidth;
        const scaleY = (availH - padding * 2) / modelHeight;
        const scale = Math.min(scaleX, scaleY);

        // Center it
        const drawW = modelWidth * scale;
        const drawH = modelHeight * scale;
        const offsetX = (availW - drawW) / 2;
        const offsetY = (availH - drawH) / 2;

        // Draw Function
        const draw = () => {
            // Clear
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Set styles
            ctx.strokeStyle = '#333';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            // Coordinate System:
            // Canvas Y is top-down. Model Y is height (up).
            // Need to flip Y for drawing: y_canvas = height - y_model
            // And apply offset/scale

            const transformX = (x: number) => offsetX + x * scale;
            const transformY = (y: number) => availH - (offsetY + y * scale); // Anchor to bottom area

            lines.forEach(line => {
                ctx.beginPath();
                ctx.moveTo(transformX(line.x1), transformY(line.y1));
                ctx.lineTo(transformX(line.x2), transformY(line.y2));

                if (line.type === 'hidden') {
                    ctx.setLineDash([5, 5]);
                    ctx.strokeStyle = '#999';
                } else if (line.type === 'detail') {
                    ctx.setLineDash([]); // solid
                    ctx.lineWidth = 1;
                    ctx.strokeStyle = '#555';
                } else {
                    ctx.setLineDash([]);
                    ctx.lineWidth = 2;
                    ctx.strokeStyle = '#000';
                }

                ctx.stroke();
            });

            // Add Dimensions
            ctx.fillStyle = '#666';
            ctx.font = '12px monospace';
            ctx.textAlign = 'center';

            // Width Label
            const midX = transformX(modelWidth / 2);
            const botY = transformY(0) + 20;
            ctx.fillText(`${Math.round(modelWidth)}mm`, midX, botY);

            // Height Label
            const midY = transformY(modelHeight / 2);
            const leftX = transformX(0) - 10;
            ctx.save();
            ctx.translate(leftX, midY);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(`${Math.round(modelHeight)}mm`, 0, 0);
            ctx.restore();
        };

        draw();

    }, [data, view]);

    return (
        <div ref={containerRef} className="w-full bg-white rounded shadow-sm border p-2 flex flex-col">
            <h3 className="text-sm font-bold text-gray-500 mb-2 uppercase tracking-wide border-b pb-1">{title}</h3>
            <canvas ref={canvasRef} className="w-full h-[300px] mb-2" />
            <button
                onClick={() => {
                    const canvas = canvasRef.current;
                    if (canvas) {
                        const link = document.createElement('a');
                        link.download = `${title.replace(/\s+/g, '_')}.png`;
                        link.href = canvas.toDataURL();
                        link.click();
                    }
                }}
                className="self-end px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 font-medium"
            >
                Download PNG
            </button>
        </div>
    );
};

export default function ElevationViewer({ data }: Props) {
    if (!data || !data.polygon || data.polygon.length === 0) {
        return <div className="text-red-500">No roof polygon data found.</div>;
    }

    return (
        <div className="grid grid-cols-2 gap-8 max-w-6xl mx-auto">
            <ElevationCanvas data={data} view="front" title="South Elevation (Front)" />
            <ElevationCanvas data={data} view="back" title="North Elevation (Back)" />
            <ElevationCanvas data={data} view="left" title="West Elevation (Left)" />
            <ElevationCanvas data={data} view="right" title="East Elevation (Right)" />
        </div>
    );
}
