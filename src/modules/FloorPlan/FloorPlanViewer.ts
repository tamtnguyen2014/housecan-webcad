import Konva from 'konva'
import * as THREE from 'three'
import { EventManager } from './core/EventManager'
import { Stage } from './core/Stage'
import { GridHelper } from './helpers/GridHelper'
import { WallRenderer } from './rendering/WallRenderer'
import { MathUtils } from './utils/MathUtils'
import { DoorRenderer } from './rendering/DoorRenderer'
import { WindowRenderer } from './rendering/WindowRenderer'
import { OpeningRenderer } from './rendering/OpeningRenderer'
import { FurnitureRenderer } from './rendering/FurnitureRenderer'
import { AIDetectRenderer } from './rendering/AIDetectRenderer'
import { TransformerManager } from './controls/TransformerManager'
import { DimensionHelper } from './helpers/DimensionHelper'
import { ViewerConfig } from './constants/ViewerConfig'
import { EventBus } from './core/EventBus'
import { RoomRenderer } from './rendering/RoomRenderer'
import { IdentifyOuterWallsHelper } from './helpers/IdentifyOuterWallsHelper'

const METERS_TO_PIXELS = 100

interface Point {
  x: number
  y: number
}

interface RoomData {
  id: string
  name: string
  polygon: Point[]
  center: Point
  status?: 'cancelled' | 'active'
}

interface FloorData {
  transform: number[]
  [key: string]: unknown
}

interface RawWall {
  id: string
  transform: unknown
  dimensions: number[]
  [key: string]: unknown
}

interface RawDoor {
  transform: unknown
  dimensions: number[]
  [key: string]: unknown
}

interface RawWindow {
  transform: unknown
  dimensions: number[]
  [key: string]: unknown
}

interface RawOpening {
  transform: unknown
  dimensions: number[]
  [key: string]: unknown
}

interface RawFurniture {
  transform: unknown
  dimensions: number[]
  category?: Record<string, unknown>
  [key: string]: unknown
}

interface AIDetectItem {
  x: number
  z: number
  label?: string
}

interface FloorPlanData {
  rooms: RoomData[]
  walls?: RawWall[]
  doors?: RawDoor[]
  windows?: RawWindow[]
  openings?: RawOpening[]
  objects?: RawFurniture[]
  floors?: FloorData[]
  [key: string]: unknown
}

interface Groups {
  rooms: Konva.Group
  walls: Konva.Group
  doors: Konva.Group
  windows: Konva.Group
  openings: Konva.Group
  furniture: Konva.Group
  dimension: Konva.Group
  AIDetect: Konva.Group
}

interface StageConfig {
  width: number
  height: number
  draggable: boolean
}

export class FloorPlanViewer {
  private eventBus: EventBus
  private container: HTMLElement
  private stage: Konva.Stage | null
  private data: FloorPlanData | null
  private dataAIDetect: AIDetectItem[] | null
  private doorRenderer: DoorRenderer | null
  private gridHelper: GridHelper | null
  private floorPlanGroup: Konva.Group | null
  private aiDetectGroup: Konva.Group | null
  private groups: Groups
  private wallRenderer: WallRenderer | null
  private roomRenderer: RoomRenderer | null
  private windowRenderer: WindowRenderer | null
  private openingRenderer: OpeningRenderer | null
  private furnitureRenderer: FurnitureRenderer | null
  private aiDetectRenderer: AIDetectRenderer | null
  private dimensionHelper: DimensionHelper | null
  private transformerManager: TransformerManager | null
  private identifyOuterWallsHelper: IdentifyOuterWallsHelper | null
  private eventManager: EventManager | null
  private globalRotation: number | null
  private currentScale: number
  private scale: number
  private mainLayer: Konva.Layer | null

  constructor(container: HTMLElement) {
    this.eventBus = EventBus.getInstance()
    this.container = container
    this.stage = null
    this.data = null
    this.dataAIDetect = null
    this.doorRenderer = null
    this.gridHelper = null
    this.floorPlanGroup = null
    this.aiDetectGroup = null
    this.groups = {} as Groups
    this.wallRenderer = null
    this.roomRenderer = null
    this.windowRenderer = null
    this.openingRenderer = null
    this.furnitureRenderer = null
    this.aiDetectRenderer = null
    this.dimensionHelper = null
    this.transformerManager = null
    this.identifyOuterWallsHelper = null
    this.eventManager = null
    this.globalRotation = null
    this.currentScale = 1
    this.scale = METERS_TO_PIXELS
    this.mainLayer = null

    this.init()
    this.addStageClickListener()
  }

