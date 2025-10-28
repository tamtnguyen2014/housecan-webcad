import { Wall } from "@/FloorPlan/domain/models/RoomElements"
export interface JsonData {
  version: string
  rooms?: any[]
  [key: string]: unknown
}

export interface FlattenedData {
  walls: any[]
  doors: any[]
  windows: any[]
  openings: any[]
  objects: any[]
  furniture: any[] // Furniture (stairs, etc.)
  rooms: {
    id: string
    name: string
    status: string
    polygon: { x: number; y: number }[]
    center: { x: number; y: number }
    transform: number[],
    walls: Wall[]
    zIndex?: number // Thêm zIndex để hỗ trợ layering
  }[]
}

export interface Delta {
  x: number
  y: number
  z?: number
}

export interface IBaseData{
  id: string
}
