/**
 * PointDrawingRoofHelper.ts
 * Dedicated helper for Roof drawing (point mode)
 * Handles Point-to-Point drawing on mainRoofLayer
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';
import { EventBus } from '../../core/EventBus';

// Type definitions - reusing PointConfig or defining specific roof config if needed
// For now we reuse the structure for compatibility but can extend it
export interface PointRoofConfig {
    minPoints?: number;
    eventName: string;
    createDataCallback: (points: Point[]) => any;
    isOrtho?: boolean;
}

export class PointDrawingRoofHelper {
    private stage: Konva.Stage;
    private layer: Konva.Layer; // Specific layer for roof drawing (mainRoofLayer)
    private eventBus: EventBus;
    private scale: number = 100; // Default scale

    private isEnabled: boolean = false;
    private points: Point[] = [];
    private previewShape: Konva.Line | null = null;
    private pointShapes: Konva.Circle[] = [];
    private config: PointRoofConfig | null = null;
    private cursorShapes: Konva.Shape[] = []; // Custom cursor shapes (crosshair)

    private floorPlanGroup: Konva.Group | null = null; // Reference for coordinate conversion

    constructor(
        stage: Konva.Stage,
        layer: Konva.Layer,
        eventBus: EventBus,
        scale: number,
        floorPlanGroup?: Konva.Group
    ) {
        this.stage = stage;
        this.layer = layer; // This should be the mainRoofLayer passed from Viewer
        this.eventBus = eventBus;
        this.scale = scale;
        if (floorPlanGroup) this.floorPlanGroup = floorPlanGroup;
    }

    // --- Public API ---

    enable(config: PointRoofConfig): void {
        this.isEnabled = true;
        this.config = config;
        this.points = [];

        // Hide system cursor, use custom cursor
        this.setCursor('none');
        this.setupListeners();
        console.log('[PointDrawingRoofHelper] Enabled on layer:', this.layer.name());
    }

    disable(): void {
        this.isEnabled = false;
        this.config = null;
        this.points = [];

        this.clearPreview();
        this.clearCustomCursor();
        this.restoreCursor();
        this.removeListeners();
        this.layer.batchDraw();
        console.log('[PointDrawingRoofHelper] Disabled');
    }

    updateScale(newScale: number): void {
        this.scale = newScale;
        // Redraw artifacts if needed (cursor size, point size etc)
    }

    // --- Internal Logic ---

    private getCanvasPosition(evt: MouseEvent): Point {
        const transform = this.stage.getAbsoluteTransform().copy();
        transform.invert();
        const pos = this.stage.getPointerPosition();
        if (!pos) return { x: 0, y: 0 };
        return transform.point(pos);
    }

    private setCursor(cursor: string): void {
        if (this.stage.container()) {
            this.stage.container().style.cursor = cursor;
        }
    }

    private restoreCursor(): void {
        this.setCursor('default');
    }

    private stopEvent(e: Konva.KonvaEventObject<Event>): void {
        e.evt.preventDefault();
        e.evt.stopPropagation();
    }

    private setupListeners(): void {
        this.stage.on('mousedown', this.handleMouseDown);
        this.stage.on('mousemove', this.handleMouseMove);
        this.stage.on('contextmenu', this.handleContextMenu);
        this.stage.content.addEventListener('contextmenu', this.preventDefaultMenu);
    }

    private removeListeners(): void {
        this.stage.off('mousedown', this.handleMouseDown);
        this.stage.off('mousemove', this.handleMouseMove);
        this.stage.off('contextmenu', this.handleContextMenu);
        this.stage.content.removeEventListener('contextmenu', this.preventDefaultMenu);
    }

    private preventDefaultMenu = (e: Event) => {
        e.preventDefault();
    };

    // --- Geometry Logic (Copied/Adapted from PointDrawingHelper) ---

    // Strict Ortho (Original behavior)
    private getSmartOrthoPosition(currentPos: Point, lastPoint: Point): Point {
        const dx = Math.abs(currentPos.x - lastPoint.x);
        const dy = Math.abs(currentPos.y - lastPoint.y);

        // Snap to the axis with the larger delta
        if (dx > dy) {
            return { x: currentPos.x, y: lastPoint.y };
        } else {
            return { x: lastPoint.x, y: currentPos.y };
        }
    }

    private getClosingGuideSnap(currentPos: Point, p0: Point, p1: Point): Point | null {
        const dx = currentPos.x - p0.x;
        const dy = currentPos.y - p0.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < 1e-6) return null;

        const v1 = { x: p1.x - p0.x, y: p1.y - p0.y };
        const angle1 = Math.atan2(v1.y, v1.x); // radians
        const angleCurrent = Math.atan2(dy, dx); // radians

        let angleDiff = (angleCurrent - angle1) * 180 / Math.PI;
        while (angleDiff > 180) angleDiff -= 360;
        while (angleDiff < -180) angleDiff += 360;

        const TOLERANCE = 5;
        const isCollinear =
            (Math.abs(angleDiff) <= TOLERANCE) ||
            (Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE);
        const isPerpendicular = Math.abs(Math.abs(angleDiff) - 90) <= TOLERANCE;

        if (isCollinear || isPerpendicular) {
            let targetAngle = angle1;
            if (Math.abs(Math.abs(angleDiff) - 180) <= TOLERANCE) targetAngle = angle1 + Math.PI;
            else if (Math.abs(angleDiff - 90) <= TOLERANCE) targetAngle = angle1 + Math.PI / 2;
            else if (Math.abs(angleDiff + 90) <= TOLERANCE) targetAngle = angle1 - Math.PI / 2;

            const vx = Math.cos(targetAngle);
            const vy = Math.sin(targetAngle);
            const t = dx * vx + dy * vy;

            return {
                x: p0.x + t * vx,
                y: p0.y + t * vy
            };
        }
        return null;
    }

    // --- Handlers ---

    handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
        if (!this.isEnabled) return;
        if (e.evt.button !== 0) return; // Only left click

        this.stopEvent(e);
        let pos = this.getCanvasPosition(e.evt);

        // Apply ortho logic
        if (this.config?.isOrtho && this.points.length > 0) {
            const lastPoint = this.points[this.points.length - 1];
            pos = this.getSmartOrthoPosition(pos, lastPoint);

            if (this.points.length >= 2) {
                const guideSnap = this.getClosingGuideSnap(pos, this.points[0], this.points[1]);
                if (guideSnap) {
                    pos = guideSnap;
                }
            }
        }

        this.addPoint(pos);
    };

    handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
        if (!this.isEnabled) return;
        // Note: Do not stop propagation here to allow other hover effects if needed, 
        // but usually while drawing we want to consume events.
        // this.stopEvent(e);

        let pos = this.getCanvasPosition(e.evt);

        // Ortho Snap Preview
        let smartPos = pos;
        if (this.config?.isOrtho && this.points.length > 0) {
            const lastPoint = this.points[this.points.length - 1];
            smartPos = this.getSmartOrthoPosition(pos, lastPoint);
        }

        // Guide Snap Preview
        if (this.config?.isOrtho && this.points.length >= 2) {
            const guideSnap = this.getClosingGuideSnap(pos, this.points[0], this.points[1]);
            if (guideSnap) {
                smartPos = guideSnap;
            }
        }
        pos = smartPos;

        this.updateCustomCursor(pos);

        if (this.points.length > 0) {
            this.updatePreviewLine(pos);
        }
    };

    handleContextMenu = (e: Konva.KonvaEventObject<PointerEvent>): void => {
        if (!this.isEnabled || !this.config) return;
        e.evt.preventDefault();

        const minPoints = this.config.minPoints || 3;
        if (this.points.length >= minPoints) {
            this.completePolygon();
        }
    };

    // --- Drawing Actions ---

    private addPoint(pos: Point): void {
        this.points.push(pos);

        // Draw point marker on layer
        const pointCircle = new Konva.Circle({
            x: pos.x,
            y: pos.y,
            radius: 5, // Pixels
            fill: '#ef4444',
            stroke: '#fff',
            strokeWidth: 1, // Pixels
            listening: false,
        });

        this.layer.add(pointCircle);
        this.pointShapes.push(pointCircle);
        this.layer.batchDraw();
    }

    private updatePreviewLine(currentPos: Point): void {
        if (this.points.length === 0) return;

        const previewPoints = [...this.points, currentPos];

        if (this.previewShape) {
            this.previewShape.destroy();
        }

        this.previewShape = new Konva.Line({
            points: previewPoints.flatMap((p) => [p.x, p.y]),
            stroke: '#4ade80',
            strokeWidth: 2, // Pixels
            dash: [5, 5],
            fill: 'rgba(74, 222, 128, 0.1)',
            listening: false,
            closed: true, // Always show closed polygon preview for roof
        });

        this.layer.add(this.previewShape);
        this.layer.batchDraw();
    }

    private completePolygon(): void {
        if (!this.config || this.points.length < (this.config.minPoints || 3)) return;

        // VALIDATION (Same as existing helper)
        if (this.config.isOrtho && this.points.length >= 3) {
            // ... Validation logic can be added here if needed to enforce 90 degree corners
            // For now, assume user knows what they are doing or relying on visual snaps
        }

        // Convert points to Model Space
        let modelPoints: Point[] = [];

        if (this.floorPlanGroup) {
            // Use floorPlanGroup relative transform (relative to mainLayer/Stage)
            // We want to transform from Screen/Layer (where 'p' is) -> Model (Local of floorPlanGroup)
            // 'p' is already in Stage/Layer coordinates (getCanvasPosition does stage.getAbsoluteTransform().invert())
            // So we only need to invert the floorPlanGroup's OWN transform, not the absolute one.
            const transform = this.floorPlanGroup.getTransform().copy();
            transform.invert();

            modelPoints = this.points.map(p => transform.point(p));
            console.log('[PointDrawingRoofHelper] Converted points using floorPlanGroup relative transform:', modelPoints);
        } else {
            // Fallback manual conversion (not recommended if group moving)
            // Assuming simple scale down and Y flip
            modelPoints = this.points.map(p => ({
                x: p.x / this.scale,
                y: -p.y / this.scale
            }));
            console.warn('[PointDrawingRoofHelper] Converted points using fallback scale:', modelPoints);
        }

        const elementData = this.config.createDataCallback(modelPoints);

        // Emit event with payload
        this.eventBus.emit(this.config.eventName, {
            element: elementData,
            elementType: this.config,
        });

        // Reset
        this.points = [];
        this.clearPreview();
        // Do NOT disable automatically? The user might want to draw multiple roofs?
        // Original helper does not disable, giving continuous drawing mode.
        // However, usually we might want to clear points.
    }

    private clearPreview(): void {
        this.pointShapes.forEach((circle) => circle.destroy());
        this.pointShapes = [];
        if (this.previewShape) {
            this.previewShape.destroy();
            this.previewShape = null;
        }
        this.layer.batchDraw();
    }

    private updateCustomCursor(pos: Point): void {
        this.clearCustomCursor();

        const size = 15; // Pixels

        // Draw Crosshair
        const hLine = new Konva.Line({
            points: [pos.x - size, pos.y, pos.x + size, pos.y],
            stroke: '#000000',
            strokeWidth: 2,
            listening: false,
        });

        const vLine = new Konva.Line({
            points: [pos.x, pos.y - size, pos.x, pos.y + size],
            stroke: '#000000',
            strokeWidth: 2,
            listening: false,
        });

        // White outline for contrast
        const hLineBg = new Konva.Line({
            points: [pos.x - size, pos.y, pos.x + size, pos.y],
            stroke: '#ffffff',
            strokeWidth: 4,
            listening: false,
        });

        const vLineBg = new Konva.Line({
            points: [pos.x, pos.y - size, pos.x, pos.y + size],
            stroke: '#ffffff',
            strokeWidth: 4,
            listening: false,
        });

        this.layer.add(hLineBg, vLineBg, hLine, vLine);
        this.cursorShapes.push(hLineBg, vLineBg, hLine, vLine);
        this.layer.batchDraw();
    }

    private clearCustomCursor(): void {
        this.cursorShapes.forEach(shape => shape.destroy());
        this.cursorShapes = [];
    }
}
