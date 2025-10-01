// src/modules/FloorPlan/models/Room.ts
import { Wall, Door, Window, Opening, Furniture, Floor } from './RoomElements'
import { ArchitecturalElement } from './ArchitecturalElement'
import { v4 as uuidv4 } from 'uuid'
import * as THREE from 'three'
import { RawRoomData, RoomStatus } from '../../types'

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

  constructor(data: RawRoomData) {
    this.id = uuidv4()
    this.name = data.sections?.[0]?.label || 'Unnamed Room'
    this.story = data.story || ''
    this.status = 'active'

    this.walls = data.walls ? data.walls.map((w: any) => new Wall(w)) : []
    this.doors = data.doors ? data.doors.map((d: any) => new Door(d)) : []
    this.windows = data.windows ? data.windows.map((w: any) => new Window(w)) : []
    this.openings = data.openings ? data.openings.map((o: any) => new Opening(o)) : []
    this.furniture = data.objects ? data.objects.map((o: any) => new Furniture(o)) : []
    this.floors = data.floors ? data.floors.map((f: any) => new Floor(f)) : []
    this.displayPolygon = this.floors.length > 0 ? this.floors[0].get2DPolygon() : []
  }

  getAllElements(): ArchitecturalElement[] {
    return [
      ...this.walls,
      ...this.doors,
      ...this.windows,
      ...this.openings,
      ...this.furniture
    ]
  }

  move(delta: THREE.Vector3): void {
    this.getAllElements().forEach(element => element.move(delta))
    this.displayPolygon.forEach(p => p.add(new THREE.Vector2(delta.x, delta.y)))
  }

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