/**
 * ImageDrawHelper.ts
 * Helper for drawing images using point-to-point interaction (inheriting from PointDrawingHelper)
 */

import { PointDrawingHelper, PointConfig } from './PointDrawingHelper';
import Konva from 'konva';
import { Point2D } from '../../Optiframe/Utils/MathUtils';
import { EventBus } from '../../FloorPlan/core/EventBus';

export interface ImageDrawConfig extends PointConfig {
    imageUrl: string;
}

export class ImageDrawingHelper extends PointDrawingHelper {
    private imageObj: HTMLImageElement | null = null;
    private ghostImage: Konva.Image | null = null;

    constructor(
        stage: Konva.Stage,
        layer: Konva.Layer,
        drawGroup: Konva.Group,
        eventBus: EventBus,
        scale: number
    ) {
        super(stage, layer, drawGroup, eventBus, scale);
    }

    enable(config: ImageDrawConfig): void {
        super.enable(config);
        this.preloadImage(config.imageUrl);
        // We override cursor in preload or keep parent's behavior
    }

    disable(): void {
        super.disable();
        this.clearGhostImage();
        this.imageObj = null;
    }

    private preloadImage(url: string): void {
        this.imageObj = new Image();
        this.imageObj.src = url;
        this.imageObj.onload = () => {
            // Image loaded, ready for ghosting if needed
        };
    }

    // Override methods if specific image behavior is needed distinct from standard point drawing
    // For now, inheriting basic point collection logic.


    protected updatePreviewLine(currentPos: Point2D): void {
        // We only care about the preview when we have the first point and are dragging to the second
        if (this.points.length !== 1 || !this.imageObj) return;

        const startPos = this.points[0];

        // Calculate width and rotation based on the line from startPos to currentPos
        const dx = currentPos.x - startPos.x;
        const dy = currentPos.y - startPos.y;
        const width = Math.sqrt(dx * dx + dy * dy);
        const rotation = Math.atan2(dy, dx) * (180 / Math.PI); // Convert radians to degrees

        // Calculate height maintaining aspect ratio
        const aspectRatio = this.imageObj.naturalHeight / this.imageObj.naturalWidth;
        const height = width * aspectRatio;

        if (!this.ghostImage) {
            this.ghostImage = new Konva.Image({
                image: this.imageObj,
                x: startPos.x,
                y: startPos.y,
                width: width,
                height: height,
                rotation: rotation,
                scaleY: -1,
                opacity: 0.7,
                listening: false
            });
            this.drawGroup.add(this.ghostImage);
        } else {
            this.ghostImage.setAttrs({
                x: startPos.x,
                y: startPos.y,
                width: width,
                height: height,
                rotation: rotation,
                scaleY: -1
            });
        }

        this.layer.batchDraw();
    }

    protected clearGhostImage(): void {
        if (this.ghostImage) {
            this.ghostImage.destroy();
            this.ghostImage = null;
        }
    }
}
