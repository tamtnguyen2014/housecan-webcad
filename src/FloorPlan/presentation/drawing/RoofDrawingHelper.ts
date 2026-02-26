/**
 * RoofDrawingHelper.ts
 * Derived from PointDrawingHelper, tailored specifically for drawing Roof polygons.
 */

import { BaseDrawingHelper } from './BaseDrawingHelper';
import { Point } from '../../types';
import Konva from 'konva';

const SNAP_THRESHOLD = 20;

export interface RoofDrawingConfig {
    minPoints?: number;
    eventName: string;
    createDataCallback: (points: Point[]) => any;
    getSnapPoints?: () => Point[];
    snapThreshold?: number;
    autoDisable?: boolean;
}

export class RoofDrawingHelper extends BaseDrawingHelper {
    private points: Point[] = [];
    private previewShape: Konva.Line | null = null;
    private pointShapes: Konva.Circle[] = [];
    private snapShape: Konva.Circle | null = null;
    private config: RoofDrawingConfig | null = null;

    enable(config: RoofDrawingConfig): void {
        this.isEnabled = true;
        this.config = config;
        this.points = [];

        this.setCursor('crosshair');
        this.setupListeners();
    }

    disable(): void {
        this.isEnabled = false;
        this.config = null;
        this.points = [];

        this.clearPreview();
        this.restoreCursor();
        this.removeListeners();
    }

    private setupListeners(): void {
        this.stage.on('mousedown', this.handleMouseDown);
        this.stage.on('mousemove', this.handleMouseMove);
        this.stage.on('contextmenu', this.handleContextMenu);
    }

    private removeListeners(): void {
        this.stage.off('mousedown', this.handleMouseDown);
        this.stage.off('mousemove', this.handleMouseMove);
        this.stage.off('contextmenu', this.handleContextMenu);
    }

    handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
        if (!this.isEnabled) return;
        if (e.evt.button !== 0) return; // Only left click

        this.stopEvent(e);
        let pos = this.getCanvasPosition(e.evt);
        let isSnappedToPoint = false;

        if (this.config?.getSnapPoints) {
            const snapPoints = this.config.getSnapPoints();
            if (this.points.length > 0) {
                snapPoints.push(this.points[0]);
            }

            const threshold = (this.config.snapThreshold || SNAP_THRESHOLD) / this.scale;
            const snapped = this.findNearestPoint(pos, snapPoints, threshold);
            if (snapped) {
                pos = snapped;
                isSnappedToPoint = true;
            }

            if (!isSnappedToPoint) {
                if (this.snapHandler && this.snapHandler.canSnap()) {
                    pos = this.snapHandler.applySnapWithConversion(pos);
                } else {
                    return;
                }
            }
        } else {
            if (this.snapHandler && this.snapHandler.canSnap()) {
                pos = this.snapHandler.applySnapWithConversion(pos);
            }
        }

