import Konva from 'konva';
import { BaseEntity } from './BaseEntity';
import { ShapeData, ShapeType, MetaData, RectangleData, CircleData, OvalData, TriangleData, LineData, ArrowData, TextData, FreeDrawData } from '../Types';
import {
  createRectangle,
  createCircle,
  createOval,
  createTriangle,
  createLine,
  createArrow,
  createText,
  createFreeDraw
} from '../Utils/DrawingUtils';

export class ShapeEntity extends BaseEntity {
  private shapeData: ShapeData;
  public group: Konva.Group | null = null;

  constructor(shapeData: ShapeData) {
    super();
    this.shapeData = shapeData as any; // Type assertion for compatibility
    this.id = shapeData.id;
    this.identifier = shapeData.identifier;
    this.name = shapeData.identifier;
    this.category = shapeData.type as any; // Map shape type to category
    this.center = { x: shapeData.x, y: shapeData.y };
  }

  render(scale: number): Konva.Group | null {
    if (this.group) {
      this.group.destroy();
    }

    this.createGroup(scale);
    return this.group;
  }

  createGroup(scale: number): void {
    const shape = this.createShape(scale);
    if (!shape) return;

    // Store the original x, y from shapeData for group position
    const groupX = this.shapeData.x;
    const groupY = this.shapeData.y;

    // Reset shape's x, y to 0 because it's relative to the group
    // The group's position will handle the absolute position
    shape.x(0);
    shape.y(0);

    this.group = new Konva.Group({
      id: this.shapeData.identifier,
      draggable: this.shapeData.draggable ?? true,
      x: groupX,  // Local coordinates (same as preview shape)
      y: groupY,  // Local coordinates (same as preview shape)
      rotation: this.shapeData.rotation || 0,
      scaleX: 1,
      scaleY: 1,
    });

    this.group.add(shape);
  }

  private createShape(scale: number): Konva.Shape | null {
    switch (this.shapeData.type) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
        return createRectangle(this.shapeData as RectangleData, scale);

      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        return createCircle(this.shapeData as CircleData, scale);

      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        return createOval(this.shapeData as OvalData, scale);

      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
        return createTriangle(this.shapeData as TriangleData, scale);

      case ShapeType.LINE:
        return createLine(this.shapeData as LineData, scale);

      case ShapeType.ARROW:
        return createArrow(this.shapeData as ArrowData, scale);

      case ShapeType.TEXT:
        return createText(this.shapeData as TextData, scale);

      case ShapeType.FREE_DRAW:
        return createFreeDraw(this.shapeData as FreeDrawData, scale);

      default:
        console.error(`Unknown shape type: ${(this.shapeData as any).type}`);
        return null;
    }
  }


  public updateShapeData(newData: Partial<ShapeData>): void {
    this.shapeData = { ...this.shapeData, ...newData } as any;
    this.render(1); // Re-render with updated data
  }

  public getShapeData(): ShapeData {
    return this.shapeData as any;
  }

  public getShapeType(): ShapeType {
    return this.shapeData.type;
  }
}