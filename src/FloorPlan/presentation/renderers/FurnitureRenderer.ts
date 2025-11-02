import Konva from 'konva'
import { ViewerConfig } from '../../constants/ViewerConfig'
import { MathUtils } from '../../utils/MathUtils'
import { EventBus } from '../../core/EventBus'
import { createBimGroup, createPillarGroup, createWallGroup, createGroup, createDoorGroup } from '../drawing/DrawingHelper'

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
   * Draw a single Stair
   */
  private drawStair(stair: StairData): void {
    // Get image path from stair data or use default
    const imagePath = (stair as any).imagePath || this.defaultImagePath    
    const stairGroup = createGroup({
      x: stair.x || 0,
      y: stair.y || 0,
      type: 'stair',
      imagePath,
      scale: this.scale,
      identifier: stair.identifier,
      width: 0, // Not used for stair
      height: 0 // Not used for stair
    })

    stairGroup.setAttrs({
      id: stair.identifier || stair.id,
      listening: true,
      draggable: true
    })

    // Add event handlers
    stairGroup.on('click', (e) => {
      e.evt.stopPropagation()
      this.eventBus.emit('stair-selected', stair.identifier || stair.id)
    })

    stairGroup.on('dragend', () => {
      const newX = stairGroup.x() * 100
      const newY = -stairGroup.y() * 100
      this.eventBus.emit('stair-dragged', {
        id: stair.identifier || stair.id,
        x: newX,
        y: newY
      })
    })

    this.konvaGroup.add(stairGroup)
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
    const existingDoors = this.konvaGroup.find('.door-group')
    existingBims.forEach(node => node.destroy())
    existingPillars.forEach(node => node.destroy())
    existingStairs.forEach(node => node.destroy())
    existingWalls.forEach(node => node.destroy())
    existingDoors.forEach(node => node.destroy())

    // Draw all furniture (stairs, bims, pillars, walls, doors)
    this.furniture.forEach((item) => {
      if (item.type === 'stair') {
        this.drawStair(item as StairData)
      } else if (item.type === 'bim') {
        this.drawBim(item)
      } else if (item.type === 'pillar') {
        this.drawPillar(item)
      } else if (item.type === 'wall') {
        console.log('🧱 [WALL RENDER] Calling drawWall for item:', item)
        this.drawWall(item)
      } else if (item.type === 'door') {
        this.drawDoor(item)
      }
    })
    console.log('🛋️ [DRAWALL] konvaGroup:', this.konvaGroup)
    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw()
  }

  /**
   * Draw a single BIM
   */
  private drawBim(bim: FurnitureData): void {
    const bimGroup = createBimGroup({
      x: bim.x || 0,
      y: bim.y || 0,
      width: bim.width || 200,
      height: bim.height || 40,
      scale: this.scale
    })

    bimGroup.setAttrs({
      id: bim.identifier || bim.id,
      listening: true,
      draggable: true
    })

    // Add event handlers
    bimGroup.on('click', (e) => {
      e.evt.stopPropagation()
      this.eventBus.emit('bim-selected', bim.identifier || bim.id)
    })

    bimGroup.on('dragend', () => {
      const newX = bimGroup.x() * 100
      const newY = -bimGroup.y() * 100
      this.eventBus.emit('equipment-dragged', {
        id: bim.identifier || bim.id,
        x: newX,
        y: newY
      })
    })

    this.konvaGroup.add(bimGroup)
  }

  /**
   * Draw a single Pillar
   */
  private drawPillar(pillar: FurnitureData): void {
    const pillarGroup = createPillarGroup({
      x: pillar.x || 0,
      y: pillar.y || 0,
      size: pillar.size || 50,
      scale: this.scale
    })

    pillarGroup.setAttrs({
      id: pillar.identifier || pillar.id,
      listening: true,
      draggable: true
    })

    // Add event handlers
    pillarGroup.on('click', (e) => {
      e.evt.stopPropagation()
      this.eventBus.emit('pillar-selected', pillar.identifier || pillar.id)
    })

    pillarGroup.on('dragend', () => {
      const newX = pillarGroup.x() * 100
      const newY = -pillarGroup.y() * 100
      this.eventBus.emit('equipment-dragged', {
        id: pillar.identifier || pillar.id,
        x: newX,
        y: newY
      })
    })

    this.konvaGroup.add(pillarGroup)
  }

  /**
   * Draw a single Wall
   */
  private drawWall(wall: FurnitureData): void {
    console.log('🧱 [WALL RENDER] drawWall called with wall data:', wall)
    
    // Extract width and thickness from dimensions or use defaults
    const width = wall.width || 400
    const thickness = wall.height || 10  // Using height as thickness
    
    console.log('🧱 [WALL RENDER] Creating wall group with:', {
      x: wall.x || 0,
      y: wall.y || 0,
      width,
      thickness,
      scale: this.scale
    })
    
    const wallGroup = createWallGroup({
      x: wall.x || 0,
      y: wall.y || 0,
      width,
      thickness,
      scale: this.scale
    })

    console.log('🧱 [WALL RENDER] Wall group created:', wallGroup.getClassName(), wallGroup.id())

    wallGroup.setAttrs({
      id: wall.identifier || wall.id,
      listening: true,
      draggable: true
    })

    // Add event handlers
    wallGroup.on('click', (e) => {
      e.evt.stopPropagation()
      this.eventBus.emit('wall-selected', wall.identifier || wall.id)
    })

    wallGroup.on('dragend', () => {
      const newX = wallGroup.x() * 100
      const newY = -wallGroup.y() * 100
      this.eventBus.emit('equipment-dragged', {
        id: wall.identifier || wall.id,
        x: newX,
        y: newY
      })
    })

    this.konvaGroup.add(wallGroup)
    console.log('🧱 [WALL RENDER] Wall group added to konvaGroup. Children count:', this.konvaGroup.children.length)
  }

  /**
   * Draw a single Door
   */
  private drawDoor(door: FurnitureData): void {
    const width = door.width || 50
    const height = door.height || 10
    const doorType = (door as any).doorType || 'door_western_single_hinged'
    
    const doorGroup = createDoorGroup({
      x: door.x || 0,
      y: door.y || 0,
      width,
      height,
      type: doorType,
      scale: this.scale
    })

    doorGroup.setAttrs({
      id: door.identifier || door.id,
      listening: true,
      draggable: true
    })

    // Add event handlers
    doorGroup.on('click', (e) => {
      e.evt.stopPropagation()
      this.eventBus.emit('door-selected', door.identifier || door.id)
    })

    doorGroup.on('dragend', () => {
      const newX = doorGroup.x() * 100
      const newY = -doorGroup.y() * 100
      this.eventBus.emit('door-dragged', {
        id: door.identifier || door.id,
        x: newX,
        y: newY
      })
    })

    this.konvaGroup.add(doorGroup)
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