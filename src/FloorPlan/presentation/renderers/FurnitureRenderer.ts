import Konva from 'konva'
import { ViewerConfig } from '../../constants/ViewerConfig'
import { MathUtils } from '../../utils/MathUtils'
import { EventBus } from '../../core/EventBus'
import { createGroup, createDoorGroup } from '../drawing/DrawingHelper'

interface StairData {
  id?: string
  identifier: string
  name: string
  type: string
  width?: number
  height?: number
  x: number
  y: number
  transform?: number[]
}

interface FurnitureData {
  id?: string
  identifier: string
  name: string
  type: string
  width?: number
  height?: number
  size?: number
  x: number
  y: number
  transform?: number[]
  [key: string]: any
}

export class FurnitureRenderer {
  private konvaGroup: Konva.Group
  private eventBus: EventBus
  private scale: number
  private furniture: FurnitureData[] = [] // All furniture including stairs, bims, pillars
  private defaultImagePath: string | null = null

  constructor(group: Konva.Group, eventBus: EventBus, scale: number, imagePath?: string) {
    this.konvaGroup = group
    this.eventBus = eventBus
    this.scale = scale
    this.defaultImagePath = imagePath || null
  }

  /**
   * Update all furniture data (stairs, bims, pillars)
   */
  updateFurniture(furniture: FurnitureData[]): void {
    this.furniture = furniture
  }
  /**
   * Draw all furniture (stairs, bims, pillars)
   */
  drawAll(): void {
    // console.log('🛋️ [DRAWALL] furniture count:', this.furniture.length, 'items:', this.furniture.map(f => ({ type: f.type, id: f.identifier })))
    
    // Clear existing furniture
    const existingBims = this.konvaGroup.find('.bim-group')
    const existingPillars = this.konvaGroup.find('.pillar-group')
    const existingStairs = this.konvaGroup.find('.stair-group')
    const existingWalls = this.konvaGroup.find('.wall-group')
    // Door groups have name like "door_western_single_hinged-group", so find all groups with name containing "door" and ending with "-group"
    const existingDoors = this.konvaGroup.find((node: Konva.Node) => {
      const name = node.name()
      return name && name.includes('door') && name.endsWith('-group')
    })
    existingBims.forEach(node => node.destroy())
    existingPillars.forEach(node => node.destroy())
    existingStairs.forEach(node => node.destroy())
    existingWalls.forEach(node => node.destroy())
    existingDoors.forEach((node: Konva.Node) => node.destroy())

    // Draw all furniture (stairs, bims, pillars, walls, doors)
    this.furniture.forEach((item) => {
      // Use unified function for all furniture types
      this.drawFurnitureItem(item)
    })
    console.log('🛋️ [DRAWALL] konvaGroup:', this.konvaGroup)
    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw()
  }

  /**
   * Draw a single furniture item (stair, bim, pillar, wall)
   * Determines which group to create based on furnitureData.type
   */
  private drawFurnitureItem(furnitureData: FurnitureData | StairData): void {
    const itemId = furnitureData.identifier || furnitureData.id
    const itemType = furnitureData.type

    // Create group based on type
    let group: Konva.Group

    switch (itemType) {
      case 'stair': {
        const stairData = furnitureData as StairData
        const imagePath = (stairData as any).imagePath || this.defaultImagePath
        group = createGroup({
          x: stairData.x || 0,
          y: stairData.y || 0,
          type: 'stair',
          imagePath,
          scale: this.scale,
          identifier: stairData.identifier,
          width: 0, // Not used for stair
          height: 0 // Not used for stair
        })
        break
      }

      case 'bim': {
        group = createGroup({
          x: furnitureData.x || 0,
          y: furnitureData.y || 0,
          type: 'bim',
          width: furnitureData.width || 200,
          height: furnitureData.height || 40,
          scale: this.scale
        })
        break
      }

      case 'pillar': {
        const pillarData = furnitureData as FurnitureData
        const size = pillarData.size || 50
        group = createGroup({
          x: pillarData.x || 0,
          y: pillarData.y || 0,
          type: 'pillar',
          size,
          width: size, // For createGroup compatibility
          height: size, // For createGroup compatibility
          scale: this.scale
        })
        break
      }

      case 'wall': {
        const width = furnitureData.width || 400
        const thickness = furnitureData.height || 10 // Using height as thickness
        group = createGroup({
          x: furnitureData.x || 0,
          y: furnitureData.y || 0,
          type: 'wall',
          width,
          thickness,
          height: thickness, // For createGroup compatibility
          scale: this.scale
        })
        break
      }

      case 'door': {
        const doorData = furnitureData as FurnitureData
        const width = doorData.width || 50
        const height = doorData.height || 10
        const doorType = (doorData as any).doorType || 'door_western_single_hinged'
        group = createDoorGroup({
          x: doorData.x || 0,
          y: doorData.y || 0,
          width,
          height,
          type: doorType,
          scale: this.scale
        })
        break
      }

      default:
        console.warn(`Unknown furniture type: ${itemType}`)
        return
    }

    // Set common attributes
    group.setAttrs({
      id: itemId,
      listening: true,
      draggable: true
    })

    // Add click handler
    group.on('click', (e) => {
      e.evt.stopPropagation()
      
      // Emit different events based on type
      if (itemType === 'stair') {
        this.eventBus.emit('stair-selected', itemId)
      } else if (itemType === 'bim') {
        this.eventBus.emit('bim-selected', itemId)
      } else if (itemType === 'pillar') {
        this.eventBus.emit('pillar-selected', itemId)
      } else if (itemType === 'wall') {
        this.eventBus.emit('wall-selected', itemId)
      } else if (itemType === 'door') {
        this.eventBus.emit('door-selected', itemId)
      }
    })

    // Add dragend handler
    group.on('dragend', () => {
      const newX = group.x() * 100
      const newY = -group.y() * 100
      
      // Emit different events based on type
      if (itemType === 'stair') {
        this.eventBus.emit('stair-dragged', {
          id: itemId,
          x: newX,
          y: newY
        })
      } else if (itemType === 'door') {
        this.eventBus.emit('door-dragged', {
          id: itemId,
          x: newX,
          y: newY
        })
      } else {
        // All equipment types (bim, pillar, wall) use equipment-dragged
        this.eventBus.emit('equipment-dragged', {
          id: itemId,
          x: newX,
          y: newY
        })
      }
    })

    this.konvaGroup.add(group)
  }


  /**
   * Get stair group
   */
  getGroup(): Konva.Group {
    return this.konvaGroup
  }

  /**
   * Set image path for stairs
   */
  public setImagePath(path: string): void {
    this.defaultImagePath = path
  }

  /**
   * Get image path
   */
  public getImagePath(): string | null {
    return this.defaultImagePath
  }
}