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
  private transformer: Konva.Transformer | null = null
  private selectedId: string | null = null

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
    
    // Clear transformer before clearing furniture (will be recreated if selected)
    this.destroyTransformer()
    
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
    
    // Recreate transformer if furniture was selected before redraw
    if (this.selectedId) {
      this.updateTransformer(this.selectedId)
    }
    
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

    // Store initial position from data (similar to how room uses roomData.transform)
    const initialX = furnitureData.x || 0
    const initialY = furnitureData.y || 0
    // Convert to Konva coordinates (divide by scale, flip Y)
    const initialKonvaX = initialX / 100
    const initialKonvaY = -initialY / 100

    // Set common attributes - same as room (no dragDistance, use Konva default ~3px)
    group.setAttrs({
      id: itemId,
      listening: true,
      draggable: true
    })

    // Track drag start - similar to room logic
    group.on('dragstart', (e) => {
      e.cancelBubble = true
    })

    // Add click handler - use unified furniture-selected event for all types
    group.on('click', (e) => {
      e.evt.stopPropagation()
      
      // Update transformer when furniture is selected
      if (itemId) {
        this.updateTransformer(itemId)
      }
      
      // Emit unified furniture-selected event with type in payload
      this.eventBus.emit('furniture-selected', {
        id: itemId,
        type: itemType
      })
    })

    // Add dragend handler - use unified furniture-dragged event for all types
    // Same logic as room: calculate delta and check if moved
    group.on('dragend', (e) => {
      e.cancelBubble = true
      
      const finalPos = group.position()
      
      // Calculate delta (change from initial position) - same as room logic
      const delta = {
        x: finalPos.x - initialKonvaX,
        y: finalPos.y - initialKonvaY
      }

      // Only emit if drag actually occurred (same check as room)
      if (Math.abs(delta.x) < 0.01 && Math.abs(delta.y) < 0.01) {
        return // No drag occurred, just a click
      }

      // Convert to model coordinates (same as room)
      const newX = finalPos.x * 100
      const newY = -finalPos.y * 100
      
      // Emit unified furniture-dragged event for all furniture types
      this.eventBus.emit('furniture-dragged', {
        id: itemId,
        x: newX,
        y: newY
      })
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

  /**
   * Update transformer - add selection box when furniture is selected
   * Similar to room transformer logic
   * For doors: only show bottom-left and bottom-right anchors
   */
  private updateTransformer(furnitureId: string | null): void {
    this.destroyTransformer()
    
    if (furnitureId) {
      this.selectedId = furnitureId
      const furnitureGroup = this.konvaGroup.findOne(`#${furnitureId}`) as Konva.Group
      
      if (furnitureGroup) {
        // Check if this is a door by checking the group name
        const groupName = furnitureGroup.name() || ''
        const isDoor = groupName.includes('door') && groupName.endsWith('-group')
        
        // Configure transformer based on furniture type
        const transformerConfig: any = {
          nodes: [furnitureGroup],
          keepRatio: false,
          borderDash: [3, 3],
          rotateEnabled: false,
          centeredScaling: false,
        }
        
        // For doors: only enable bottom-left and bottom-right anchors
        if (isDoor) {
          transformerConfig.enabledAnchors = ['bottom-left', 'bottom-right']
        }
        
        this.transformer = new Konva.Transformer(transformerConfig)
        
        this.konvaGroup.getLayer()?.add(this.transformer)
        this.konvaGroup.getLayer()?.batchDraw()
      }
    } else {
      this.selectedId = null
    }
  }

  /**
   * Destroy transformer
   */
  private destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy()
      this.transformer = null
    }
  }

  /**
   * Clear selection - called when furniture is deselected
   */
  public clearSelection(): void {
    this.updateTransformer(null)
  }
}