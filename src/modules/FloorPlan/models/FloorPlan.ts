// src/modules/FloorPlan/models/FloorPlan.ts
import { Room } from './Room'
import * as THREE from 'three'
import { ArchitecturalElement } from './ArchitecturalElement'

interface RoomData {
  id?: string
  name?: string
  status?: string
  walls?: any[]
  doors?: any[]
  windows?: any[]
  openings?: any[]
  furniture?: any[]
  displayPolygon?: THREE.Vector2[]
  story?: string
  [key: string]: unknown
}

interface JsonData {
  version: string
  rooms?: any[]
  [key: string]: unknown
}

interface FlattenedData {
  walls: any[]
  doors: any[]
  windows: any[]
  openings: any[]
  objects: any[]
  rooms: {
    id: string
    name: string
    status: string
    polygon: { x: number; y: number }[]
    center: { x: number; y: number }
  }[]
}

interface Delta {
  x: number
  y: number
  z?: number
}

export class FloorPlan {
  rooms: Room[]
  version: string | null

  constructor() {
    this.rooms = []
    this.version = null
  }

  /**
   * Creates a FloorPlan instance from JSON data
   * @param jsonData - The JSON data to parse
   * @returns A new FloorPlan instance
   */
  static fromJson(jsonData: JsonData): FloorPlan {
    const plan = new FloorPlan()
    plan.version = jsonData.version
    plan.rooms = jsonData.rooms ? jsonData.rooms.map(roomData => new Room(roomData)) : []
    return plan
  }

  /**
   * Finds a room by its ID
   * @param roomId - The ID of the room to find
   * @returns The found room or undefined
   */
  getRoomById(roomId: string): Room | undefined {
    return this.rooms.find(r => r.id === roomId)
  }

  /**
   * Merges two adjacent rooms into a new one.
   * This is a complex geometric operation simplified for the example.
   * @param roomAId - ID of the first room
   * @param roomBId - ID of the second room
   * @param newRoomName - Name for the merged room
   * @returns The newly created merged room, or null if merge fails
   */
  mergeRooms(roomAId: string, roomBId: string, newRoomName: string = "Merged Room"): Room | null {
    const roomA = this.getRoomById(roomAId)
    const roomB = this.getRoomById(roomBId)

    if (!roomA || !roomB || roomA.status === 'cancelled' || roomB.status === 'cancelled') {
      console.error("Cannot merge: One or both rooms not found or already cancelled.")
      return null
    }

    // Geometric check for adjacency would go here.
    // For now, we assume they are adjacent.

    // 1. Mark old rooms as cancelled
    roomA.status = 'cancelled'
    roomB.status = 'cancelled'

    // 2. Combine elements from both rooms
    const combinedElementsData: RoomData = {
      walls: [...roomA.walls, ...roomB.walls].map(e => ({ ...e, transform: e.transform.toArray() })),
      doors: [...roomA.doors, ...roomB.doors].map(e => ({ ...e, transform: e.transform.toArray() })),
      windows: [...roomA.windows, ...roomB.windows].map(e => ({ ...e, transform: e.transform.toArray() })),
      openings: [...roomA.openings, ...roomB.openings].map(e => ({ ...e, transform: e.transform.toArray() })),
      objects: [...roomA.furniture, ...roomB.furniture].map(e => ({ ...e, transform: e.transform.toArray() })),
      floors: [
        {
          polygonCorners: [
            ...roomA.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0]),
            ...roomB.displayPolygon.map((p: THREE.Vector2) => [p.x, p.y, 0])
          ]
        }
      ],
      sections: [{ label: newRoomName }], // Set the new room name
      story: roomA.story // Assume same story
    }

    const newRoom = new Room(combinedElementsData)
    newRoom.status = 'active' // The merged room is active
    this.rooms.push(newRoom)

    console.log(`Merged room "${roomA.name}" and "${roomB.name}" into "${newRoom.name}" (ID: ${newRoom.id})`)
    console.log(`Old rooms "${roomA.name}" (ID: ${roomA.id}) and "${roomB.name}" (ID: ${roomB.id}) marked as cancelled.`)

    return newRoom
  }

  /**
   * Moves a room by a given delta
   * @param roomId - ID of the room to move
   * @param delta - Vector representing the translation to apply
   */
  moveRoom(roomId: string, delta: Delta): void {
    const room = this.getRoomById(roomId)
    if (!room) {
      console.error(`Room with ID ${roomId} not found.`)
      return
    }

    const deltaVector = new THREE.Vector3(delta.x, delta.y, delta.z || 0)
    room.move(deltaVector)
    console.log(`Room "${room.name}" (ID: ${roomId}) moved by (${delta.x}, ${delta.y})`)
  }

  /**
   * Converts the floor plan to a flattened data structure for rendering
   * @returns Flattened data structure
   */
  getFlattenedActiveElementsForViewer(): FlattenedData {
    const flattenedData: FlattenedData = {
      walls: [],
      doors: [],
      windows: [],
      openings: [],
      objects: [], // FloorPlanViewer uses 'objects' for furniture
      rooms: []    // To pass room polygons to the new RoomRenderer
    }

    this.rooms.forEach(room => {
      if (room.status === 'active' || room.status === 'cancelled') { // Include cancelled for drawing them red
        room.walls.forEach((w: ArchitecturalElement) => flattenedData.walls.push({ ...w, transform: w.transform.toArray(), id: w.id }))
        room.doors.forEach((d: ArchitecturalElement) => flattenedData.doors.push({ ...d, transform: d.transform.toArray(), id: d.id }))
        room.windows.forEach((w: ArchitecturalElement) => flattenedData.windows.push({ ...w, transform: w.transform.toArray(), id: w.id }))
        room.openings.forEach((o: ArchitecturalElement) => flattenedData.openings.push({ ...o, transform: o.transform.toArray(), id: o.id }))
        room.furniture.forEach((f: ArchitecturalElement) => flattenedData.objects.push({ ...f, transform: f.transform.toArray(), id: f.id }))

        // Add room itself for drawing its polygon and label
        flattenedData.rooms.push({
          id: room.id,
          name: room.name,
          status: room.status,
          polygon: room.displayPolygon.map((p: THREE.Vector2) => ({ x: p.x, y: p.y })), // Convert Vector2 to {x,y} for Konva
          center: room.getCenter() // Convert Vector2 to {x,y}
        })
      }
    })

    return flattenedData
  }
}