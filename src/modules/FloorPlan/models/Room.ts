// src/modules/FloorPlan/models/Room.ts
import { Wall, Door, Window, Opening, Furniture, Floor } from './RoomElements'
import { ArchitecturalElement } from './ArchitecturalElement'
import { v4 as uuidv4 } from 'uuid'
import * as THREE from 'three'

interface RoomSection {
  label?: string
  [key: string]: unknown
}

interface RoomData {
  id?: string
  sections?: RoomSection[]
  story?: string
  walls?: any[]
  doors?: any[]
  windows?: any[]
  openings?: any[]
  objects?: any[]
  floors?: any[]
  [key: string]: unknown
}

type RoomStatus = 'active' | 'cancelled' | 'merged'

export class Room {
  id: string
  name: string
  story: string
  status: RoomStatus
  walls: Wall[]
  doors: Door[]
  windows: Window[]
  openings: Opening[]
  furniture: Furniture[]
  floors: Floor[]
  displayPolygon: THREE.Vector2[]

  constructor(data: RoomData) {
    this.id = uuidv4()
    this.name = data.sections?.[0]?.label || 'Unnamed Room'
    this.story = data.story || ''
    this.status = 'active'

    this.walls = data.walls ? data.walls.map(w => new Wall(w)) : []
    this.doors = data.doors ? data.doors.map(d => new Door(d)) : []
    this.windows = data.windows ? data.windows.map(w => new Window(w)) : []
    this.openings = data.openings ? data.openings.map(o => new Opening(o)) : []
    this.furniture = data.objects ? data.objects.map(o => new Furniture(o)) : []
    
    // A room can have multiple floor segments, but often just one defines the main boundary.
    this.floors = data.floors ? data.floors.map(f => new Floor(f)) : []
    
    // This is a simplified approach; in reality, you might need to combine polygons
    // from multiple floor segments to get the definitive room outline.
    // For drawing, we'll primarily use the first floor's polygon.
    this.displayPolygon = this.floors.length > 0 ? this.floors[0].get2DPolygon() : []
  }

  /**
   * Get a flattened list of all architectural elements within this room.
   * @returns All architectural elements in the room
   */
  getAllElements(): ArchitecturalElement[] {
    return [
      ...this.walls,
      ...this.doors,
      ...this.windows,
      ...this.openings,
      ...this.furniture
    ]
  }

  /**
   * Applies a translation delta to the room and all its elements.
   * @param delta - Vector representing the translation to apply
   */
  move(delta: THREE.Vector3): void {
    this.getAllElements().forEach(element => element.move(delta))
    // Also move the display polygon points
    this.displayPolygon.forEach(p => p.add(new THREE.Vector2(delta.x, delta.y)))
  }

  /**
   * Calculates the approximate center of the room's display polygon for label placement.
   * @returns Center point of the room's display polygon
   */
  getCenter(): THREE.Vector2 {
    if (this.displayPolygon.length === 0) return new THREE.Vector2(0, 0)

    let minX = Infinity, minY = Infinity
    let maxX = -Infinity, maxY = -Infinity

    this.displayPolygon.forEach(p => {
      minX = Math.min(minX, p.x)
      minY = Math.min(minY, p.y)
      maxX = Math.max(maxX, p.x)
      maxY = Math.max(maxY, p.y)
    })
    
    return new THREE.Vector2((minX + maxX) / 2, (minY + maxY) / 2)
  }
}