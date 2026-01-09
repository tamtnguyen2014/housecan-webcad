/**
 * Centralized Room Data Types
 * All room-related interfaces and types should be defined here
 */
import { WallEntity } from '../../Optiframe/Entity/WallEntity';
import * as THREE from 'three';
import { IBaseData } from './Data';
import { EntityType } from './EntityType';
import { MetaData } from './Data';
import { VertexInfo } from '../../Optiframe/Utils/MathUtils';
export interface RoomType extends EntityType {
  id: string; // ID from menu JSON (e.g., '10017' from room_menu.json)
  key?: string; // Room type key (e.g., '10011_room')
  background_color?: string; // Background color from menu JSON
  wall_color?: string; // Wall color from menu JSON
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
  menuId?: string; // ID from menu JSON (e.g., '10017' from room_menu.json) - different from id (UUID)
  polygon: Point[];
  center: Point;
  status?: 'cancelled' | 'active';
  transform: number[];
  walls: WallEntity[];
  zIndex?: number;
  background_color?: string; // Background color from menu JSON
  wall_color?: string; // Wall color from menu JSON

  areaSquareMeters?: number;
  meta: MetaData;
  spec_master_id: number;
}

export interface RawRoomData {
  id?: string;
  name?: string;
  key?: string; // Room type key (e.g., 'bedroom', 'kitchen', etc.)
  menuId?: string; // ID from menu JSON (e.g., '10017' from room_menu.json) - different from id (UUID)
  status?: string;
  story?: string;
  background_color?: string; // Background color from menu JSON
  wall_color?: string; // Wall color from menu JSON
  walls?: any[];
  doors?: any[];
  windows?: any[];
  openings?: any[];
  furniture?: any[];
  objects?: any[];
  floors?: any[];
  sections?: RoomSection[];
  displayPolygon?: THREE.Vector2[];
  meta: any;
  spec_master_id: any;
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
  data: RoomData;
}

export interface RoomResizedPayload {
  roomId: string;
  newPolygon: Point[];
  newCenter: Point;
  newTransform: number[];
  data: RoomData;
}

export interface RoomNodeDraggedPayload {
  roomId: string;
  nodeIndex: number;
  newPosition: Point;
  newPolygon: Point[];
  newCenter: Point;
  data: RoomData;
}

export interface WallClickedPayload {
  roomId: string;
  wallIndex: number;
  wallId: string;
  data: RoomData;
}

export interface RoomContextMenuPayload {
  roomId: string;
  top: number;
  left: number;
  data: RoomData;
}

export interface RoomAngleInfo {
  roomId: string;
  roomName?: string;
  totalVertices: number;
  convexCount: number;
  concaveCount: number;
  vertices: VertexInfo[];
}
