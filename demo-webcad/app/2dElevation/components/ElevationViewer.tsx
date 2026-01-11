'use client';
import { useEffect, useRef, useState } from 'react';
import { ElevationGenerator, ElevationData } from '../utils/elevationGenerator';

interface Props {
    data: ElevationData;
}

const ElevationCanvas = ({ data, view, title }: { data: ElevationData, view: 'front' | 'back' | 'left' | 'right' | 'top', title: string }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const container = containerRef.current;
        if (!canvas || !container) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Generate lines, dimensions, and labels
        const result = ElevationGenerator.generateElevationPaths(data, view);
        const { lines, dimensions = [], labels = [], width: modelWidth, height: modelHeight } = result;

        // Auto-fit Logic
        const padding = view === 'top' ? 50 : 80;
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
            /**
             * ╔═══════════════════════════════════════════════════════════════╗
             * ║          2D ELEVATION VIEW - DIMENSION LAYOUT                 ║
             * ╠═══════════════════════════════════════════════════════════════╣
             * ║                                                               ║
             * ║                        │◄─── RUN ───►│                        ║
             * ║                        │             │                        ║
             * ║                     ┌──┴─────────────┴──┐                     ║
             * ║          ▲          │     ROOF TOP      │                     ║
             * ║          │          │                   │                     ║
             * ║          │          ├───────────────────┤                     ║
             * ║         RUN         │                   │                     ║
             * ║          │          │                   │                     ║
             * ║          ▼          │                   │                     ║
             * ║         ─┼──────────┼───────────────────┼─────── Eave Line   ║
             * ║          ▲          │                   │                     ║
             * ║          │          │                   │                     ║
             * ║         RISE        │      WALLS        │                     ║
             * ║          │          │                   │                     ║
             * ║          ▼          │                   │                     ║
             * ║         ─┴──────────┴───────────────────┴─────── Ground      ║
             * ║                     │                   │                     ║
             * ║          ◄─OVERHANG─┤                   ├─OVERHANG─►         ║
             * ║                                                               ║
             * ║  Measurements:                                                ║
             * ║  • OVERHANG: Horizontal distance roof extends beyond walls   ║
             * ║  • RISE: Vertical wall height (ground to eave)               ║
             * ║  • RUN: Vertical roof slope height (eave to peak)            ║
             * ║                                                               ║
             * ╚═══════════════════════════════════════════════════════════════╝
             */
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
            const transformY = (y: number) => {
                if (view === 'top') {
                    // For top view, preserve Y direction (0 at top) to match floorplan
                    return offsetY + y * scale;
                }
                return availH - (offsetY + y * scale); // Anchor to bottom area
            };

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

            // ═══════════════════════════════════════════════════════════════
            // OVERHANG DIMENSIONS (Horizontal - Below Ground Line)
            // Shows the roof overhang distance on left and right sides
            // ═══════════════════════════════════════════════════════════════
            if (dimensions && dimensions.length > 0) {
                ctx.setLineDash([3, 3]);
                ctx.strokeStyle = '#333';
                ctx.lineWidth = 1;
                ctx.fillStyle = '#333';

                dimensions.forEach(dim => {
                    // Detect if vertical dimension (x coordinates are equal or very close)
                    const isVertical = Math.abs(dim.x1 - dim.x2) < 0.1;

                    if (isVertical) {
                        // Vertical Dimension Logic
                        const x = transformX(dim.x1 + dim.offset); // Offset applied to X
                        const y1 = transformY(dim.y1);
                        const y2 = transformY(dim.y2);

                        // Draw dimension line
                        ctx.beginPath();
                        ctx.moveTo(x, y1);
                        ctx.lineTo(x, y2);
                        ctx.stroke();

                        // Draw horizontal ticks at endpoints
                        ctx.setLineDash([]);
                        ctx.beginPath();
                        ctx.moveTo(transformX(dim.x1), y1);
                        ctx.lineTo(x + 5, y1);
                        ctx.moveTo(transformX(dim.x2), y2);
                        ctx.lineTo(x + 5, y2);
                        ctx.stroke();

                        // Draw arrows
                        const arrowSize = 5;
                        // Top arrow
                        ctx.beginPath();
                        ctx.moveTo(x - arrowSize, y1 + arrowSize);
                        ctx.lineTo(x, y1);
                        ctx.lineTo(x + arrowSize, y1 + arrowSize);
                        ctx.fill();

                        // Bottom arrow
                        ctx.beginPath();
                        ctx.moveTo(x - arrowSize, y2 - arrowSize);
                        ctx.lineTo(x, y2);
                        ctx.lineTo(x + arrowSize, y2 - arrowSize);
                        ctx.fill();

                        ctx.setLineDash([3, 3]);

                    } else {
                        // Horizontal Dimension Logic
                        const y = transformY(dim.y1 + dim.offset);
                        const x1 = transformX(dim.x1);
                        const x2 = transformX(dim.x2);

                        // Draw dimension line
                        ctx.beginPath();
                        ctx.moveTo(x1, y);
                        ctx.lineTo(x2, y);
                        ctx.stroke();

                        // Draw vertical ticks at endpoints
                        ctx.setLineDash([]);
                        ctx.beginPath();
                        ctx.moveTo(x1, transformY(dim.y1));
                        ctx.lineTo(x1, y - 5);
                        ctx.moveTo(x2, transformY(dim.y2));
                        ctx.lineTo(x2, y - 5);
                        ctx.stroke();

                        // Draw arrow endpoints
                        const arrowSize = 5;
                        // Left arrow
                        ctx.beginPath();
                        ctx.moveTo(x1 + arrowSize, y - arrowSize);
                        ctx.lineTo(x1, y);
                        ctx.lineTo(x1 + arrowSize, y + arrowSize);
                        ctx.fill();

                        // Right arrow
                        ctx.beginPath();
                        ctx.moveTo(x2 - arrowSize, y - arrowSize);
                        ctx.lineTo(x2, y);
                        ctx.lineTo(x2 - arrowSize, y + arrowSize);
                        ctx.fill();

                        ctx.setLineDash([3, 3]);
                    }
                });
            }

            // ═══════════════════════════════════════════════════════════════
            // OVERHANG LABELS
            // Text labels showing overhang measurements
            // ═══════════════════════════════════════════════════════════════
            if (labels && labels.length > 0) {
                ctx.setLineDash([]);
                ctx.fillStyle = '#666';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.font = '10px monospace'; // Match rise/run label font

                labels.forEach(label => {
                    const x = transformX(label.x);
                    const y = transformY(label.y);
                    ctx.fillText(label.text, x, y);
                });
            }

            // Reset line dash
            ctx.setLineDash([]);

            // Add Dimensions
            ctx.fillStyle = '#666';
            ctx.font = '12px monospace';
            ctx.textAlign = 'center';

            // Width Label
            if (view !== 'top') {
                const midX = transformX(modelWidth / 2);
                const botY = transformY(0) + 20;
                ctx.fillText(`${Math.round(modelWidth)}mm`, midX, botY);
            }

            // ═══════════════════════════════════════════════════════════════
            // RISE & RUN DIMENSIONS (Vertical - Left Side)
            // Rise: Wall height (base wall height)
            // Run: Roof slope height (additional height from eave to peak)
            // ═══════════════════════════════════════════════════════════════
            if (view !== 'top') {
                const rise = data.settings.rise;
                const run = data.settings.run;

                const xDim = transformX(0) - 30; // 30px to left of model
                const y0 = transformY(0);
                const yRise = transformY(rise);
                const yTop = transformY(rise + run);

                // Ticks (Horizontal lines)
                ctx.beginPath();
                ctx.moveTo(xDim - 5, y0); ctx.lineTo(xDim + 5, y0);
                ctx.moveTo(xDim - 5, yRise); ctx.lineTo(xDim + 5, yRise);
                ctx.moveTo(xDim - 5, yTop); ctx.lineTo(xDim + 5, yTop);
                ctx.stroke();

                // Vertical Dimension Lines
                ctx.beginPath();
                ctx.moveTo(xDim, y0); ctx.lineTo(xDim, yTop);
                ctx.stroke();

                // Arrow endpoints for dimension lines
                ctx.fillStyle = '#333';
                const arrowSize = 5;

                // Bottom arrow (at ground level - y0)
                ctx.beginPath();
                ctx.moveTo(xDim - arrowSize, y0 - arrowSize);
                ctx.lineTo(xDim, y0);
                ctx.lineTo(xDim + arrowSize, y0 - arrowSize);
                ctx.fill();

                // Middle arrow (at eave/rise level - yRise) - pointing up for RISE
                ctx.beginPath();
                ctx.moveTo(xDim - arrowSize, yRise - arrowSize);
                ctx.lineTo(xDim, yRise);
                ctx.lineTo(xDim + arrowSize, yRise - arrowSize);
                ctx.fill();

                // Middle arrow (at eave/rise level - yRise) - pointing down for RUN
                ctx.beginPath();
                ctx.moveTo(xDim - arrowSize, yRise + arrowSize);
                ctx.lineTo(xDim, yRise);
                ctx.lineTo(xDim + arrowSize, yRise + arrowSize);
                ctx.fill();

                // Top arrow (at peak level - yTop)
                ctx.beginPath();
                ctx.moveTo(xDim - arrowSize, yTop + arrowSize);
                ctx.lineTo(xDim, yTop);
                ctx.lineTo(xDim + arrowSize, yTop + arrowSize);
                ctx.fill();

                // Labels
                ctx.save();
                ctx.fillStyle = '#666';
                ctx.font = '10px monospace';

                // ─── RISE LABEL ───
                // Wall height dimension label
                const midYRise = transformY(rise / 2);
                ctx.translate(xDim - 20, midYRise);
                ctx.rotate(-Math.PI / 2);
                ctx.fillText(`${Math.round(rise)}mm`, 0, 0);
                ctx.restore();

                // ─── RUN LABEL ───
                // Roof slope height dimension label
                ctx.save();
                const midYRun = transformY(rise + run / 2);
                ctx.translate(xDim - 20, midYRun);
                ctx.rotate(-Math.PI / 2);
                ctx.fillText(`${Math.round(run)}mm`, 0, 0);
                ctx.restore();

                // Thickness Label (Right Side)
                const thickness = ElevationGenerator.ROOF_THICKNESS;
                const xDimRight = transformX(modelWidth) + 30;
                const yRiseThick = transformY(rise);
                const yTopThick = transformY(rise + thickness);

                // Ticks
                ctx.beginPath();
                ctx.moveTo(xDimRight - 5, yRiseThick); ctx.lineTo(xDimRight + 5, yRiseThick);
                ctx.moveTo(xDimRight - 5, yTopThick); ctx.lineTo(xDimRight + 5, yTopThick);
                ctx.stroke();

                // Line
                ctx.beginPath();
                ctx.moveTo(xDimRight, yRiseThick); ctx.lineTo(xDimRight, yTopThick);
                ctx.stroke();

                // Arrow endpoints for thickness dimension
                ctx.fillStyle = '#333';
                // Bottom arrow (at eave level)
                ctx.beginPath();
                ctx.moveTo(xDimRight - arrowSize, yRiseThick - arrowSize);
                ctx.lineTo(xDimRight, yRiseThick);
                ctx.lineTo(xDimRight + arrowSize, yRiseThick - arrowSize);
                ctx.fill();

                // Top arrow (at roof top)
                ctx.beginPath();
                ctx.moveTo(xDimRight - arrowSize, yTopThick + arrowSize);
                ctx.lineTo(xDimRight, yTopThick);
                ctx.lineTo(xDimRight + arrowSize, yTopThick + arrowSize);
                ctx.fill();

                // Label
                ctx.save();
                const midYThick = transformY(rise + thickness / 2);
                ctx.translate(xDimRight + 20, midYThick);
                ctx.rotate(-Math.PI / 2);
                ctx.fillText(`${thickness}mm`, 0, 0); // Just value, or "Thick: 150mm"
                ctx.restore();
            }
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
            <ElevationCanvas data={data} view="top" title="Top View" />
        </div>
    );
}
