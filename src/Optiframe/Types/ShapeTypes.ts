import { IMetaData } from '../Properties';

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

export const SHAPE_ID_MAP: Record<ShapeType, number> = {
  [ShapeType.LINE]: 20000,
  [ShapeType.ARROW]: 20001,
  [ShapeType.RECT_STROKE]: 20002,
  [ShapeType.RECT_FILL]: 20003,
  [ShapeType.CIRCLE_STROKE]: 20004,
  [ShapeType.CIRCLE_FILL]: 20005,
  [ShapeType.TRIANGLE_STROKE]: 20006,
  [ShapeType.TRIANGLE_FILL]: 20007,
  [ShapeType.OVAL_STROKE]: 20008,
  [ShapeType.OVAL_FILL]: 20009,
  [ShapeType.TEXT]: 200010,
  [ShapeType.FREE_DRAW]: 200011,
};

export interface BaseShapeData {
  id: number;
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
  meta: IMetaData;
  isRemoved: boolean;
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
  points: number[];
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
  points: number[];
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

export interface ShapeDrawConfig {
  type: ShapeType;
  stroke?: string;
  strokeWidth?: number;
  fill?: string;
}

export interface MetaData {
  id: number;
  created_at: string;
  updated_at: string;
  created_by: number | null;
  updated_by: number | null;
  deleted_at: string | null;
  client_id: number;
  project_room_id: string | null;
  project_drawing2ds_id: number | null;
  type: string;
  category_spec_master_id: number | null;
  element_master_id: number | null;
  specs_id: number | null;
  room_specs_id: number | null;
  spec_master_id: number | null;
  object_type: string | null;
  project: number;
  location: number;
}

export const DEFAULT_METADATA: MetaData = {
  id: 0,
  created_at: '',
  updated_at: '',
  created_by: null,
  updated_by: null,
  deleted_at: null,
  client_id: 0,
  project_room_id: null,
  project_drawing2ds_id: null,
  type: '',
  category_spec_master_id: null,
  element_master_id: null,
  specs_id: null,
  room_specs_id: null,
  object_type: null,
  spec_master_id: null,
  project: 0,
  location: 0,
};
