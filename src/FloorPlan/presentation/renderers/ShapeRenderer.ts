import Konva from 'konva';
import { BaseRenderer } from './BaseRenderer';
import { ShapeData, RectangleData, CircleData, OvalData, LineData, ArrowData, TextData } from '../../types/ShapeData';
import { EventBus } from '../../core/EventBus';

export class ShapeRenderer extends BaseRenderer<ShapeData> {
    private isDrawingMode: boolean = false; // Thêm flag để track drawing mode
    constructor(
        data: ShapeData[],
        konvaGroup: Konva.Group,
        eventBus: EventBus,
        scale: number
    ) {
        super(data, konvaGroup, eventBus, scale);
    }

    protected drawSingle(shapeData: ShapeData): Konva.Shape {
        let shape: Konva.Shape;

        switch (shapeData.type) {
        case 'rect_stroke':
            shape = this.drawRectangle(shapeData as RectangleData);
            break;
        case 'circle_stroke':
            shape = this.drawCircle(shapeData as CircleData);
            break;
        case 'oval_stroke':
            shape = this.drawOval(shapeData as OvalData);
            break;
        case 'line':
            shape = this.drawLine(shapeData as LineData);
            break;
        case 'arrow':
            shape = this.drawArrow(shapeData as ArrowData);
            break;
         case 'text':
            shape = this.drawText(shapeData as TextData);
            break;
        default:
            throw new Error(`Unknown shape type: ${(shapeData as any).type}`);
        }

        

        // Apply common properties
        shape.id(shapeData.id);
        shape.draggable(shapeData.draggable ?? true);
        shape.rotation(shapeData.rotation ?? 0);
        shape.scaleX(shapeData.scaleX ?? 1);
        shape.scaleY(shapeData.scaleY ?? 1);

        shape.listening(!this.isDrawingMode);

        // Add event listeners
        shape.on('click', () => this.handleShapeClick(shapeData.id));
        shape.on('dragstart', () => this.onShapeDragStart(shapeData.id));
        shape.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => this.onShapeDragEnd(shapeData.id, e.target as Konva.Shape));
        shape.on('transform', () => this.handleTransform(shapeData.id, shape));
        shape.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => 
            this.handleShapeContextMenu(e, shapeData)
          );

        return shape;
    }

    private handleShapeContextMenu(
        e: Konva.KonvaEventObject<PointerEvent>,
        shapeData: ShapeData
    ): void {
        e.evt.preventDefault();
        
        const stage = this.konvaGroup.getStage();
        if (!stage) return;
        
        const pointerPos = stage.getPointerPosition();
        if (!pointerPos) return;
        
        const container = stage.container();
        const containerRect = container.getBoundingClientRect();
        
        this.eventBus.emit('shape-context-menu', {
            shapeId: shapeData.id,
            shapeData: shapeData,
            top: pointerPos.y + containerRect.top,
            left: pointerPos.x + containerRect.left,
        });
    }

    private drawRectangle(data: RectangleData): Konva.Rect {
        return new Konva.Rect({
        x: data.x,
        y: data.y,
        width: data.width,
        height: data.height,
        fill: data.fill || '#transparent',
        stroke: data.stroke || '#1976d2',
        strokeWidth: data.strokeWidth || 2,
        cornerRadius: data.cornerRadius || 0,
        });
    }

    private drawCircle(data: CircleData): Konva.Circle {
        return new Konva.Circle({
        x: data.x,
        y: data.y,
        radius: data.radius,
        fill: data.fill || '#transparent',
        stroke: data.stroke || '#1976d2',
        strokeWidth: data.strokeWidth || 2,
        });
    }

    private drawOval(data: OvalData): Konva.Ellipse {
        return new Konva.Ellipse({
        x: data.x,
        y: data.y,
        radiusX: data.radiusX,
        radiusY: data.radiusY,
        fill: data.fill || '#transparent',
        stroke: data.stroke || '#1976d2',
        strokeWidth: data.strokeWidth || 2,
        });
    }

    private drawLine(data: LineData): Konva.Line {
        return new Konva.Line({
        points: data.points,
        stroke: data.stroke || '#1976d2',
        strokeWidth: data.strokeWidth || 2,
        lineCap: 'round',
        lineJoin: 'round',
        });
    }

    private drawArrow(data: ArrowData): Konva.Arrow {
        return new Konva.Arrow({
        points: data.points,
        stroke: data.stroke || '#1976d2',
        strokeWidth: data.strokeWidth || 2,
        fill: data.stroke || '#1976d2',
        pointerLength: data.pointerLength || 20,
        pointerWidth: data.pointerWidth || 20,
        lineCap: 'round',
        lineJoin: 'round',
        });
    }
    private drawText(data: TextData): Konva.Text {
        return new Konva.Text({
            x: data.x,
            y: data.y,
            text: data.text,
            fontSize: data.fontSize, 
            fontFamily: data.fontFamily,
            fontStyle: data.fontStyle,
            align: data.align,
            draggable: true,
            width: data.width, 
            height: data.height,
            scaleX: data.scaleX, 
            scaleY: data.scaleY, 
        });
    }

    private handleShapeClick(shapeId: string): void {
        // Toggle selection logic
        if (this.selectedIds.has(shapeId)) {
        this.selectedIds.delete(shapeId);
        this.removeHighlight(shapeId);
        } else {
        this.selectedIds.add(shapeId);
        this.applyHighlight(shapeId);
        }
        this.updateTransformer();
        this.eventBus.emit('shape-selection-changed', { 
        selectedIds: Array.from(this.selectedIds),
        shapeId 
        });
    }

    private onShapeDragStart(shapeId: string): void {
        this.eventBus.emit('shape-drag-start', { shapeId });
    }

    private onShapeDragEnd(shapeId: string, target: Konva.Shape): void {
        const newPosition = { x: target.x(), y: target.y() };
        this.eventBus.emit('shape-dragged', { 
        shapeId, 
        newPosition,
        shape: target 
        });
    }

    private handleTransform(shapeId: string, shape: Konva.Shape): void {
        const transform = {
        x: shape.x(),
        y: shape.y(),
        rotation: shape.rotation(),
        scaleX: shape.scaleX(),
        scaleY: shape.scaleY()
        };
        
        this.eventBus.emit('shape-transformed', { 
        shapeId, 
        transform,
        shape 
        });
    }

    protected applyHighlight(shapeId: string): void {
        const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Shape;
        if (shape) {
        shape.stroke('#ff6b35');
        shape.strokeWidth(0.05);
        }
    }

    protected getType(): string {
        return 'shape';
    }


    drawAll(): void {
        this.konvaGroup.destroyChildren();
        this.data.forEach((shapeData) => {
        console.log('[ShapeRenderer] Drawing shape:', shapeData.type, shapeData); // Debug log
        const shape = this.drawSingle(shapeData);
        this.konvaGroup.add(shape);
        });
        this.konvaGroup.getLayer()?.batchDraw();
    }

    // Thêm method để enable/disable listening cho tất cả shapes
    public setShapesListening(enabled: boolean): void {
        this.isDrawingMode = !enabled; // Update flag để shapes mới cũng có listening/draggable đúng
  
        // Lấy tất cả children và filter để lấy shapes (không phải Group)
        const children = this.konvaGroup.getChildren();
        const shapes = children.filter((child) => {
          // Lọc các shapes: Rect, Circle, Ellipse, Line, Arrow
          return (
            child instanceof Konva.Rect ||
            child instanceof Konva.Circle ||
            child instanceof Konva.Ellipse ||
            child instanceof Konva.Line ||
            child instanceof Konva.Arrow ||
            child instanceof Konva.Text
          );
        });
        
        console.log('[ShapeRenderer] Setting shapes listening:', shapes.length, enabled);
        shapes.forEach((shape) => {
          console.log('[ShapeRenderer] Setting shape listening:', shape.id(), enabled);
          shape.listening(enabled);
          shape.draggable(enabled); // Disable draggable khi đang ở chế độ vẽ
        });
        
        this.konvaGroup.getLayer()?.batchDraw();
    }

    public updateShapeProperties(
        shapeId: string,
        properties: {
            fill?: string;
            stroke?: string;
            strokeWidth?: number;
        }
    ): void {
        const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Shape;
        if (!shape) return;
        
        if (properties.fill !== undefined) {
            shape.fill(properties.fill);
        }
        if (properties.stroke !== undefined) {
            shape.stroke(properties.stroke);
        }
        if (properties.strokeWidth !== undefined) {
            shape.strokeWidth(properties.strokeWidth);
        }
        
        // Update data
        const shapeData = this.data.find(s => s.id === shapeId);
        if (shapeData) {
            if (properties.fill !== undefined) {
                shapeData.fill = properties.fill;
            }
            if (properties.stroke !== undefined) {
                shapeData.stroke = properties.stroke;
            }
            if (properties.strokeWidth !== undefined) {
                shapeData.strokeWidth = properties.strokeWidth;
            }
        }
        
        this.konvaGroup.getLayer()?.batchDraw();
    }

    protected updateTransformer(): void {
        // Implementation for transformer if needed
        // Can be left empty or implemented later
    }

    protected removeHighlight(shapeId: string): void {
        const shape = this.konvaGroup.findOne(`#${shapeId}`) as Konva.Shape;
        if (shape) {
        shape.stroke('#1976d2');
        shape.strokeWidth(0.05);
        }
    }
}