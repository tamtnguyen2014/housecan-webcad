/**
 * Centralized Room Data Types
 * All room-related interfaces and types should be defined here
 */
import { Wall } from '../domain/models/RoomElements';
import * as THREE from 'three';
import { IBaseData } from './Data';
import { MetaData } from './Data';
export interface RoomType {
  id: number;
  key: string;
  name_en: string;
  name_ja: string;
  image_url: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoomData extends IBaseData {
  name: string;
  key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
  polygon: Point[];
  center: Point;
  status?: 'cancelled' | 'active';
  transform: number[];
  walls: Wall[];
  zIndex?: number;
  
  areaSquareMeters?: number;
  meta: MetaData;
  spec_master_id: number;
}

export interface RawRoomData {
  id?: string;
  name?: string;
  key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
  status?: string;
  story?: string;
  walls?: any[];
  doors?: any[];
  windows?: any[];
  openings?: any[];
  furniture?: any[];
  objects?: any[];
  floors?: any[];
  sections?: RoomSection[];
  displayPolygon?: THREE.Vector2[];
  [key: string]: unknown;
}

export interface RoomSection {
  center?: number[];
  label?: string;
  story?: number;
  [key: string]: unknown;
}

export type RoomStatus = 'active' | 'cancelled' | 'merged';

export interface RoomDraggedPayload {
  roomId: string;
  delta: Point;
}

export interface RoomResizedPayload {
  roomId: string;
  newPolygon: Point[];
  newCenter: Point;
  newTransform: number[];
}

export interface RoomNodeDraggedPayload {
  roomId: string;
  nodeIndex: number;
  newPosition: Point;
  newPolygon: Point[];
  newCenter: Point;
}

export interface WallClickedPayload {
  roomId: string;
  wallIndex: number;
  wallId: string;
  room: RoomData;
}

export interface RoomContextMenuPayload {
  roomId: string;
  top: number;
  left: number;
}
