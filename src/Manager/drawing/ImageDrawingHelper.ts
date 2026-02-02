/**
 * ImageDrawingHelper.ts
 * Helper for calibration-based draft image insertion.
 */

import Konva from 'konva';
import { Point2D } from '../../Optiframe/Utils/MathUtils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { DraftHandler } from '../../Optiframe/Handler/DraftHandler';
import { v4 as uuidv4 } from 'uuid';

export interface ImageDrawConfig {
    imageUrl: string;
}

export class ImageDrawingHelper {
    private stage: Konva.Stage;
    private layer: Konva.Layer;
    private drawGroup: Konva.Group;
    private eventBus: EventBus;
    private scale: number;

    // State
    private imageObj: HTMLImageElement | null = null;
    private calibrationImage: Konva.Image | null = null; // The visual image during calibration
    private points: Point2D[] = [];
    private markers: Konva.Circle[] = [];
    private connectionLine: Konva.Line | null = null;
    private isActive: boolean = false;
    private originalImageUrl: string = '';

    constructor(
        stage: Konva.Stage,
        layer: Konva.Layer,
        drawGroup: Konva.Group,
        eventBus: EventBus,
        scale: number
    ) {
        this.stage = stage;
        this.layer = layer;
        this.drawGroup = drawGroup;
        this.eventBus = eventBus;
        this.scale = scale;

        this.handleMouseDown = this.handleMouseDown.bind(this);
        this.handleMouseMove = this.handleMouseMove.bind(this);
    }

    public _unused_enable(config: ImageDrawConfig): void {
        this.isActive = true;
        this.originalImageUrl = config.imageUrl;
        this.points = [];
        this.clearMarkers();

        // Load image
        this.preloadImage(config.imageUrl);

        // Setup Interaction
        this.stage.on('mousedown', this.handleMouseDown);
        this.stage.container().style.cursor = 'crosshair';

        // Notify Viewer to hide other layers if needed
        this.eventBus.emit('draft-calibration-start');
    }



    public enable(config: ImageDrawConfig): void {
        this.isActive = true;
        this.originalImageUrl = config.imageUrl;
        this.points = [];
        this.clearMarkers();

        // Load image
        this.preloadImage(config.imageUrl);

        // Setup Interaction
        this.stage.on('mousedown', this.handleMouseDown);
        this.stage.on('mousemove', this.handleMouseMove);
        this.stage.container().style.cursor = 'crosshair';

        // Notify Viewer to hide other layers if needed
        this.eventBus.emit('draft-calibration-start');
    }

    public disable(): void {
        this.isActive = false;
        this.stage.off('mousedown', this.handleMouseDown);
        this.stage.off('mousemove', this.handleMouseMove);
        this.stage.container().style.cursor = 'default';
        this.clearMarkers();
        if (this.calibrationImage) {
            this.calibrationImage.destroy();
            this.calibrationImage = null;
        }
        this.imageObj = null;
        this.layer.batchDraw();
    }

    private preloadImage(url: string): void {
        console.log('[ImageDrawingHelper] Loading image:', url);
        this.imageObj = new Image();
        this.imageObj.crossOrigin = 'Anonymous';

        this.imageObj.onload = () => {
            console.log('[ImageDrawingHelper] Image loaded successfully');
            if (!this.isActive || !this.imageObj) return;
            this.renderCalibrationImage();
        };

        this.imageObj.onerror = (err) => {
            console.error('[ImageDrawingHelper] Failed to load image:', err);
        };

        this.imageObj.src = url;
    }

