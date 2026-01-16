import { BaseDrawingHelper } from './BaseDrawingHelper';
import Konva from 'konva';
import { Point } from '../../types';
import { IDraft } from '../../../Optiframe/Properties';
import { initMetaData } from '../../../Optiframe/Utils/DrawingUtils';

export class ImageDrawHelper extends BaseDrawingHelper {
  private imageUrl: string | null = null;
  private startPoint: Point | null = null;
  private previewImage: Konva.Image | null = null;
  private imageObj: HTMLImageElement | null = null;

  // Use named function references to safely add/remove listeners
  private _onMouseDown = (e: Konva.KonvaEventObject<MouseEvent>) =>
    this.handleMouseDown(e);
  private _onMouseMove = (e: Konva.KonvaEventObject<MouseEvent>) =>
    this.handleMouseMove(e);
  private _onMouseUp = (e: Konva.KonvaEventObject<MouseEvent>) =>
    this.handleMouseUp(e);

  enable(imageUrl: string): void {
    if (!imageUrl) return;

    console.log('[ImageDrawHelper] Enabling with URL:', imageUrl);
    this.isEnabled = true;
    this.imageUrl = imageUrl;
    this.startPoint = null;

    // Preload image for ghost
    this.imageObj = new Image();
    this.imageObj.src = imageUrl;

    this.imageObj.onload = () => {
      console.log('[ImageDrawHelper] Image loaded');
    };

    this.setCursor('crosshair');
    this.setupListeners();
  }

  disable(): void {
    console.log('[ImageDrawHelper] Disabling');
    this.isEnabled = false;
    this.imageUrl = null;
    this.startPoint = null;
    this.imageObj = null;

    this.clearPreview();
    this.restoreCursor();
    this.removeListeners();
  }

  private setupListeners(): void {
    // Use named references to avoid clearing all stage listeners
    this.stage.on('mousedown', this._onMouseDown);
    this.stage.on('mousemove', this._onMouseMove);
    this.stage.on('mouseup', this._onMouseUp);
  }

  private removeListeners(): void {
    // Only remove our specific listeners
    this.stage.off('mousedown', this._onMouseDown);
    this.stage.off('mousemove', this._onMouseMove);
    this.stage.off('mouseup', this._onMouseUp);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled) return;
    if (e.evt.button !== 0) return; // Only left click

    this.stopEvent(e);

    const pos = this.getCanvasPosition(e.evt);

    if (!this.startPoint) {
      // Start drawing
      this.startPoint = pos;
      this.createPreviewImage(pos);
    }
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.startPoint || !this.previewImage) return;

    this.stopEvent(e);
    const pos = this.getCanvasPosition(e.evt);
    this.updatePreview(this.startPoint, pos);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.startPoint) return;
    this.stopEvent(e);

    const pos = this.getCanvasPosition(e.evt);

    // Complete drawing
    this.completeDrawing(this.startPoint, pos);
  };

  handleDblClick(e: Konva.KonvaEventObject<MouseEvent>): void {}

  private createPreviewImage(pos: Point): void {
    if (!this.imageObj) return;

    this.previewImage = new Konva.Image({
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      image: this.imageObj,
      opacity: 0.5,
      listening: false,
      scaleY: -1, // Match entity Y flip
    });

    this.drawGroup.add(this.previewImage);
    this.layer.batchDraw();
  }

  private updatePreview(start: Point, end: Point): void {
    if (!this.previewImage) return;

    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    const centerX = (start.x + end.x) / 2;
    const centerY = (start.y + end.y) / 2;

    this.previewImage.x(centerX);
    this.previewImage.y(centerY);
    this.previewImage.width(width);
    this.previewImage.height(height);
    this.previewImage.offsetX(width / 2);
    this.previewImage.offsetY(height / 2);

    this.layer.batchDraw();
  }

  private completeDrawing(start: Point, end: Point): void {
    if (!this.imageUrl) return;

    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);

    // Ignore clicks without drag (zero size)
    if (width < 0.1 || height < 0.1) {
      this.disable();
      return;
    }

    const centerX = (start.x + end.x) / 2;
    const centerY = (start.y + end.y) / 2;

    const id = Date.now();

    const draftData: IDraft = {
      id: id,
      identifier: `draft_${id}`,
      x: centerX,
      y: centerY,
      width: width,
      height: height,
      imageUrl: this.imageUrl,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      opacity: 0.5,
      meta: initMetaData(id),
    };
    // 3. Emit event to create the final entity
    console.log(
      '[ImageDrawHelper] Drawing sequence finished. Emitting result.'
    );
    this.eventBus.emit('draft-drawn', draftData);
    // 2. Clear pointer reference
    this.previewImage = null;
    // 1. Disable listeners first (cleanup our stage interaction)
    this.disable();
  }

  private clearPreview(): void {
    if (this.previewImage) {
      this.previewImage.destroy();
      this.previewImage = null;
    }
    this.layer.batchDraw();
  }
}
