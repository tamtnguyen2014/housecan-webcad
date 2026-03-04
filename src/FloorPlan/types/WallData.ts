import Konva from 'konva';
export interface WallEndpoints {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface WallNode {
  id: string;
  x: number;
  y: number;
  connections: string[];
}

export interface WallEdge {
  id: string;
  startNode: string;
  endNode: string;
  type: 'wall';
  length: number;
  depth: number;
  originalData: RawWall | null;
}

export interface WallPath {
  points: number[];
  closed: boolean;
  type: 'wall';
  originalData: RawWall | null;
  depth: number;
}

export interface RawWall {
  id: string;
  transform: number[] | Float32Array;
  dimensions: number[]; // [width, height, depth] (m)
  [key: string]: unknown;
}

export interface TransformData {
  posX: number;
  posZ: number;
  rotation: number;
}

export interface CreateWallForm {
  isCreate: boolean;
  startX: number | null;
  startY: number | null;
  endX: number | null;
  endY: number | null;
  currentWall: Konva.Line | null;
  drawingWalls: Konva.Line[];
}

export interface DrawingWall {
  wallData: WallPath;
  drawingWall: Konva.Line;
  type: 'START' | 'END';
}

export interface NodeMoveEvent {
  nodeId: string;
  newX: number;
  newY: number;
}

export enum EditMode {
  ADD = 'add',
  REMOVE = 'remove',
  ADD_POINT = 'addPoint',
  CONNECT = 'connect',
  CONNECT_WALL_STANDALONE = 'connectWallStandalone',
  OFF = 'off',
}
