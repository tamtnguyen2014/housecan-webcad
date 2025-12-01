import { MetaData } from './Data';

export enum ShapeType {
  RECT_STROKE = 'rect_stroke',
  RECT_FILL = 'rect_fill',
  CIRCLE_STROKE = 'circle_stroke',
  CIRCLE_FILL = 'circle_fill',
  OVAL_STROKE = 'oval_stroke',
  OVAL_FILL = 'oval_fill',
  TRIANGLE_STROKE = 'triangle_stroke',
  TRIANGLE_FILL = 'triangle_fill',
  LINE = 'line',
  ARROW = 'arrow',
  TEXT = 'text',
  FREE_DRAW = 'free_draw',
}
export const SHAPE_ID_MAP: Record<ShapeType, string> = {
  [ShapeType.LINE]: '20000',
  [ShapeType.ARROW]: '20001',
  [ShapeType.RECT_STROKE]: '20002',
  [ShapeType.RECT_FILL]: '20003',
  [ShapeType.CIRCLE_STROKE]: '20004',
  [ShapeType.CIRCLE_FILL]: '20005',
  [ShapeType.TRIANGLE_STROKE]: '20006',
  [ShapeType.TRIANGLE_FILL]: '20007',
  [ShapeType.OVAL_STROKE]: '20008',
  [ShapeType.OVAL_FILL]: '20009',
  [ShapeType.TEXT]: '200010', // Note: Kept as requested, though '20010' might fit the sequence better
  [ShapeType.FREE_DRAW]: '200011',
};
export interface BaseShapeData {
  id: string;
  identifier: string;
  type?: ShapeType | undefined;
  x: number;
  y: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  draggable?: boolean;
  rotation?: number;
  scaleX?: number;
  scaleY?: number;
  meta: MetaData;
}

export interface RectangleData extends BaseShapeData {
  type: ShapeType.RECT_STROKE | ShapeType.RECT_FILL;
  width: number;
  height: number;
  cornerRadius?: number;
}

export interface CircleData extends BaseShapeData {
  type: ShapeType.CIRCLE_STROKE | ShapeType.CIRCLE_FILL;
  radius: number;
}

export interface OvalData extends BaseShapeData {
  type: ShapeType.OVAL_STROKE | ShapeType.OVAL_FILL;
  radiusX: number;
  radiusY: number;
}
export interface TriangleData extends BaseShapeData {
  type: ShapeType.TRIANGLE_STROKE | ShapeType.TRIANGLE_FILL;
  points: number[]; // [x1, y1, x2, y2, x3, y3]
  strokeWidth: number;
}
export interface LineData extends BaseShapeData {
  type: ShapeType.LINE;
  points: number[];
  strokeWidth: number;
}

export interface ArrowData extends BaseShapeData {
  type: ShapeType.ARROW;
  points: number[];
  strokeWidth: number;
  pointerLength?: number;
  pointerWidth?: number;
}

export interface TextData extends BaseShapeData {
  type: ShapeType.TEXT;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  fontStyle: string;
  align: string;
  text: string;
  scaleX: number;
  scaleY: number;
  stroke: string;
  strokeWidth: number;
  draggable: boolean;
}

export interface FreeDrawData extends BaseShapeData {
  type: ShapeType.FREE_DRAW;
  points: number[]; // [x1, y1, x2, y2, ...]
  strokeWidth: number;
}


export type ShapeData =
  | RectangleData
  | CircleData
  | OvalData
  | LineData
  | ArrowData
  | TextData
  | TriangleData
  | FreeDrawData;
