import Konva from 'konva'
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
import * as THREE from 'three'
import { IdentifyOuterWallsHelper } from './helpers/IdentifyOuterWallsHelper'

export class FloorPlanViewer {
  constructor(container) {
    this.eventBus = EventBus.getInstance()
    this.container = container
    this.stage = null
    this.data = null
    this.dataAIDetect = null
    this.gridHelper = null
    this.floorPlanGroup = null
    this.groups = {}
    this.wallRenderer = null
    this.dimensionHelper = null
    this.transformerManager = null
    this.globalRotation = null
    // layers
    this.mainLayer = null

    // Khởi tạo
    this.init()
  }

  init() {
    const stage = new Stage(this.container, {
      width: this.container.clientWidth,
      height: this.container.clientHeight,
      draggable: true,
    })
    this.stage = stage.getStage()

    // Khởi tạo grid helper
    this.gridHelper = new GridHelper(this.stage)

    // Khởi tạo event manager
    this.eventManager = new EventManager(this.stage)

    // Khởi tạo các layers
    this.mainLayer = new Konva.Layer({ name: 'mainLayer' }) // Layer chính chứa sơ đồ
    this.stage.add(this.mainLayer)

    // Khởi tạo floor plan group
    this.floorPlanGroup = new Konva.Group({
      name: 'floorPlanGroup',
    })
    this.floorPlanGroup = new Konva.Group({
      name: 'floorPlanGroup',
      scaleY: -1,
    })
    this.aiDetectGroup = new Konva.Group({
      name: 'aiDetectGroup',
    })

    // Create sub-groups
    this.groups.walls = new Konva.Group({ name: 'wallsGroup' })
    this.groups.doors = new Konva.Group({ name: 'doorsGroup' })
    this.groups.windows = new Konva.Group({ name: 'windowsGroup' })
    this.groups.openings = new Konva.Group({ name: 'openingsGroup' })
    this.groups.furniture = new Konva.Group({ name: 'furnitureGroup' })
    this.groups.dimension = new Konva.Group({ name: 'dimensionGroup' })
    this.groups.AIDetect = new Konva.Group({ name: 'AIDetectGroup' })

    // Add all sub-groups to the main floor plan group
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
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup
  }

  loadData(data) {
    this.data = data
  }

  loadDataAIDetect(data) {
    this.dataAIDetect = data
  }

  render() {
    this.handleAlignment(this.data)
    const parsedData = this.parseData(this.data)

    // =========================== START: Wall Renderer =========================
    this.wallRenderer = new WallRenderer(parsedData.walls, this.groups.walls, this.stage)
    this.wallRenderer.setShowNodes(true)

    parsedData.walls.forEach((wall, index) => {
      this.wallRenderer.addWall(wall, index)
    })

    this.wallRenderer.drawWallNetwork()
    // =========================== END: Wall Renderer ===========================

    // =========================== START: Door Renderer =========================
    const doorRenderer = new DoorRenderer(parsedData.doors, this.groups.doors)

    parsedData.doors.forEach((door, index) => {
      doorRenderer.addDoor(door, index)
    })

    doorRenderer.drawDoors()
    // =========================== END: Door Renderer ===========================

    // =========================== START: Window Renderer =========================
    const windowRenderer = new WindowRenderer(parsedData.windows, this.groups.windows)

    parsedData.windows.forEach((window, index) => {
      windowRenderer.addWindow(window, index)
    })

    windowRenderer.drawWindows()
    // =========================== END: Window Renderer ===========================

    // =========================== START: Opening Renderer =========================
    const openingRenderer = new OpeningRenderer(parsedData.openings, this.groups.openings)

    parsedData.openings.forEach((opening, index) => {
      openingRenderer.addOpening(opening, index)
    })

    openingRenderer.drawOpenings()
    // =========================== END: Opening Renderer ===========================

    // =========================== START: Furniture Renderer =========================
    const furnitureRenderer = new FurnitureRenderer(parsedData.objects, this.groups.furniture)
    furnitureRenderer.drawFurniture(parsedData.objects)
    // =========================== END: Furniture Renderer ===========================

    // =========================== START: AIDetect Renderer =========================
    // new AIDetectRenderer(this.dataAIDetect, this.groups.AIDetect)
    // console.log('this.globalRotation: ', this.globalRotation)
    // console.log('this.globalRotation: ', this.globalRotation)
    // this.groups.AIDetect.rotation(-this.globalRotation)
    // =========================== END: AIDetect Renderer ===========================

    this.fitToScreen()

    // =========================== ADD Transform Event =========================
    this.transformerManager = new TransformerManager(this.stage, this.mainLayer)
    // =========================== ADD Transform Event =========================
    this.identifyOuterWallsHelper = new IdentifyOuterWallsHelper(this.stage)
    // Setup dimension helper after all elements are rendered
    this.setupDimensionHelper()

    this.eventBus.on('node-move', (data) => {
      this.dimensionHelper.updateDimensions()
    })
  }