    private renderCalibrationImage(): void {
        if (!this.imageObj) return;

        // Calculate position to center image on screen LOCAL TO THE GROUP
        // The drawGroup (draftsGroup) is inside floorPlanGroup (scale 100, Y-up).

        // 1. Get Screen Center
        const stageWidth = this.stage.width();
        const stageHeight = this.stage.height();

        // 2. Convert Screen Center to Local Group Coordinates
        // This handles Pan, Zoom, and the Parent Group's scale/inversion automatically.
        const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
        const localCenter = transform.point({
            x: stageWidth / 2,
            y: stageHeight / 2
        });

        // 3. Calculate Scale to Fit Viewport
        // We want the image to be visible and manageable, say 50% of the screen.

        // Calculate a vector (width, 0) in screen space and map to local space distance
        const p1 = transform.point({ x: 0, y: 0 });
        const p2 = transform.point({ x: stageWidth, y: 0 });
        const visibleWidthLocal = Math.abs(p2.x - p1.x); // Distance in local units

        const p3 = transform.point({ x: 0, y: stageHeight });
        const visibleHeightLocal = Math.abs(p3.y - p1.y);

        // Target size: 50% of visible area
        const targetWidth = visibleWidthLocal * 0.5;
        const targetHeight = visibleHeightLocal * 0.5;

        // Current Image Aspect Ratio
        const imgRatio = this.imageObj.naturalWidth / this.imageObj.naturalHeight;

        // Determine constrained dimensions
        let finalW = targetWidth;
        let finalH = finalW / imgRatio;

        if (finalH > targetHeight) {
            finalH = targetHeight;
            finalW = finalH * imgRatio;
        }

        // 4. Center the image
        this.calibrationImage = new Konva.Image({
            image: this.imageObj,
            x: localCenter.x - finalW / 2,
            y: localCenter.y + finalH / 2,
            width: finalW,
            height: finalH,
            scaleY: -1, // Flip to appear upright in Y-up world
            opacity: 0.8,
            listening: true // Enable listening so we can click on it specifically
        });

        this.drawGroup.add(this.calibrationImage);
        this.drawGroup.moveToBottom();
        this.layer.batchDraw();

        console.log('[ImageDrawingHelper] Calibration Image Rendered:', {
            x: this.calibrationImage.x(),
            y: this.calibrationImage.y(),
            w: finalW,
            h: finalH
        });
    }

    private handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void {
        console.log('[ImageDrawingHelper] MouseDown detected', {
            isActive: this.isActive,
            button: e.evt.button,
            target: e.target ? e.target.name() : 'unknown'
        });

        if (!this.isActive || e.evt.button !== 0) return;

        // Get relative pointer position LOCAL TO THE GROUP
        const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
        const pos = transform.point(this.stage.getPointerPosition()!);

        console.log('[ImageDrawingHelper] Processing point (Local):', pos);

        this.addPoint(pos);
    }

    private handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void {
        if (!this.isActive || this.points.length !== 1) return;

        const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
        const pos = transform.point(this.stage.getPointerPosition()!);

        this.updatePreviewLine(this.points[0], pos);
    }

    private updatePreviewLine(p1: Point2D, p2: Point2D): void {
        if (!this.connectionLine) {
            const scaleFactor = 1 / 100;
            const zoomFactor = 1 / this.stage.scaleX();
            const visualStroke = 2 * scaleFactor * zoomFactor;

            this.connectionLine = new Konva.Line({
                points: [p1.x, p1.y, p2.x, p2.y],
                stroke: 'blue',
                strokeWidth: visualStroke,
                dash: [0.05, 0.05],
                listening: false
            });
            this.drawGroup.add(this.connectionLine);
        } else {
            this.connectionLine.points([p1.x, p1.y, p2.x, p2.y]);
        }
        this.layer.batchDraw();
    }

