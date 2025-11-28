export type ShapeType =
  | 'rect_stroke'
  | 'rect_fill'
  | 'circle_stroke'
  | 'circle_fill'
  | 'oval_stroke'
  | 'oval_fill'
  | 'triangle_stroke'
  | 'triangle_fill' // Assuming 'triangle' is the stroke version
  | 'line'
  | 'arrow'
  | 'text';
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
  type: 'rect_stroke' | 'rect_fill';
  width: number;
  height: number;
  cornerRadius?: number;
}

export interface CircleData extends BaseShapeData {
  type: 'circle_stroke' | 'circle_fill';
  radius: number;
}

export interface OvalData extends BaseShapeData {
  type: 'oval_stroke' | 'oval_fill';
  radiusX: number;
  radiusY: number;
}
export interface TriangleData extends BaseShapeData {
  type: 'triangle_stroke' | 'triangle_fill';
  points: number[]; // [x1, y1, x2, y2, x3, y3]
  strokeWidth: number;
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
  fontSize: number;
  fontFamily: string;
  fontStyle: string;
  align: string;
  text: string;
}

export type ShapeData =
  | RectangleData
  | CircleData
  | OvalData
  | LineData
  | ArrowData
  | TextData
  | TriangleData;
