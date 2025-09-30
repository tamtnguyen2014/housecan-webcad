/**
 * Centralized Room Data Types
 * All room-related interfaces and types should be defined here
 */
import { Wall } from '@/modules/FloorPlan/models/RoomElements'
import * as THREE from 'three'

export interface Point {
  x: number
  y: number
}

export interface BoundingBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Room data for rendering (2D floor plan viewer)
 * Used by RoomRenderer and FloorPlanViewer
 */
export interface RoomData {
  id: string
  name: string
  polygon: Point[]
  center: Point
  status?: 'cancelled' | 'active'
  transform: number[],
  walls: Wall[]
}

/**
 * Raw room data from BIM.json files
 * Used for parsing and processing BIM data
 */
export interface RawRoomData {
  id?: string
  name?: string
  status?: string
  story?: string
  walls?: any[]
  doors?: any[]
  windows?: any[]
  openings?: any[]
  furniture?: any[]
  objects?: any[]
  floors?: any[]
  sections?: RoomSection[]
  displayPolygon?: THREE.Vector2[]
  [key: string]: unknown
}

/**
 * Room section data
 */
export interface RoomSection {
  center?: number[]
  label?: string
  story?: number
  [key: string]: unknown
}

/**
 * Room status types
 */
export type RoomStatus = 'active' | 'cancelled' | 'merged'

/**
 * Payload interfaces for events
 */
export interface RoomDraggedPayload {
  roomId: string
  delta: Point
}

export interface RoomResizedPayload {
  roomId: string
  newPolygon: Point[]
  newCenter: Point
  newTransform: number[]
}

export interface RoomNodeDraggedPayload {
  roomId: string
  nodeIndex: number
  newPosition: Point
  newPolygon: Point[]
  newCenter: Point
}

export interface WallClickedPayload {
  roomId: string
  wallIndex: number
  wallId: string
  room: RoomData
}


export interface RoomContextMenuPayload {
  roomId: string;
  top: number;
  left: number;
}