  private init(): void {
    const stageConfig: StageConfig = {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      draggable: true,
    }

    const stage = new Stage(this.container.id, stageConfig)
    this.stage = stage.getStage()
    this.gridHelper = new GridHelper(this.stage)
    this.eventManager = new EventManager(this.stage)
    this.mainLayer = new Konva.Layer({ name: 'mainLayer' })
    this.stage.add(this.mainLayer)

    this.floorPlanGroup = new Konva.Group({
      name: 'floorPlanGroup',
      scaleX: this.scale,
      scaleY: -this.scale,
    })

    this.aiDetectGroup = new Konva.Group({ name: 'aiDetectGroup' })

    // Create sub-groups
    this.groups = {
      rooms: new Konva.Group({ name: 'roomsGroup', listening: true }),
      walls: new Konva.Group({ name: 'wallsGroup' }),
      doors: new Konva.Group({ name: 'doorsGroup' }),
      windows: new Konva.Group({ name: 'windowsGroup' }),
      openings: new Konva.Group({ name: 'openingsGroup' }),
      furniture: new Konva.Group({ name: 'furnitureGroup' }),
      dimension: new Konva.Group({ name: 'dimensionGroup' }),
      AIDetect: new Konva.Group({ name: 'AIDetectGroup' }),
    }

    // Add all sub-groups to the main floor plan group
    this.floorPlanGroup.add(this.groups.rooms)
    this.floorPlanGroup.add(this.groups.walls)
    this.floorPlanGroup.add(this.groups.doors)
    this.floorPlanGroup.add(this.groups.windows)
    this.floorPlanGroup.add(this.groups.openings)
    this.floorPlanGroup.add(this.groups.furniture)
    this.aiDetectGroup.add(this.groups.AIDetect)

    // Dimension group được thêm vào mainLayer (không bị scaleY = -1)
    this.mainLayer.add(this.groups.dimension)
    this.mainLayer.add(this.floorPlanGroup)
    this.mainLayer.add(this.aiDetectGroup)

    // Khởi tạo DimensionHelper với floorPlanGroup reference
    this.dimensionHelper = new DimensionHelper(this.stage, this.groups.dimension)
    this.dimensionHelper.setScale(this.scale)
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup

    this.setupWheelEvent()
    this.setupTransformEvent()
  }

