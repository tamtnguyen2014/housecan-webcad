export type ShapeType = 'rect_stroke' | 'circle_stroke' | 'oval_stroke' | 'line' | 'arrow' | 'text' | 'triangle_stroke';

export interface BaseShapeData {
  id: string;
  type: ShapeType;
  x: number;
  y: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  draggable?: boolean;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
}

export interface RectangleData extends BaseShapeData {
  type: 'rect_stroke';
  width: number;
  height: number;
  cornerRadius?: number;
}

export interface CircleData extends BaseShapeData {
  type: 'circle_stroke';
  radius: number;
}

export interface OvalData extends BaseShapeData {
  type: 'oval_stroke';
  radiusX: number;
  radiusY: number;
}

export interface LineData extends BaseShapeData {
  type: 'line';
  points: number[];
  strokeWidth: number;
}

export interface ArrowData extends BaseShapeData {
  type: 'arrow';
  points: number[];
  strokeWidth: number;
  pointerLength?: number;
  pointerWidth?: number;
}

export interface TextData extends BaseShapeData {
  type: 'text';
  width: number;
  height: number;
  fontSize: number,
  fontFamily: string,
  fontStyle: string,
  align: string,
  text: string;
}
export interface TriangleData extends BaseShapeData {
  type: 'triangle_stroke';
  points: number[]; // [x1, y1, x2, y2, x3, y3]
  strokeWidth: number;
}
export type ShapeData = RectangleData | CircleData | OvalData | LineData | ArrowData | TextData | TriangleData;