        this.addPoint(pos);
    };

    handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
        if (!this.isEnabled) return;
        let pos = this.getCanvasPosition(e.evt);
        let isSnappedToPoint = false;

        if (this.config?.getSnapPoints) {
            const snapPoints = this.config.getSnapPoints();
            if (this.points.length > 0) {
                snapPoints.push(this.points[0]);
            }

            const threshold = (this.config.snapThreshold || SNAP_THRESHOLD) / this.scale;
            const snapped = this.findNearestPoint(pos, snapPoints, threshold);

            if (snapped) {
                pos = snapped;
                isSnappedToPoint = true;
                this.showSnapIndicator(pos);
            }
        }

        if (!isSnappedToPoint && this.snapHandler && this.snapHandler.canSnap()) {
            pos = this.snapHandler.applySnapWithConversion(pos);
            this.showSnapIndicator(pos);
        } else if (!isSnappedToPoint) {
            this.hideSnapIndicator();
        }

        if (this.points.length === 0) return;
        this.updatePreviewLine(pos);
    };

    handleMouseUp? = (e: Konva.KonvaEventObject<MouseEvent>): void => { };
    handleDblClick? = (e: Konva.KonvaEventObject<MouseEvent>): void => { };

    handleContextMenu = (e: Konva.KonvaEventObject<MouseEvent>): void => {
        if (!this.isEnabled || !this.config) return;
        e.evt.preventDefault();

        const minPoints = this.config.minPoints || 3;
        if (this.points.length >= minPoints) {
            this.completePolygon();
        }
    };

    private addPoint(pos: Point): void {
        const minPoints = this.config?.minPoints || 3;

        if (this.points.length > 0) {
            const first = this.points[0];
            const dist = Math.sqrt(Math.pow(pos.x - first.x, 2) + Math.pow(pos.y - first.y, 2));

            if (dist < 0.001) {
                if (this.points.length >= minPoints) {
                    this.completePolygon();
                }
                return;
            }
        }

        this.points.push(pos);

        // Add point marker (visible dot for corners)
        const pointCircle = new Konva.Circle({
            x: pos.x,
            y: pos.y,
            radius: 6 / this.scale,
            fill: '#ef4444',
            stroke: '#fff',
            strokeWidth: 1 / this.scale,
            listening: false,
        });

        this.drawGroup.add(pointCircle);
        this.pointShapes.push(pointCircle);

        this.layer.batchDraw();
    }

    private updatePreviewLine(currentPos: Point): void {
        if (this.points.length === 0) return;

        const previewPoints = [...this.points, currentPos];

        if (this.previewShape) {
            this.previewShape.destroy();
        }

        // Roof style: dashed red line with light red fill
        this.previewShape = new Konva.Line({
            points: previewPoints.flatMap((p) => [p.x, p.y]),
            stroke: '#ef4444',
            strokeWidth: 0.1,
            dash: [0.1, 0.05],
            fill: 'rgba(239, 68, 68, 0.25)',
            listening: false,
            closed: true,
        });

        this.drawGroup.add(this.previewShape);
        this.layer.batchDraw();
    }

    private completePolygon(): void {
        if (!this.config || this.points.length < (this.config.minPoints || 3)) return;

        const elementData = this.config.createDataCallback(this.points);

        this.eventBus.emit(this.config.eventName, {
            element: elementData,
            elementType: this.config,
        });

        if (this.config?.autoDisable) {
            this.disable();
        }

        this.points = [];
        this.clearPreview();
    }

    private clearPreview(): void {
        this.pointShapes.forEach((circle) => circle.destroy());
        this.pointShapes = [];

        if (this.previewShape) {
            this.previewShape.destroy();
            this.previewShape = null;
        }

        if (this.snapShape) {
            this.snapShape.destroy();
            this.snapShape = null;
        }
    }

    private findNearestPoint(target: Point, points: Point[], threshold: number): Point | null {
        let nearest: Point | null = null;
        let minDist = Infinity;

        for (const p of points) {
            const dist = Math.sqrt(Math.pow(target.x - p.x, 2) + Math.pow(target.y - p.y, 2));
            if (dist < minDist) {
                minDist = dist;
                nearest = p;
            }
        }

        if (minDist <= threshold) {
            return nearest;
        }
        return null;
    }

    private showSnapIndicator(pos: Point): void {
        if (!this.snapShape) {
            this.snapShape = new Konva.Circle({
                radius: 5 / this.scale,
                stroke: '#E0115F',
                strokeWidth: 2 / this.scale,
                fill: 'transparent',
                listening: false,
            });
            this.drawGroup.add(this.snapShape);
        }
        this.snapShape.position({ x: pos.x, y: pos.y });
        this.snapShape.visible(true);
        this.layer.batchDraw();
    }

    private hideSnapIndicator(): void {
        if (this.snapShape) {
            this.snapShape.visible(false);
            this.layer.batchDraw();
        }
    }
}