  private setupWheelEvent(): void {
    this.stage?.on('wheel', (e) => {
      e.evt.preventDefault()
      const oldScale = this.stage!.scaleX()
      const pointer = this.stage!.getPointerPosition()

      if (!pointer) return

      const mousePointTo = {
        x: (pointer.x - this.stage!.x()) / oldScale,
        y: (pointer.y - this.stage!.y()) / oldScale,
      }

      const newScale = e.evt.deltaY > 0 ? oldScale * 1.05 : oldScale / 1.05
      this.currentScale = newScale
      this.stage!.scale({ x: newScale, y: newScale })

      const newPos = {
        x: pointer.x - mousePointTo.x * newScale,
        y: pointer.y - mousePointTo.y * newScale,
      }
      this.stage!.position(newPos)
      this.stage!.batchDraw()

      // Update dimension scale immediately after zoom
      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(newScale)
      }
    })
  }

  private setupTransformEvent(): void {
    this.stage?.on('transformend', () => {
      this.currentScale = this.stage!.scaleX()
      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(this.currentScale)
      }
    })
  }

  loadData(flattenedData: FloorPlanData): void {
    this.data = flattenedData
  }

  loadDataAIDetect(data: AIDetectItem[]): void {
    this.dataAIDetect = data
  }

  updateData(newData: FloorPlanData): void {
    // Clear all existing shapes from their groups
    Object.values(this.groups).forEach(group => group.destroyChildren())

    // Reset renderers if they were initialized
    this.wallRenderer = null
    this.doorRenderer = null
    this.windowRenderer = null
    this.openingRenderer = null
    this.furnitureRenderer = null
    this.roomRenderer = null
    this.aiDetectRenderer = null

    // Load the new data
    this.loadData(newData)
    // Re-render everything
    this.render(true)
    console.log('FloorPlanViewer: Data updated and re-rendered.')
  }

  private addStageClickListener(): void {
    this.stage?.on('click', (e) => {
      if (e.target === this.stage) {
        console.log('Empty stage area clicked, clearing selection.')
        this.roomRenderer?.clearSelection()
      }
    })
  }

  render(isUpdate: boolean = false): void {
    if (!this.data) {
      console.warn('No data loaded for rendering.')
      return
    }

    this.handleAlignmentFromFloors(this.data)
    this.roomRenderer = new RoomRenderer(this.data.rooms, this.groups.rooms, this.eventBus, this.scale)
    this.roomRenderer.drawRooms()

    // Other renderers are commented out in original code
    // Uncomment and add type checking as needed:
    
    // if (this.data.walls) {
    //   this.wallRenderer = new WallRenderer(this.data.walls, this.groups.walls, this.stage!)
    //   this.wallRenderer.setShowNodes(true)
    //   this.data.walls.forEach((wall, index) => {
    //     this.wallRenderer!.addWall(wall, index)
    //   })
    //   this.wallRenderer.drawWallNetwork()
    // }

    if (!isUpdate) {
      this.fitToScreen()
    } else {
      this.stage?.batchDraw()
    }

    this.transformerManager = new TransformerManager(this.stage!, this.mainLayer!)
    this.identifyOuterWallsHelper = new IdentifyOuterWallsHelper(this.stage!)
    this.setupDimensionHelper()

    this.eventBus.on('node-move', () => {
      this.dimensionHelper?.updateDimensions()
    })

    this.eventBus.on('element-dragged', (event: { elementId: string; delta: Point }) => {
      console.log(`Element ${event.elementId} dragged by (${event.delta.x}, ${event.delta.y})`)
    })
  }

  private setupDimensionHelper(): void {
    if (!this.dimensionHelper) return

    this.dimensionHelper.wallGroup = this.groups.walls
    this.dimensionHelper.furnitureGroup = this.groups.furniture
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup!
    this.dimensionHelper.roomGroup = this.groups.rooms

    if (this.wallRenderer) {
      this.dimensionHelper.setWallRenderer(this.wallRenderer)
      this.wallRenderer.setWallSelectCallback((wallId: string) => {
        this.createWallDimensions(wallId)
      })
    }
    this.setupDimensionUpdateListeners()
  }

  private setupDimensionUpdateListeners(): void {
    this.stage?.on('transformend', () => {
      if (this.dimensionHelper?.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper?.updateDimensions()
        }, 100)
      }
    })

    this.stage?.on('dragend', () => {
      if (this.dimensionHelper?.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper?.updateDimensions()
        }, 100)
      }
    })

    if (this.wallRenderer) {
      this.stage?.on('wallsUpdated', () => {
        if (this.dimensionHelper?.getVisibility()) {
          setTimeout(() => {
            this.dimensionHelper?.updateDimensions()
          }, 100)
        }
      })
    }
  }

  private handleAlignmentFromFloors(data: FloorPlanData): void {
    if (data?.floors && data.floors[0]) {
      const floor = data.floors[0]
      const rotation = MathUtils.getRotationFromMatrix(floor.transform)
      this.globalRotation = rotation
    } else {
      this.globalRotation = 0
    }
  }

  fitToScreen(): void {
    if (!this.floorPlanGroup || !this.stage) return

    setTimeout(() => {
      const bbox = this.floorPlanGroup!.getClientRect()
      if (bbox.width === 0 || bbox.height === 0) {
        console.warn('FloorPlanViewer: Bounding box has zero width or height, cannot fit to screen.')
        return
      }

      const containerWidth = this.stage!.width()
      const containerHeight = this.stage!.height()

      const padding = 100
      const scaleX = containerWidth / (bbox.width + padding)
      const scaleY = containerHeight / (bbox.height + padding)
      const scale = Math.min(scaleX, scaleY, 1.8)

      this.stage!.scale({ x: scale, y: scale })
      this.currentScale = scale

      const centerX = (containerWidth - bbox.width * scale) / 2 - bbox.x * scale
      const centerY = (containerHeight - bbox.height * scale) / 2 - bbox.y * scale

      this.stage!.position({ x: centerX, y: centerY })
      this.stage!.batchDraw()
      this.gridHelper?.drawGrid()

      if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
        this.dimensionHelper.updateDimensionScale(scale)
      }
    }, 50)
  }

  newMatrix(matrixArray: number[]): number[] {
    const originalMatrix = new THREE.Matrix4().fromArray(matrixArray)
    const rotationMatrix = new THREE.Matrix4()
    
    if (this.globalRotation !== null) {
      const angleInRadians = THREE.MathUtils.degToRad(this.globalRotation)
      rotationMatrix.makeRotationZ(angleInRadians)
    }

    const newMatrix = new THREE.Matrix4()
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix)
    return newMatrix.toArray()
  }

  drawWallChangeStatus(): void {
    this.wallRenderer?.setCreateWallChangeStatus()
  }

  // Dimension methods
  toggleDimensions(): void {
    this.dimensionHelper?.toggle()
  }

  showDimensions(): void {
    this.dimensionHelper?.show()
  }

  hideDimensions(): void {
    this.dimensionHelper?.hide()
  }

  getDimensionHelper(): DimensionHelper | null {
    return this.dimensionHelper
  }

  setDimensionColors(lineColor: string, textColor: string): void {
    this.dimensionHelper?.setColors(lineColor, textColor)
  }

  setDimensionFontSize(fontSize: number): void {
    this.dimensionHelper?.setFontSize(fontSize)
  }

  setDimensionOffset(distance: number): void {
    this.dimensionHelper?.setOffsetDistance(distance)
  }

  setGlobalDimensionOffset(distance: number): void {
    this.dimensionHelper?.setGlobalOffsetDistance(distance)
  }

  refreshDimensions(): void {
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensions()
    }
  }

  createWallDimensions(wallId: string): void {
    this.dimensionHelper?.createSelectedWallDimensions(wallId)
  }

  clearWallDimensions(): void {
    this.dimensionHelper?.clearSelectedWallDimensions()
  }

  destroy(): void {
    this.dimensionHelper?.hideDimensions()
    this.stage?.destroy()
  }
}