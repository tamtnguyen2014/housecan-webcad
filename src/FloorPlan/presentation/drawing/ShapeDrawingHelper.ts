import Konva from 'konva';
import { BaseDrawingHelper } from './BaseDrawingHelper';
import { ShapeData, ShapeType, RectangleData, TriangleData, CircleData, OvalData, LineData, ArrowData, TextData } from '../../types/ShapeData';
import { Point } from '../../types';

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

  handleDblClick = (e: Konva.KonvaEventObject<MouseEvent>): void => {
  
  };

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
    if (!this.isEnabled || !this.isDrawing || !this.startPoint || !this.config) return;

    const currentPoint = this.getCurrentMousePosition();
    if (!currentPoint) return;

    this.updatePreview(this.startPoint, currentPoint);
  };

  handleMouseUp = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    if (!this.isEnabled || !this.isDrawing || !this.startPoint || !this.config) return;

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
      config: this.config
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
    switch (this.config.type) {
      case 'rect_stroke':
        return new Konva.Rect({
          x: Math.min(startPoint.x, endPoint.x),
          y: Math.min(startPoint.y, endPoint.y),
          width,
          height,
          fill: this.config.fill || 'transparent',
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case 'circle_stroke':
        const radius = Math.sqrt(width * width + height * height) / 2;
        return new Konva.Circle({
          x: centerX,
          y: centerY,
          radius,
          fill: this.config.fill || 'transparent',
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case 'oval_stroke':
        return new Konva.Ellipse({
          x: centerX,
          y: centerY,
          radiusX: width / 2,
          radiusY: height / 2,
          fill: this.config.fill || 'transparent',
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
        });

      case 'line':
        return new Konva.Line({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
          lineCap: 'round',
          lineJoin: 'round',
        });

      case 'arrow':
        return new Konva.Arrow({
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          stroke: this.config.stroke || '#1976d2',
          strokeWidth: this.config.strokeWidth || 0.05,
          fill: this.config.stroke || '#1976d2',
          pointerLength: 0.20,
          pointerWidth: 0.20,
        });

      case 'text':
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
        case 'triangle_stroke':
          return new Konva.Line({
            points: [
              centerTriangleX, minY,  // Top Center
              maxX, maxY,     // Bottom Right
              minX, maxY      // Bottom Left
            ],
            stroke: this.config.stroke || '#1976d2',
            strokeWidth: this.config.strokeWidth || 0.05,
            fill: this.config.fill || 'transparent',
            closed: true, // Important: Closes the path
            lineJoin: 'round',
          });
      default:
        throw new Error(`Unknown shape type: ${this.config.type}`);
    }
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
    const baseData = {
      id: `shape_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type: this.config.type,
      x: Math.min(startPoint.x, endPoint.x),
      y: Math.min(startPoint.y, endPoint.y),
      fill: this.config.fill || '#e3f2fd',
      stroke: this.config.stroke || '#1976d2',
      strokeWidth: this.config.strokeWidth || 2,
      draggable: true,
    };
  
    console.log('[ShapeDrawingHelper] Creating shape data:', baseData.type, baseData);
    
    switch (this.config.type) {
      case 'rect_stroke':
        return {
          ...baseData,
          type: 'rect_stroke',
          x: Math.min(startPoint.x, endPoint.x),
          y: Math.min(startPoint.y, endPoint.y),
          width,
          height,
        } as RectangleData;
  
      case 'circle_stroke':
        const radius = Math.sqrt(width * width + height * height) / 2;
        return {
          ...baseData,
          type: 'circle_stroke',
          x: centerX,
          y: centerY,
          radius,
        } as CircleData;
  
      case 'oval_stroke':
        return {
          ...baseData,
          type: 'oval_stroke',
          x: centerX,
          y: centerY,
          radiusX: width / 2,
          radiusY: height / 2,
        } as OvalData;
  
      case 'line':
        return {
          ...baseData,
          type: 'line',
          x: 0,
          y: 0,
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          strokeWidth: this.config.strokeWidth || 2,
        } as LineData;
  
      case 'arrow':
        return {
          ...baseData,
          type: 'arrow',
          x: 0,
          y: 0,
          points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
          strokeWidth: this.config.strokeWidth || 2,
          pointerLength: 0.20,
          pointerWidth: 0.20,
        } as ArrowData;

      case 'text':
        const safeHeight = 0.5;
        const scaleRatio = safeHeight / VIRTUAL_FONT_SIZE;
        
        return {
          ...baseData,
          type: 'text',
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
      case 'triangle_stroke':
        return {
          ...baseData,
          type: 'triangle_stroke',
          x: 0, // Position is handled by points
          y: 0,
          points: [
            centerTriangleX, minY,
            maxX, maxY,
            minX, maxY
          ],
          strokeWidth: this.config.strokeWidth || 2,
        } as TriangleData;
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