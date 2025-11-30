import Konva from 'konva';
import { BaseDrawingHelper } from './BaseDrawingHelper';
import {
  ShapeData,
  ShapeType,
  RectangleData,
  TriangleData,
  CircleData,
  OvalData,
  LineData,
  ArrowData,
  TextData,
  BaseShapeData,
} from '../../types/ShapeData';
import { Point } from '../../types';
import { initMetaData } from './DrawingHelper';
import { SHAPE_ID_MAP } from '../../types/ShapeData';
export interface ShapeDrawConfig {
  type: ShapeType;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
}

// CONSTANT for text rendering resolution
const VIRTUAL_FONT_SIZE = 50;

export class ShapeDrawingHelper extends BaseDrawingHelper {
  private config: ShapeDrawConfig | null = null;
  private previewShape: Konva.Shape | null = null;
  private startPoint: Point | null = null;
  private isDrawing = false;

  handleDblClick = (e: Konva.KonvaEventObject<MouseEvent>): void => {};

  enable(config: ShapeDrawConfig): void {
    if (this.isEnabled) {
      this.config = config; // Cập nhật config mới
      this.clearPreview(); // Clear preview cũ nếu có
      return; // Không cần add listeners lại
    }

    this.isEnabled = true;
    this.config = config;
    this.setCursor('crosshair');

    // Add event listeners
    this.stage.on('mousedown', this.handleMouseDown);
    this.stage.on('mousemove', this.handleMouseMove);
    this.stage.on('mouseup', this.handleMouseUp);
  }

  disable(): void {
    if (!this.isEnabled) return;

    this.isEnabled = false;
    this.config = null;
    this.clearPreview();
    this.restoreCursor();

    // Remove event listeners
    this.stage.off('mousedown', this.handleMouseDown);
    this.stage.off('mousemove', this.handleMouseMove);
    this.stage.off('mouseup', this.handleMouseUp);
  }

  handleMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.config) return;

    this.stopEvent(e);
    this.startPoint = this.getCurrentMousePosition() || { x: 0, y: 0 };
    this.isDrawing = true;
  };

  handleMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.isDrawing || !this.startPoint || !this.config)
      return;

    const currentPoint = this.getCurrentMousePosition();
    if (!currentPoint) return;

    this.updatePreview(this.startPoint, currentPoint);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.isDrawing || !this.startPoint || !this.config)
      return;

    this.stopEvent(e);
    const endPoint = this.getCurrentMousePosition();
    if (!endPoint) return;

    this.finishDrawing(this.startPoint, endPoint);
    this.isDrawing = false;
    this.startPoint = null;
  };

  private updatePreview(startPoint: Point, currentPoint: Point): void {
    this.clearPreview();

    if (!this.config) return;

    this.previewShape = this.createShape(startPoint, currentPoint);
    this.previewShape.opacity(0.7);
    this.drawGroup.add(this.previewShape);
    this.layer.batchDraw();
  }

  private finishDrawing(startPoint: Point, endPoint: Point): void {
    this.clearPreview();

    if (!this.config) return;

    const shapeData = this.createShapeData(startPoint, endPoint);

    this.eventBus.emit('shape-drawn', {
      shapeData,
      config: this.config,
    });
  }

  private createShape(startPoint: Point, endPoint: Point): Konva.Shape {
    if (!this.config) throw new Error('No config provided');

    const width = Math.abs(endPoint.x - startPoint.x);
    const height = Math.abs(endPoint.y - startPoint.y);
    const centerX = (startPoint.x + endPoint.x) / 2;
    const centerY = (startPoint.y + endPoint.y) / 2;
    const minX = Math.min(startPoint.x, endPoint.x);
    const maxX = Math.max(startPoint.x, endPoint.x);
    const minY = Math.min(startPoint.y, endPoint.y);
    const maxY = Math.max(startPoint.y, endPoint.y);
    const centerTriangleX = (minX + maxX) / 2;
    const defaultStroke = '#1976d2';
    const defaultFill = '#42a5f5';
    console.log('this is type when draw shape:', this.config);
    switch (this.config.type) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
        return new Konva.Rect({
          x: Math.min(startPoint.x, endPoint.x),
          y: Math.min(startPoint.y, endPoint.y),
          width,
          height,
          // Logic: If type is fill, use config.fill OR defaultFill. If stroke, use config.fill OR transparent.
          fill:
            this.config.type === ShapeType.RECT_FILL
              ? defaultFill
              : 'transparent',
          stroke: this.config.stroke || defaultStroke,
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        const radius = Math.sqrt(width * width + height * height) / 2;
        return new Konva.Circle({
          x: centerX,
          y: centerY,
          radius,
          fill:
            this.config.type === ShapeType.CIRCLE_FILL
              ? defaultFill
              : 'transparent',
          stroke: this.config.stroke || defaultStroke,
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        return new Konva.Ellipse({
          x: centerX,
          y: centerY,
          radiusX: width / 2,
          radiusY: height / 2,
          fill:
            this.config.type === ShapeType.OVAL_FILL
              ? defaultFill
              : 'transparent',
          stroke: this.config.stroke || defaultStroke,
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
        return new Konva.Line({
          points: [centerTriangleX, minY, maxX, maxY, minX, maxY],
          stroke: this.config.stroke || defaultStroke,
          strokeWidth: this.config.strokeWidth || 0.05,
          fill:
            this.config.type === ShapeType.TRIANGLE_FILL
              ? defaultFill
              : 'transparent',
          closed: true,
          lineJoin: 'round',
        });

      case ShapeType.LINE:
        return new Konva.Line({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
          lineCap: 'round',
          lineJoin: 'round',
        });

      case ShapeType.ARROW:
        return new Konva.Arrow({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
          fill: this.config.stroke || '#1976d2',
          pointerLength: 0.2,
          pointerWidth: 0.2,
        });

      case ShapeType.TEXT:
        // Calculate scale based on desired height vs virtual font size
        // If height is 0 (just started drawing), use a small default scale
        const safeHeight = 0.5;
        const scaleRatio = safeHeight / VIRTUAL_FONT_SIZE;

        return new Konva.Text({
          x: startPoint.x,
          y: startPoint.y,
          // The actual width of the text box in "virtual" pixels
          width: width / scaleRatio,
          // High resolution font size
          fontSize: VIRTUAL_FONT_SIZE,
          text: 'TextBox',
          fontFamily: 'Arial',
          fontStyle: 'bold',
          align: 'center',
          // Apply scale. Note scaleY is negative to handle coordinate flip
          scaleX: scaleRatio,
          scaleY: -scaleRatio,
        });

      default:
        throw new Error(`Unknown shape type: ${this.config.type}`);
    }
  }
  private createBaseData(id: string, startPoint: Point, endPoint: Point) {
    const defaultFill = '#42a5f5';
    const baseData: BaseShapeData = {
      identifier: `shape_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: this.config?.type,
      x: Math.min(startPoint.x, endPoint.x),
      y: Math.min(startPoint.y, endPoint.y),
      // Determine fill based on type name
      fill:
        this.config?.type.includes('_fill') ||
        this.config?.type === ShapeType.TRIANGLE_FILL
          ? defaultFill
          : 'transparent',
      stroke: this.config?.stroke || '#1976d2',
      strokeWidth: this.config?.strokeWidth || 2,
      draggable: true,
      id: id,
      meta: initMetaData(id),
    };
    return baseData;
  }
  private getShapeID(type: ShapeType): string {
    const id = SHAPE_ID_MAP[type];
    if (!id) {
      throw new Error(`Unknown shape type: ${type}`);
    }
    return id;
  }
  private createShapeData(startPoint: Point, endPoint: Point): ShapeData {
    if (!this.config) throw new Error('No config provided');

    const width = Math.abs(endPoint.x - startPoint.x);
    const height = Math.abs(endPoint.y - startPoint.y);
    const centerX = (startPoint.x + endPoint.x) / 2;
    const centerY = (startPoint.y + endPoint.y) / 2;
    const minX = Math.min(startPoint.x, endPoint.x);
    const maxX = Math.max(startPoint.x, endPoint.x);
    const minY = Math.min(startPoint.y, endPoint.y);
    const maxY = Math.max(startPoint.y, endPoint.y);
    const centerTriangleX = (minX + maxX) / 2;

    const id = this.getShapeID(this.config.type);
    const baseData = this.createBaseData(id, startPoint, endPoint);
    switch (this.config.type) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
        return {
          ...baseData,
          type: this.config.type,
          width,
          height,
        } as RectangleData;

      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        const radius = Math.sqrt(width * width + height * height) / 2;
        return {
          ...baseData,
          type: this.config.type,
          x: centerX,
          y: centerY,
          radius,
        } as CircleData;

      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        return {
          ...baseData,
          type: this.config.type,
          x: centerX,
          y: centerY,
          radiusX: width / 2,
          radiusY: height / 2,
        } as OvalData;

      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
        return {
          ...baseData,
          type: this.config.type,
          x: 0,
          y: 0,
          points: [centerTriangleX, minY, maxX, maxY, minX, maxY],
        } as TriangleData;

      case ShapeType.LINE:
        return {
          ...baseData,
          type: ShapeType.LINE,
          x: 0,
          y: 0,
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          strokeWidth: this.config.strokeWidth || 2,
        } as LineData;

      case ShapeType.ARROW:
        return {
          ...baseData,
          type: ShapeType.ARROW,
          x: 0,
          y: 0,
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          strokeWidth: this.config.strokeWidth || 2,
          pointerLength: 0.2,
          pointerWidth: 0.2,
        } as ArrowData;

      case ShapeType.TEXT:
        const safeHeight = 0.5;
        const scaleRatio = safeHeight / VIRTUAL_FONT_SIZE;

        return {
          ...baseData,
          type: ShapeType.TEXT,
          x: startPoint.x,
          y: startPoint.y,
          // We store the dimensions in world units for reference if needed,
          // but the renderer will mostly rely on fontSize/Scale
          width: width / scaleRatio, // Store virtual width
          height: height, // Store real world height
          text: 'TextBox',
          fontSize: VIRTUAL_FONT_SIZE, // Store high res font size
          fontFamily: 'Arial',
          fontStyle: 'bold',
          align: 'center',
          scaleX: scaleRatio,
          scaleY: -scaleRatio, // Store negative scale for renderer
        } as TextData;

      default:
        throw new Error(`Unknown shape type: ${this.config.type}`);
    }
  }

  private clearPreview(): void {
    if (this.previewShape) {
      this.previewShape.destroy();
      this.previewShape = null;
      this.layer.batchDraw();
    }
  }
}