  /**
   * Setup DimensionHelper với các group được tạo
   */
  setupDimensionHelper() {
    // Update dimension helper với groups đã được tạo
    this.dimensionHelper.wallGroup = this.groups.walls
    this.dimensionHelper.furnitureGroup = this.groups.furniture
    this.dimensionHelper.floorPlanGroup = this.floorPlanGroup

    // Kết nối WallRenderer với DimensionHelper để lấy nodes và walls
    if (this.wallRenderer) {
      this.dimensionHelper.setWallRenderer(this.wallRenderer)

      // Kết nối callback khi wall được chọn
      this.wallRenderer.setWallSelectCallback((wallId) => {
        this.createWallDimensions(wallId)
      })
    }

    // Setup event listeners cho automatic update
    this.setupDimensionUpdateListeners()
  }

  /**
   * Setup các event listeners để tự động cập nhật dimension
   */
  setupDimensionUpdateListeners() {
    // Lắng nghe sự kiện transformer để cập nhật dimension
    this.stage.on('transformend', () => {
      if (this.dimensionHelper.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper.updateDimensions()
        }, 100)
      }
    })

    // Lắng nghe sự kiện drag để cập nhật dimension
    this.stage.on('dragend', () => {
      if (this.dimensionHelper.getVisibility()) {
        setTimeout(() => {
          this.dimensionHelper.updateDimensions()
        }, 100)
      }
    })

    // Lắng nghe sự kiện node move từ wall renderer
    if (this.wallRenderer) {
      // Custom event cho wall changes
      this.stage.on('wallsUpdated', () => {
        if (this.dimensionHelper.getVisibility()) {
          setTimeout(() => {
            this.dimensionHelper.updateDimensions()
          }, 100)
        }
      })
    }
  }

  parseData(jsonData) {
    const parsedData = {
      walls: [],
      doors: [],
      windows: [],
      objects: [],
      openings: [],
    }
    const TYPE = 'GLOBAL'
    const ids = []
    const index = 1
    jsonData.walls.forEach((wallItem, wallIndex) => {
      console.log('wallItem: ', wallItem)
      if (ids.includes(wallItem.identifier)) {
        console.log('wallItem.identifier: ', wallItem.identifier)
      }
      ids.push(wallItem.identifier)

      const wallId = `WALL-${wallIndex + 1}-${index}`
      wallItem.id = wallId
      wallItem.transform = this.newMatrix(wallItem.transform)
      parsedData.walls.push(wallItem)
    })
    jsonData.doors.forEach((doorItem, doorIndex) => {
      const doorId = `DOOR-${doorIndex + 1}-${index}`
      doorItem.id = doorId
      doorItem.transform = this.newMatrix(doorItem.transform)
      parsedData.doors.push(doorItem)
    })
    jsonData.windows.forEach((windowItem, windowIndex) => {
      const windowId = `WINDOW-${windowIndex + 1}-${index}`
      windowItem.id = windowId
      windowItem.transform = this.newMatrix(windowItem.transform)
      parsedData.windows.push(windowItem)
    })
    jsonData.openings.forEach((openingItem, openingIndex) => {
      const openingId = `OPENING-${openingIndex + 1}-${index}`
      openingItem.id = openingId
      openingItem.transform = this.newMatrix(openingItem.transform)
      parsedData.openings.push(openingItem)
    })
    jsonData.objects.forEach((objectItem, objectIndex) => {
      const objectId = `OBJECT-${objectIndex + 1}-${index}`
      objectItem.id = objectId
      objectItem.transform = this.newMatrix(objectItem.transform)
      parsedData.objects.push(objectItem)
    })
    return parsedData
  }

  handleAlignment(jsonData) {
    console.log('jsonData: ', jsonData)
    if (jsonData?.floors) {
      const floor = jsonData?.floors[0]
      const rotation = MathUtils.getRotationFromMatrix(floor.transform)
      console.log('rotation: ', rotation)
      // this.floorPlanGroup.rotation(-rotation)
      this.globalRotation = rotation
    }
  }

  fitToScreen() {
    if (!this.floorPlanGroup) return

    const bbox = this.floorPlanGroup.getClientRect()
    if (bbox.width === 0 || bbox.height === 0) return

    const containerWidth = this.stage.width()
    const containerHeight = this.stage.height()

    const scaleX = containerWidth / (bbox.width + 200) // Tăng padding để có chỗ cho global dimensions
    const scaleY = containerHeight / (bbox.height + 200)
    const scale = Math.min(scaleX, scaleY, 1.8)

    this.stage.scale({ x: scale, y: scale })

    const centerX = (containerWidth - bbox.width * scale) / 2 - bbox.x * scale
    const centerY = (containerHeight - bbox.height * scale) / 2 - bbox.y * scale

    this.stage.position({ x: centerX, y: centerY })
    this.stage.batchDraw()
    this.gridHelper.drawGrid()

    // Update dimension scale after fit to screen
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensionScale()
    }
  }
  newMatrix(matrix) {
    const originalMatrix = new THREE.Matrix4() // Ma trận gốc
    originalMatrix.fromArray(matrix)
    // Giả sử bạn đã có `originalMatrix` từ trước, nếu chưa thì nó là Identity matrix
    // Tạo ma trận xoay 12 độ quanh trục Y
    const rotationMatrix = new THREE.Matrix4()
    const angleInRadians = THREE.MathUtils.degToRad(this.globalRotation)
    rotationMatrix.makeRotationY(angleInRadians)

    // Nhân ma trận xoay với ma trận gốc (tùy thứ tự nhân sẽ khác nhau)
    const newMatrix = new THREE.Matrix4()
    newMatrix.multiplyMatrices(rotationMatrix, originalMatrix) // => apply rotation * original
    // 4. Nếu bạn muốn lấy kết quả dạng mảng
    const newMatrixArray = newMatrix.toArray()
    return newMatrixArray
  }
  drawWallChangeStatus() {
    this.wallRenderer.setCreateWallChangeStatus()
  }

  /**
   * Toggle dimension display
   */
  toggleDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.toggle()
    }
  }

  /**
   * Show dimensions
   */
  showDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.show()
    }
  }

  /**
   * Hide dimensions
   */
  hideDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.hide()
    }
  }

  /**
   * Get dimension helper instance
   */
  getDimensionHelper() {
    return this.dimensionHelper
  }

  /**
   * Update dimension colors
   */
  setDimensionColors(lineColor, textColor) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setColors(lineColor, textColor)
    }
  }

  /**
   * Update dimension font size
   */
  setDimensionFontSize(fontSize) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setFontSize(fontSize)
    }
  }

  /**
   * Update dimension offset distance
   */
  setDimensionOffset(distance) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setOffsetDistance(distance)
    }
  }

  /**
   * Update global dimension offset distance
   */
  setGlobalDimensionOffset(distance) {
    if (this.dimensionHelper) {
      this.dimensionHelper.setGlobalOffsetDistance(distance)
    }
  }

  /**
   * Refresh dimensions (useful after data changes)
   */
  refreshDimensions() {
    if (this.dimensionHelper && this.dimensionHelper.getVisibility()) {
      this.dimensionHelper.updateDimensions()
    }
  }

  /**
   * Tạo dimension lines cho wall được chọn
   * @param {string} wallId - ID của wall được chọn
   */
  createWallDimensions(wallId) {
    if (this.dimensionHelper) {
      this.dimensionHelper.createSelectedWallDimensions(wallId)
    }
  }

  /**
   * Xóa wall dimensions
   */
  clearWallDimensions() {
    if (this.dimensionHelper) {
      this.dimensionHelper.clearSelectedWallDimensions()
    }
  }

  /**
   * Destroy viewer và cleanup
   */
  destroy() {
    if (this.dimensionHelper) {
      this.dimensionHelper.hideDimensions()
    }
    if (this.stage) {
      this.stage.destroy()
    }
  }
}
