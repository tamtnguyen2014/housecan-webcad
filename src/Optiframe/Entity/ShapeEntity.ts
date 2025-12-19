import Konva from 'konva';
import { BaseEntity } from './BaseEntity';
import { ShapeData, ShapeType, MetaData } from '../Types';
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
  private group: Konva.Group | null = null;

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

    this.group = new Konva.Group({
      id: this.shapeData.identifier,
      draggable: this.shapeData.draggable ?? true,
      x: this.shapeData.x,
      y: this.shapeData.y,
      rotation: this.shapeData.rotation ?? 0,
      scaleX: this.shapeData.scaleX ?? 1,
      scaleY: this.shapeData.scaleY ?? 1
    });

    this.group.add(shape);
  }

  private createShape(scale: number): Konva.Shape | null {
    switch (this.shapeData.type) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
        return createRectangle(this.shapeData as any);

      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        return createCircle(this.shapeData as any);

      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        return createOval(this.shapeData as any);

      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
        return createTriangle(this.shapeData as any);

      case ShapeType.LINE:
        return createLine(this.shapeData as any);

      case ShapeType.ARROW:
        return createArrow(this.shapeData as any);

      case ShapeType.TEXT:
        return createText(this.shapeData as any);

      case ShapeType.FREE_DRAW:
        return createFreeDraw(this.shapeData as any);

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