    private addPoint(pos: Point2D): void {
        if (this.points.length >= 2) return; // limit to 2

        this.points.push(pos);

        // Visual Marker
        // Note: drawGroup (draftsGroup) is scaled by 100 (1 Unit = 1 Meter).
        // To get a visual "5px" dot, we need radius in local units.
        // 5px / 100 = 0.05 units.
        const scaleFactor = 1 / 100;
        const zoomFactor = 1 / this.stage.scaleX();

        const visualRadius = 5 * scaleFactor * zoomFactor;
        const visualStroke = 2 * scaleFactor * zoomFactor;

        const circle = new Konva.Circle({
            x: pos.x,
            y: pos.y, // pos is already in Local Coordinates thanks to drawGroup transform
            radius: visualRadius < 0.02 ? 0.02 : visualRadius, // Min size constraint
            fill: '#ff0000',
            stroke: 'white',
            strokeWidth: visualStroke,
            listening: false,
            scaleY: -1 // Symmetric circle
        });
        this.drawGroup.add(circle);
        this.markers.push(circle);

        // If defined 2 points, draw line and finish
        if (this.points.length === 2) {
            // Finalize connection line (it might already exist from preview)
            this.updatePreviewLine(this.points[0], this.points[1]);

            // Calculate pixel distance
            const p1 = this.points[0];
            const p2 = this.points[1];
            const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);

            // Normalized distance (e.g. Meters)
            // If scale=100. 1 unit in local coordinate = 100 pixels on screen (if zoom=1).
            // FloorPlanViewer implies 1 unit of coord = 1 Meter?
            // "scale: METERS_TO_PIXELS = 100".
            // So if x=1, it is 100px.
            // Meaning Local Coords are Meters.
            // So `dist` is already METERS.
            const currentDistance = dist;

            this.eventBus.emit('draft-calibration-picked', {
                pixelDistance: dist * 100, // Pixels based on scale=100
                currentDistance, // Meters
                p1,
                p2
            });
        }

        this.layer.batchDraw();
    }



    private clearMarkers(): void {
        this.markers.forEach(m => m.destroy());
        this.markers = [];
        if (this.connectionLine) {
            this.connectionLine.destroy();
            this.connectionLine = null;
        }
    }

    /**
     * Finalize the draft creation based on User Input Real Length
     * @param realLengthInMM Real world length in Millimeters (mm)
     */
    public finalize(realLengthInMM: number): void {
        console.log('[ImageDrawingHelper] Finalize called with:', realLengthInMM);
        if (!this.calibrationImage) {
            console.error('[ImageDrawingHelper] No Calibration Image found!');
            return;
        }
        if (this.points.length < 2) {
            console.error('[ImageDrawingHelper] Not enough points:', this.points.length);
            return;
        }

        // Convert MM to Meters (assuming Grid Unit is Meter)
        const realLengthInMeters = realLengthInMM / 1000;

        const p1 = this.points[0];
        const p2 = this.points[1];
        const pixelDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);

        // Target Length in Local Units (Meters)
        const targetLength = realLengthInMeters;

        // Scale Factor
        const scaleFactor = targetLength / pixelDist;

        // Final Dimensions
        const originalW = this.calibrationImage.width();
        const originalH = this.calibrationImage.height();

        const finalW = originalW * scaleFactor;
        const finalH = originalH * scaleFactor;

        console.log('[ImageDrawingHelper] Calculation Results:', {
            pixelDist,
            targetLength,
            scaleFactor,
            originalSize: { w: originalW, h: originalH },
            finalSize: { w: finalW, h: finalH }
        });

        // Position: Place centered at (0,0) or at Calibration Image's position?
        // User asked: "dựa vào khoảng cách đó để vẽ lên...".
        // Let's place it where the calibration image IS, but scaled.
        // Center of Calib Image:
        const cx = this.calibrationImage.x() + originalW / 2;
        const cy = this.calibrationImage.y() + originalH / 2;

        const finalX = cx - finalW / 2;
        const finalY = cy - finalH / 2;

        console.log('[ImageDrawingHelper] Creating Draft Entity at:', { x: finalX, y: finalY });

        // Create Entity Draft Data
        const draftData = {
            id: Date.now(), // Numeric ID
            identifier: uuidv4(),
            x: finalX,
            y: finalY,
            width: finalW,
            height: finalH,
            imageUrl: this.originalImageUrl,
            rotation: 0,
            opacity: 0.5, // Default opacity
            scaleX: 1,
            scaleY: 1, // DraftEntity logic will handle -1 if needed, or we pass 1.
            meta: {
                realLengthInMM,
                pixelDist
            }
        };

        console.log('[ImageDrawingHelper] Calculation done. Emitting draft-drawn event.');

        // Emit event for Viewer to handle creation (via Command)
        this.eventBus.emit('draft-drawn', { draftData });

        // Cleanup
        this.disable();
        // Restore layers view
        this.eventBus.emit('draft-calibration-end');

        // Cleanup
        this.disable();
        // Restore layers view
        this.eventBus.emit('draft-calibration-end');
    }
}
