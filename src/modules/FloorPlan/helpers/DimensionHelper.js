import Konva from 'konva'
import { HelperUtils } from '../utils/HelperUtils'
import { MathUtils } from '../utils/MathUtils'
import { ViewerConfig } from '../constants/ViewerConfig'
import { DataManager } from '../store/DataManager'
export class DimensionHelper {
  constructor(stage, dimensionGroup) {
    // Data Manager
    this.dataManager = DataManager.getInstance()

    this.stage = stage
    this.dimensionGroup = dimensionGroup
    this.wallGroup = null
    this.furnitureGroup = null
    this.floorPlanGroup = null // Thêm reference đến floorPlanGroup
    this.isVisible = false
    this.dimensionLines = []
    this.dimensionTexts = []
    this.globalDimensions = [] // Lưu trữ global dimensions
    this.wallRenderer = null // Reference đến WallRenderer để lấy nodes
    this.selectedWallDimensions = [] // Lưu trữ wall dimensions cho wall được chọn
    this.scale = 1;
    // Configuration
    this.config = {
      lineColor: '#ff6b35',
      textColor: '#1f2937',
      lineWidth: 1,
      fontSize: 9,
      offsetDistance: 20, // Khoảng cách từ object đến dimension line
      globalOffsetDistance: 100, // Khoảng cách cho global dimensions
      globalSubOffsetDistance: 40, // Khoảng cách cho global sub dimensions
      arrowSize: 6,
      textPadding: 8,
      minDimensionLength: 30, // Chiều dài tối thiểu để hiển thị dimension
    }

    this.init()
  }

  init() {
    this.findGroups()
    this.setupEventListeners()
  }

  setScale(scale) {
    this.scale = scale;
  }

  findGroups() {
    // Tìm các group cần thiết từ stage
    const mainLayer = this.stage.children[0]
    if (mainLayer) {
      this.floorPlanGroup = mainLayer.findOne('.floorPlanGroup')
      if (this.floorPlanGroup) {
        this.wallGroup = this.floorPlanGroup.findOne('.wallsGroup')
        this.furnitureGroup = this.floorPlanGroup.findOne('.furnitureGroup')
      }
    }
  }

  setupEventListeners() {
    // Lắng nghe thay đổi zoom để cập nhật dimension
    this.stage.on('wheel', () => {
      if (this.isVisible) {
        this.updateDimensionScale()
      }
    })

    // Lắng nghe drag để cập nhật dimension
    this.stage.on('dragmove', () => {
      if (this.isVisible) {
        this.updateDimensionScale()
      }
    })
  }

  /**
   * Toggle hiển thị dimension
   */
  toggle() {
    this.isVisible = !this.isVisible
    if (this.isVisible) {
      this.renderDimensions()
    } else {
      this.hideDimensions()
    }
  }

  /**
   * Hiển thị dimension
   */
  show() {
    this.isVisible = true
    this.renderDimensions()
  }

  /**
   * Ẩn dimension
   */
  hide() {
    this.isVisible = false
    this.hideDimensions()
  }

  /**
   * Render tất cả dimensions
   */
  renderDimensions() {
    this.clearDimensions()

    // Render global dimensions trước
    // if (this.floorPlanGroup) {
    //   this.renderGlobalDimensions()
    // }

    if (this.wallGroup) {
      this.renderWallDimensions()
    }

    // if (this.furnitureGroup) {
    //   this.renderFurnitureDimensions()
    // }

    this.dimensionGroup.moveToTop()
    this.stage.batchDraw()
    // rotate the dimensionGroup
    this.renderOuterWallDimensions()
  }

  /**
   * Render các đường kích thước tổng thể (global dimensions) cho toàn bộ mặt bằng
   * Hiển thị 4 cạnh: trên, phải, dưới, trái
   */
  renderGlobalDimensions() {
    if (!this.floorPlanGroup) return
    const stageScale = this.stage.scaleX()
    // Lấy bounding box của floorPlanGroup (tọa độ toàn cục)
    const bbox = this.floorPlanGroup.getClientRect()
    // Chuyển các tọa độ bounding box về local coordinate của floorPlanGroup
    const toLocal = this.floorPlanGroup.getAbsoluteTransform().copy().invert()
    // Tính các góc của bounding box trong local coordinates
    const topLeft = toLocal.point({ x: bbox.x, y: bbox.y })
    const topRight = toLocal.point({ x: bbox.x + bbox.width, y: bbox.y })
    const bottomLeft = toLocal.point({ x: bbox.x, y: bbox.y + bbox.height })
    const bottomRight = toLocal.point({ x: bbox.x + bbox.width, y: bbox.y + bbox.height })
    // Tính kích thước thực tế (theo tỉ lệ zoom)
    const realWidth = bbox.width / stageScale
    const realHeight = bbox.height / stageScale
    // Vẽ 4 đường kích thước tổng thể
    this._createGlobalDimensionEdge('top', topLeft, topRight, realWidth)
    this._createGlobalDimensionEdge('right', topRight, bottomRight, realHeight)
    this._createGlobalDimensionEdge('bottom', bottomLeft, bottomRight, realWidth)
    this._createGlobalDimensionEdge('left', topLeft, bottomLeft, realHeight)
  }

  /**
   * Hàm phụ tạo đường kích thước tổng thể cho 1 cạnh (trên, phải, dưới, trái)
   * @param {'top'|'right'|'bottom'|'left'} edgeName - Tên cạnh
   * @param {Object} startPoint - Điểm bắt đầu cạnh
   * @param {Object} endPoint - Điểm kết thúc cạnh
   * @param {number} realLength - Chiều dài thực tế cạnh
   */
  _createGlobalDimensionEdge(edgeName, startPoint, endPoint, realLength) {
    // Xác định offset để đẩy đường kích thước ra ngoài mặt bằng
    let offsetX = 0,
      offsetY = 0
    let extOffsetX = 0,
      extOffsetY = 0
    const offset = this.config.globalOffsetDistance
    const extLength = this.config.globalSubOffsetDistance // Độ dài extension line
    switch (edgeName) {
      case 'top':
        offsetY = offset
        extOffsetY = offsetY - extLength
        break
      case 'right':
        offsetX = offset
        extOffsetX = offsetX - extLength
        break
      case 'bottom':
        offsetY = -offset
        extOffsetY = offsetY + extLength
        break
      case 'left':
        offsetX = -offset
        extOffsetX = offsetX + extLength
        break
    }
    // Tính toán vị trí các điểm
    const dimStart = { x: startPoint.x + offsetX, y: startPoint.y + offsetY }
    const dimEnd = { x: endPoint.x + offsetX, y: endPoint.y + offsetY }
    const extStart = { x: startPoint.x + extOffsetX, y: startPoint.y + extOffsetY }
    const extEnd = { x: endPoint.x + extOffsetX, y: endPoint.y + extOffsetY }
    // Tạo đường kích thước tổng thể
    this._createGlobalDimensionLine(dimStart, dimEnd, extStart, extEnd, realLength, edgeName)
  }

  /**
   * Tạo group đường kích thước tổng thể cho 1 cạnh
   * @param {Object} dimStart - Điểm bắt đầu đường kích thước
   * @param {Object} dimEnd - Điểm kết thúc đường kích thước
   * @param {Object} extStart - Điểm bắt đầu extension line
   * @param {Object} extEnd - Điểm kết thúc extension line
   * @param {number} realLength - Chiều dài thực tế
   * @param {'top'|'right'|'bottom'|'left'} edgeName - Tên cạnh
   */
  _createGlobalDimensionLine(dimStart, dimEnd, extStart, extEnd, realLength, edgeName) {
    // Tạo group chứa các thành phần của dimension
    const dimensionGroup = new Konva.Group({
      name: `globalDimension-${edgeName}`,
      scaleY: -1, // Lật trục Y cho đúng hệ toạ độ
    })
    // Tính toán các giá trị chung
    const dx = dimEnd.x - dimStart.x
    const dy = dimEnd.y - dimStart.y
    const centerX = (dimStart.x + dimEnd.x) / 2
    const centerY = (dimStart.y + dimEnd.y) / 2
    const lengthInM = (realLength / ViewerConfig.COMMON.SCALE).toFixed(2)
    // Cấu hình line
    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    }
    // Đường kích thước chính
    const mainLine = new Konva.Line({
      points: [dimStart.x, dimStart.y, dimEnd.x, dimEnd.y],
      ...lineConfig,
    })
    // Đường extension từ object ra dimension line
    const extStartLine = new Konva.Line({
      points: [extStart.x, extStart.y, dimStart.x, dimStart.y],
      ...lineConfig,
    })
    const extEndLine = new Konva.Line({
      points: [extEnd.x, extEnd.y, dimEnd.x, dimEnd.y],
      ...lineConfig,
    })
    // Text hiển thị kích thước
    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInM}m`,
      Math.atan2(dy, dx),
    )
    // Thêm các thành phần vào group
    dimensionGroup.add(mainLine, extStartLine, extEndLine, dimensionText)
    // Thêm vào parent group
    this.dimensionGroup.add(dimensionGroup)
    this.globalDimensions.push(dimensionGroup)
    return dimensionGroup
  }

  /**
   * Render dimension cho tường
   */
  renderWallDimensions() {
    const walls = this.wallGroup.children
    const processedWalls = new Set()

    walls.forEach((wall) => {
      if (wall.className === 'Line' && !processedWalls.has(wall)) {
        const points = wall.points()
        if (points.length >= 4) {
          const startX = points[0]
          const startY = points[1]
          const endX = points[2]
          const endY = points[3]

          const length = MathUtils.calculateDistance(startX, startY, endX, endY)

          // Chỉ hiển thị dimension cho tường đủ dài
          if (length > this.config.minDimensionLength) {
            this.createWallDimension(startX, startY, endX, endY, length)
          }

          processedWalls.add(wall)
        }
      }
    })
  }

  /**
   * Render dimension cho furniture
   */
  renderFurnitureDimensions() {
    const furnitureItems = this.furnitureGroup.children

    furnitureItems.forEach((item) => {
      if (item.className === 'Rect' || item.className === 'Group') {
        this.createFurnitureDimension(item)
      }
    })
  }

  /**
   * Tạo dimension cho tường
   */
  createWallDimension(startX, startY, endX, endY, length) {
    // Tính vector vuông góc để offset dimension line
    const dx = endX - startX
    const dy = endY - startY
    const wallLength = Math.sqrt(dx * dx + dy * dy)

    // Vector vuông góc đơn vị
    const normalX = -dy / wallLength
    const normalY = dx / wallLength

    // Vị trí dimension line (offset ra ngoài)
    const offsetDistance = this.config.offsetDistance
    const dimStartX = startX + normalX * offsetDistance
    const dimStartY = startY + normalY * offsetDistance
    const dimEndX = endX + normalX * offsetDistance
    const dimEndY = endY + normalY * offsetDistance

    // Tạo dimension line group
    const dimensionGroup = new Konva.Group({
      name: 'wallDimension',
      scaleY: -1,
    })

    // Main dimension line
    const mainLine = new Konva.Line({
      points: [dimStartX, dimStartY, dimEndX, dimEndY],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    // Extension lines (perpendicular lines at ends)
    const extLength = 8
    const extStartLine = new Konva.Line({
      points: [
        startX - normalX * 5,
        startY - normalY * 5,
        dimStartX + normalX * extLength,
        dimStartY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    const extEndLine = new Konva.Line({
      points: [
        endX - normalX * 5,
        endY - normalY * 5,
        dimEndX + normalX * extLength,
        dimEndY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    // Arrows
    const startArrow = this.createArrow(dimStartX, dimStartY, dx, dy, true)
    const endArrow = this.createArrow(dimEndX, dimEndY, dx, dy, false)

    // Text
    const centerX = (dimStartX + dimEndX) / 2
    const centerY = (dimStartY + dimEndY) / 2
    const lengthInMeters = (length / ViewerConfig.COMMON.SCALE).toFixed(2)

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx),
    )

    // Add all elements to group
    dimensionGroup.add(mainLine)
    dimensionGroup.add(extStartLine)
    dimensionGroup.add(extEndLine)
    dimensionGroup.add(startArrow)
    dimensionGroup.add(endArrow)
    dimensionGroup.add(dimensionText)

    this.dimensionGroup.add(dimensionGroup)
    this.dimensionLines.push(dimensionGroup)
  }

  /**
   * Tạo dimension cho furniture
   */
  createFurnitureDimension(furnitureItem) {
    let bbox
    let rotation = 0

    if (furnitureItem.className === 'Group') {
      bbox = furnitureItem.getClientRect()
      rotation = furnitureItem.rotation()
    } else {
      bbox = {
        x: furnitureItem.x(),
        y: furnitureItem.y(),
        width: furnitureItem.width(),
        height: furnitureItem.height(),
      }
      rotation = furnitureItem.rotation()
    }

    // Chỉ hiển thị dimension cho furniture đủ lớn
    if (
      bbox.width < this.config.minDimensionLength &&
      bbox.height < this.config.minDimensionLength
    ) {
      return
    }

    const centerX = bbox.x + bbox.width / 2
    const centerY = bbox.y + bbox.height / 2

    // Convert rotation to radians
    const radians = (rotation * Math.PI) / 180

    // Calculate corners with rotation
    const halfWidth = bbox.width / 2
    const halfHeight = bbox.height / 2

    const corners = [
      { x: -halfWidth, y: -halfHeight }, // top-left
      { x: halfWidth, y: -halfHeight }, // top-right
      { x: halfWidth, y: halfHeight }, // bottom-right
      { x: -halfWidth, y: halfHeight }, // bottom-left
    ]

    // Rotate corners
    const rotatedCorners = corners.map((corner) => ({
      x: centerX + corner.x * Math.cos(radians) - corner.y * Math.sin(radians),
      y: centerY + corner.x * Math.sin(radians) + corner.y * Math.cos(radians),
    }))

    // Create dimensions for width and height
    if (bbox.width >= this.config.minDimensionLength) {
      this.createFurnitureWidthDimension(rotatedCorners, bbox.width)
    }

    if (bbox.height >= this.config.minDimensionLength) {
      this.createFurnitureHeightDimension(rotatedCorners, bbox.height)
    }
  }

  /**
   * Tạo dimension cho chiều rộng furniture
   */
  createFurnitureWidthDimension(corners, width) {
    const startX = corners[0].x
    const startY = corners[0].y
    const endX = corners[1].x
    const endY = corners[1].y

    // Vector direction
    const dx = endX - startX
    const dy = endY - startY
    const length = Math.sqrt(dx * dx + dy * dy)

    // Normal vector (perpendicular)
    const normalX = -dy / length
    const normalY = dx / length

    const offset = this.config.offsetDistance
    const dimStartX = startX + normalX * offset
    const dimStartY = startY + normalY * offset
    const dimEndX = endX + normalX * offset
    const dimEndY = endY + normalY * offset

    this.createSimpleDimension(
      dimStartX,
      dimStartY,
      dimEndX,
      dimEndY,
      startX,
      startY,
      endX,
      endY,
      width,
      'furniture',
    )
  }

  /**
   * Tạo dimension cho chiều cao furniture
   */
  createFurnitureHeightDimension(corners, height) {
    const startX = corners[1].x
    const startY = corners[1].y
    const endX = corners[2].x
    const endY = corners[2].y

    // Vector direction
    const dx = endX - startX
    const dy = endY - startY
    const length = Math.sqrt(dx * dx + dy * dy)

    // Normal vector (perpendicular)
    const normalX = -dy / length
    const normalY = dx / length

    const offset = this.config.offsetDistance
    const dimStartX = startX + normalX * offset
    const dimStartY = startY + normalY * offset
    const dimEndX = endX + normalX * offset
    const dimEndY = endY + normalY * offset

    this.createSimpleDimension(
      dimStartX,
      dimStartY,
      dimEndX,
      dimEndY,
      startX,
      startY,
      endX,
      endY,
      height,
      'furniture',
    )
  }

  /**
   * Tạo dimension đơn giản
   */
  createSimpleDimension(
    dimStartX,
    dimStartY,
    dimEndX,
    dimEndY,
    objStartX,
    objStartY,
    objEndX,
    objEndY,
    realLength,
    type,
  ) {
    const dimensionGroup = new Konva.Group({
      name: `${type}Dimension`,
    })

    // Main line
    const mainLine = new Konva.Line({
      points: [dimStartX, dimStartY, dimEndX, dimEndY],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    // Extension lines
    const extLength = 6
    const dx = dimEndX - dimStartX
    const dy = dimEndY - dimStartY
    const length = Math.sqrt(dx * dx + dy * dy)
    const normalX = -dy / length
    const normalY = dx / length

    const extStartLine = new Konva.Line({
      points: [
        objStartX,
        objStartY,
        dimStartX + normalX * extLength,
        dimStartY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    const extEndLine = new Konva.Line({
      points: [objEndX, objEndY, dimEndX + normalX * extLength, dimEndY + normalY * extLength],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    })

    // Arrows
    const startArrow = this.createArrow(dimStartX, dimStartY, dx, dy, true)
    const endArrow = this.createArrow(dimEndX, dimEndY, dx, dy, false)

    // Text
    const centerX = (dimStartX + dimEndX) / 2
    const centerY = (dimStartY + dimEndY) / 2
    const lengthInMeters = (realLength / ViewerConfig.COMMON.SCALE).toFixed(2)

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx),
    )

    // Add to group
    dimensionGroup.add(mainLine)
    dimensionGroup.add(extStartLine)
    dimensionGroup.add(extEndLine)
    dimensionGroup.add(startArrow)
    dimensionGroup.add(endArrow)
    dimensionGroup.add(dimensionText)

    this.dimensionGroup.add(dimensionGroup)
    this.dimensionLines.push(dimensionGroup)
  }

  /**
   * Tạo mũi tên
   */
  createArrow(x, y, dirX, dirY, isStart) {
    const length = Math.sqrt(dirX * dirX + dirY * dirY)
    const unitX = dirX / length
    const unitY = dirY / length

    const arrowLength = this.config.arrowSize
    const arrowWidth = this.config.arrowSize / 2

    // Calculate arrow direction
    const arrowDirX = isStart ? unitX : -unitX
    const arrowDirY = isStart ? unitY : -unitY

    // Calculate arrow points
    const arrowX1 = x + arrowDirX * arrowLength + arrowDirY * arrowWidth
    const arrowY1 = y + arrowDirY * arrowLength - arrowDirX * arrowWidth
    const arrowX2 = x + arrowDirX * arrowLength - arrowDirY * arrowWidth
    const arrowY2 = y + arrowDirY * arrowLength + arrowDirX * arrowWidth

    return new Konva.Line({
      points: [arrowX1, arrowY1, x, y, arrowX2, arrowY2],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
      fill: this.config.lineColor,
      closed: true,
    })
  }

  /**
   * Tạo text dimension
   */
  createDimensionText(x, y, text, rotation) {
    // Tạo background cho text
    const textNode = new Konva.Text({
      x: 0,
      y: 0,
      text: text,
      fontSize: this.config.fontSize,
      fontFamily: 'Arial',
      fill: this.config.textColor,
      align: 'center',
      verticalAlign: 'middle',
      scaleY: -1,
    })

    const textWidth = textNode.width()
    const textHeight = textNode.height()

    const background = new Konva.Rect({
      x: -textWidth / 2 - this.config.textPadding / 2,
      y: -textHeight / 2 - this.config.textPadding / 2,
      width: textWidth + this.config.textPadding,
      height: textHeight + this.config.textPadding,
      fill: 'white',
      stroke: this.config.lineColor,
      strokeWidth: 1,
      cornerRadius: 3,
    })

    textNode.x(-textWidth / 2)
    textNode.y(textHeight / 2)

    const textGroup = new Konva.Group({
      x: x,
      y: y,
      rotation: (rotation * 180) / Math.PI,
    })

    textGroup.add(background)
    textGroup.add(textNode)

    return textGroup
  }

  /**
   * Cập nhật scale của dimension khi zoom
   */
  updateDimensionScale() {
    const scale = this.stage.scaleX()
    const scaleInverse = 1 / scale

    // Update wall dimensions
    this.dimensionLines.forEach((dimensionGroup) => {
      dimensionGroup.children.forEach((child) => {
        if (child.className === 'Line') {
          child.strokeWidth(this.config.lineWidth * scaleInverse)
        } else if (child.className === 'Group') {
          // Text group
          child.scale({ x: scaleInverse, y: scaleInverse })
        }
      })
    })

    // Update global dimensions
    this.globalDimensions.forEach((dimensionGroup) => {
      dimensionGroup.children.forEach((child) => {
        if (child.className === 'Line') {
          child.strokeWidth(this.config.lineWidth * scaleInverse)
        } else if (child.className === 'Group') {
          // Text group
          child.scale({ x: scaleInverse, y: scaleInverse })
        }
      })
    })

    this.stage.batchDraw()
  }

  /**
   * Xóa tất cả dimension
   */
  clearDimensions() {
    this.dimensionGroup.destroyChildren()
    this.dimensionLines = []
    this.dimensionTexts = []
    this.globalDimensions = []
    this.selectedWallDimensions = []
  }

  /**
   * Ẩn tất cả dimension
   */
  hideDimensions() {
    this.dimensionGroup.visible(false)
    this.stage.batchDraw()
  }

  /**
   * Cập nhật dimension khi có thay đổi
   */
  updateDimensions() {
    if (this.isVisible) {
      this.renderDimensions()
    }
  }

  /**
   * Public method để render dimension (được gọi từ bên ngoài)
   */
  renderDimension() {
    this.toggle()
  }

  /**
   * Kiểm tra trạng thái hiển thị
   */
  getVisibility() {
    return this.isVisible
  }

  /**
   * Set màu sắc cho dimension
   */
  setColors(lineColor, textColor) {
    this.config.lineColor = lineColor
    this.config.textColor = textColor

    if (this.isVisible) {
      this.renderDimensions()
    }
  }

  /**
   * Set kích thước font
   */
  setFontSize(fontSize) {
    this.config.fontSize = fontSize

    if (this.isVisible) {
      this.renderDimensions()
    }
  }

  /**
   * Set khoảng cách offset
   */
  setOffsetDistance(distance) {
    this.config.offsetDistance = distance

    if (this.isVisible) {
      this.renderDimensions()
    }
  }

  /**
   * Set khoảng cách offset cho global dimensions
   */
  setGlobalOffsetDistance(distance) {
    this.config.globalOffsetDistance = distance

    if (this.isVisible) {
      this.renderDimensions()
    }
  }

  /**
   * Set reference đến WallRenderer để lấy nodes và walls
   */
  setWallRenderer(wallRenderer) {
    this.wallRenderer = wallRenderer
  }

  /**
   * Tạo dimension lines cho wall được chọn
   * @param {string} wallId - ID của wall được chọn
   */
  createSelectedWallDimensions(wallId) {
    if (!this.wallRenderer || !this.floorPlanGroup) return
    // Xóa wall dimensions cũ
    this.clearSelectedWallDimensions()

    const edge = this.wallRenderer.edges.get(wallId)
    if (!edge) {
      console.warn(`Wall với ID ${wallId} không tồn tại`)
      return
    }

    const startNode = this.wallRenderer.nodes.get(edge.startNode)
    const endNode = this.wallRenderer.nodes.get(edge.endNode)

    if (!startNode || !endNode) {
      console.warn('Không tìm thấy nodes cho wall')
      return
    }

    // Lấy bounding box của floorPlanGroup để tính global dimensions
    const bbox = this.floorPlanGroup.getClientRect()
    const transform = this.floorPlanGroup.getAbsoluteTransform().copy().invert()

    // Tính các góc của bounding box trong local coordinates
    const topLeft = transform.point({ x: bbox.x, y: bbox.y })
    const topRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y })
    const bottomLeft = transform.point({ x: bbox.x, y: bbox.y + bbox.height })
    const bottomRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y + bbox.height })
    console.log('startNode: ', startNode)
    // Tạo dimension lines cho start node
    this.createWallNodeDimensions(startNode, topLeft, topRight, bottomLeft, bottomRight, 'start')

    // Tạo dimension lines cho end node
    // this.createWallNodeDimensions(endNode, topLeft, topRight, bottomLeft, bottomRight, 'end')
  }

  /**
   * Tạo dimension lines cho một node của wall
   */
  createWallNodeDimensions(node, topLeft, topRight, bottomLeft, bottomRight, nodeType) {
    // Tính khoảng cách từ node đến các cạnh của bounding box
    const distances = {
      top: Math.abs(node.y - topLeft.y),
      right: Math.abs(node.x - topRight.x),
      bottom: Math.abs(node.y - bottomLeft.y),
      left: Math.abs(node.x - topLeft.x),
    }

    // Tạo dimension lines cho tất cả 4 cạnh
    this.createWallNodeTopDimension(node, topLeft, topRight, distances.top, nodeType)
    this.createWallNodeRightDimension(node, topRight, bottomRight, distances.right, nodeType)
    this.createWallNodeBottomDimension(node, bottomLeft, bottomRight, distances.bottom, nodeType)
    this.createWallNodeLeftDimension(node, topLeft, bottomLeft, distances.left, nodeType)
  }

  /**
   * Tạo dimension line từ wall node đến global dimension line phía trên
   */
  createWallNodeTopDimension(node, topLeft, topRight, distance, nodeType) {
    // const offsetY = -this.config.globalOffsetDistance - 25 // Offset thêm để không bị chồng lấp
    const offsetY = this.config.globalOffsetDistance // Offset thêm để không bị chồng lấp

    const markerX = node.x
    const markerY = topLeft.y + offsetY

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-top`,
      `${nodeType.toUpperCase()}`,
    )
  }

  /**
   * Tạo dimension line từ wall node đến global dimension line phía phải
   */
  createWallNodeRightDimension(node, topRight, bottomRight, distance, nodeType) {
    const offsetX = this.config.globalOffsetDistance

    const markerX = topRight.x + offsetX
    const markerY = node.y

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-right`,
      `${nodeType.toUpperCase()}`,
    )
  }

  /**
   * Tạo dimension line từ wall node đến global dimension line phía dưới
   */
  createWallNodeBottomDimension(node, bottomLeft, bottomRight, distance, nodeType) {
    const offsetY = -this.config.globalOffsetDistance

    const markerX = node.x
    const markerY = bottomLeft.y + offsetY

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-bottom`,
      `${nodeType.toUpperCase()}`,
    )
  }

  /**
   * Tạo dimension line từ wall node đến global dimension line phía trái
   */
  createWallNodeLeftDimension(node, topLeft, bottomLeft, distance, nodeType) {
    const offsetX = -this.config.globalOffsetDistance

    const markerX = topLeft.x + offsetX
    const markerY = node.y

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-left`,
      `${nodeType.toUpperCase()}`,
    )
  }

  /**
   * Tạo dimension line cho wall node
   */
  createWallDimensionLine(markerX, markerY, nodeX, nodeY, realLength, type, nodeLabel) {
    const dimensionGroup = new Konva.Group({
      name: type,
      scaleY: -1, // Flip lại vì đang trong coordinate system đã flip
    })

    // Tạo extension line từ node đến global dimension line
    const extLine = new Konva.Line({
      points: [nodeX, nodeY, markerX, markerY],
      stroke: '#dc2626', // Màu đỏ cho wall dimensions
      strokeWidth: this.config.lineWidth + 1, // Đường dày hơn
      dash: [5, 5], // Đường đứt nét
    })

    // Tạo marker circle
    const markerCircle = new Konva.Circle({
      x: markerX,
      y: markerY,
      radius: 4,
      fill: '#dc2626',
      stroke: '#ffffff',
      strokeWidth: 2,
    })

    // Text với node label và khoảng cách
    const lengthInMM = ((realLength / ViewerConfig.COMMON.SCALE) * 1000).toFixed(0)
    const textOffset = 20

    const dimensionText = this.createDimensionText(
      markerX + textOffset,
      markerY - textOffset,
      `${nodeLabel}: ${lengthInMM}mm`,
      0, // Không xoay text
      '#dc2626',
    )

    // Add all elements to group
    dimensionGroup.add(extLine)
    dimensionGroup.add(markerCircle)
    dimensionGroup.add(dimensionText)

    this.dimensionGroup.add(dimensionGroup)
    this.selectedWallDimensions.push(dimensionGroup)
  }

  /**
   * Xóa tất cả selected wall dimensions
   */
  clearSelectedWallDimensions() {
    this.selectedWallDimensions.forEach((dimension) => {
      dimension.destroy()
    })
    this.selectedWallDimensions = []
  }

  /**
   * Tạo Line với rotation
   * @param {number} x - Tọa độ X của điểm bắt đầu
   * @param {number} y - Tọa độ Y của điểm bắt đầu
   * @param {number} length - Chiều dài của line
   * @param {number} rotation - Góc xoay (radians)
   * @param {Object} options - Các tùy chọn cho line
   * @returns {Konva.Line} Line đã được tạo
   */
  createRotatedLine(x, y, length, rotation, options = {}) {
    // Tính toán điểm kết thúc dựa trên rotation
    const endX = x + length * Math.cos(rotation)
    const endY = y + length * Math.sin(rotation)

    const line = new Konva.Line({
      points: [x, y, endX, endY],
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      ...options,
    })

    return line
  }

  /**
   * Tạo Line với rotation bằng cách sử dụng transform
   * @param {number} x - Tọa độ X của điểm bắt đầu
   * @param {number} y - Tọa độ Y của điểm bắt đầu
   * @param {number} length - Chiều dài của line
   * @param {number} rotation - Góc xoay (degrees)
   * @param {Object} options - Các tùy chọn cho line
   * @returns {Konva.Line} Line đã được tạo
   */
  createLineWithTransform(x, y, length, rotation, options = {}) {
    // Tạo line ngang trước
    const line = new Konva.Line({
      points: [0, 0, length, 0], // Line ngang từ (0,0) đến (length,0)
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      ...options,
    })

    // Tạo group để chứa line và apply transform
    const group = new Konva.Group({
      x: x,
      y: y,
      rotation: rotation, // Konva sử dụng degrees
    })

    group.add(line)
    return group
  }

  /**
   * Tạo Line với rotation bằng cách sử dụng rotation center
   * @param {number} x - Tọa độ X của điểm bắt đầu
   * @param {number} y - Tọa độ Y của điểm bắt đầu
   * @param {number} length - Chiều dài của line
   * @param {number} rotation - Góc xoay (degrees)
   * @param {Object} options - Các tùy chọn cho line
   * @returns {Konva.Line} Line đã được tạo
   */
  createLineWithRotationCenter(x, y, length, rotation, options = {}) {
    const line = new Konva.Line({
      points: [0, 0, length, 0], // Line ngang
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      x: x,
      y: y,
      rotation: rotation,
      offsetX: 0, // Rotation center ở điểm bắt đầu
      offsetY: 0,
      ...options,
    })

    return line
  }

  /**
   * Tạo Line với rotation từ 2 điểm và góc xoay
   * @param {number} startX - Tọa độ X điểm bắt đầu
   * @param {number} startY - Tọa độ Y điểm bắt đầu
   * @param {number} endX - Tọa độ X điểm kết thúc
   * @param {number} endY - Tọa độ Y điểm kết thúc
   * @param {number} rotation - Góc xoay bổ sung (degrees)
   * @param {Object} options - Các tùy chọn cho line
   * @returns {Konva.Line} Line đã được tạo
   */
  createLineFromPointsWithRotation(startX, startY, endX, endY, rotation = 0, options = {}) {
    // Tính toán vector từ start đến end
    const dx = endX - startX
    const dy = endY - startY
    const length = Math.sqrt(dx * dx + dy * dy)
    const currentRotation = (Math.atan2(dy, dx) * 180) / Math.PI

    // Tạo line với rotation tổng hợp
    const line = new Konva.Line({
      points: [0, 0, length, 0], // Line ngang
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      x: startX,
      y: startY,
      rotation: currentRotation + rotation,
      offsetX: 0,
      offsetY: 0,
      ...options,
    })

    return line
  }

  /**
   * Render dimension cho tường ngoài cùng (outer walls)
   * Hiển thị kích thước giữa các điểm của tường ngoài cùng theo trục X và Y
   */
  renderOuterWallDimensions() {
    const outerWalls = this.dataManager.getState('outerWalls')

    // Lấy bounding box của wallGroup để tính global dimensions
    const bbox = this.wallGroup.getClientRect()
    const transform = this.wallGroup.getAbsoluteTransform().copy().invert()

    // Tính các góc của bounding box trong local coordinates
    const topLeft = transform.point({ x: bbox.x, y: bbox.y })
    const topRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y })
    const bottomLeft = transform.point({ x: bbox.x, y: bbox.y + bbox.height })
    const bottomRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y + bbox.height })

    // Cấu hình cho từng hướng
    const axisConfigs = [
      {
        type: 'maxX',
        walls: outerWalls.maxX,
        referenceX: bottomRight.x,
        sortAxis: 'y',
        distanceAxis: 'y',
        offsetX: this.config.globalOffsetDistance - this.config.globalSubOffsetDistance,
        offsetY: 0,
        extensionDirection: 'horizontal',
      },
      {
        type: 'minX',
        walls: outerWalls.minX,
        referenceX: bottomLeft.x,
        sortAxis: 'y',
        distanceAxis: 'y',
        offsetX: -(this.config.globalOffsetDistance - this.config.globalSubOffsetDistance),
        offsetY: 0,
        extensionDirection: 'horizontal',
      },
      {
        type: 'maxY',
        walls: outerWalls.maxY,
        referenceY: topRight.y,
        sortAxis: 'x',
        distanceAxis: 'x',
        offsetX: 0,
        offsetY: this.config.globalOffsetDistance - this.config.globalSubOffsetDistance,
        extensionDirection: 'vertical',
      },
      {
        type: 'minY',
        walls: outerWalls.minY,
        referenceY: bottomRight.y,
        sortAxis: 'x',
        distanceAxis: 'x',
        offsetX: 0,
        offsetY: -(this.config.globalOffsetDistance - this.config.globalSubOffsetDistance),
        extensionDirection: 'vertical',
      },
    ]

    // Render dimension cho từng hướng
    axisConfigs.forEach((config) => {
      this.renderAxisDimensions(config, topLeft, topRight, bottomLeft, bottomRight)
    })
  }

  /**
   * Render dimension cho một trục cụ thể
   * @param {Object} config - Cấu hình cho trục
   * @param {Object} topLeft - Điểm top-left của bounding box
   * @param {Object} topRight - Điểm top-right của bounding box
   * @param {Object} bottomLeft - Điểm bottom-left của bounding box
   * @param {Object} bottomRight - Điểm bottom-right của bounding box
   */
  renderAxisDimensions(config, topLeft, topRight, bottomLeft, bottomRight) {
    const subDimensionList = []

    // Thu thập dữ liệu dimension từ các tường
    config.walls.forEach((wall) => {
      const { startNode, endNode } = this.getWallNodes(wall?.wallId)
      if (!startNode || !endNode) return

      const dimensionData = this.createDimensionData(
        startNode,
        endNode,
        config,
        bottomLeft,
        bottomRight,
        topLeft,
        topRight,
      )
      subDimensionList.push(...dimensionData)
    })

    // Sắp xếp danh sách theo trục phù hợp
    subDimensionList.sort((a, b) => a[config.sortAxis] - b[config.sortAxis])

    // Tạo dimension lines cho các khoảng cách giữa các điểm
    this.createDimensionLinesForAxis(subDimensionList, config)
    // Tạo global dimension line tổng cho cả floor plan
    this.createGlobalDimensionLine()
  }

  /**
   * Tạo dữ liệu dimension cho start và end node
   * @param {Object} startNode - Node bắt đầu
   * @param {Object} endNode - Node kết thúc
   * @param {Object} config - Cấu hình trục
   * @param {Object} bottomLeft - Điểm bottom-left
   * @param {Object} bottomRight - Điểm bottom-right
   * @param {Object} topLeft - Điểm top-left
   * @param {Object} topRight - Điểm top-right
   * @returns {Array} Mảng dữ liệu dimension
   */
  createDimensionData(startNode, endNode, config) {
    const getReferencePoint = (node) => {
      if (config.type === 'maxX' || config.type === 'minX') {
        return {
          node: node,
          x: config.referenceX,
          y: node.y,
        }
      } else {
        return {
          node: node,
          x: node.x,
          y: config.referenceY,
        }
      }
    }

    return [getReferencePoint(startNode), getReferencePoint(endNode)]
  }

  /**
   * Tạo dimension lines cho một trục cụ thể
   * @param {Array} subDimensionList - Danh sách các điểm đã sắp xếp
   * @param {Object} config - Cấu hình trục
   */
  createDimensionLinesForAxis(subDimensionList, config) {
    // Duyệt qua từng cặp điểm liên tiếp để tạo dimension
    for (let i = 0; i < subDimensionList.length - 1; i++) {
      const current = subDimensionList[i]
      const next = subDimensionList[i + 1]

      // Tính khoảng cách dựa trên trục
      const distance = Math.abs(current[config.distanceAxis] - next[config.distanceAxis])

      // Bỏ qua nếu khoảng cách quá nhỏ (dưới 10px)
      if (distance < 10) {
        continue
      }

      // Tạo dimension group
      const dimensionGroup = this.createDimensionGroup(current, next, config, distance)

      // Thêm vào parent group
      this.dimensionGroup.add(dimensionGroup)
      // this.globalDimensions.push(dimensionGroup)
    }
  }

  /**
   * Tạo dimension group hoàn chỉnh
   * @param {Object} current - Điểm hiện tại
   * @param {Object} next - Điểm tiếp theo
   * @param {Object} config - Cấu hình trục
   * @param {number} distance - Khoảng cách
   * @returns {Konva.Group} Dimension group
   */
  createDimensionGroup(current, next, config, distance) {
    // Tạo group chứa các thành phần của dimension
    const dimensionGroup = new Konva.Group({
      name: `globalDimension-${config.type}-${current.node?.id || 'unknown'}-${next.node?.id || 'unknown'}`,
      scaleY: -1, // Lật trục Y cho đúng hệ toạ độ
    })

    // Cấu hình line
    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    }

    // Tính toán vị trí dimension line
    const lineStart = {
      x: current.x + config.offsetX,
      y: current.y + config.offsetY,
    }
    const lineEnd = {
      x: next.x + config.offsetX,
      y: next.y + config.offsetY,
    }

    const centerX = (lineStart.x + lineEnd.x) / 2
    const centerY = (lineStart.y + lineEnd.y) / 2
    const dx = lineEnd.x - lineStart.x
    const dy = lineEnd.y - lineStart.y

    // Đường kích thước chính
    const mainLine = new Konva.Line({
      points: [lineStart.x, lineStart.y, lineEnd.x, lineEnd.y],
      ...lineConfig,
    })

    // Đường extension từ object ra dimension line
    const extStartLine = this.createExtensionLine(lineStart, current, config, 'start', lineConfig)
    const extEndLine = this.createExtensionLine(lineEnd, next, config, 'end', lineConfig)

    // Chuyển đổi khoảng cách sang mét
    const lengthInMeters = (distance / ViewerConfig.COMMON.SCALE).toFixed(2)

    // Text hiển thị kích thước
    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx),
    )

    // Thêm các thành phần vào group
    dimensionGroup.add(mainLine, dimensionText, extStartLine, extEndLine)

    return dimensionGroup
  }

  /**
   * Tạo đường extension từ tường đến dimension line
   * @param {Object} linePoint - Điểm trên dimension line
   * @param {Object} wallPoint - Điểm trên tường
   * @param {Object} config - Cấu hình trục
   * @param {string} position - Vị trí ('start' hoặc 'end')
   * @param {Object} lineConfig - Cấu hình line
   * @returns {Konva.Line} Đường extension
   */
  createExtensionLine(linePoint, wallPoint, config, position, lineConfig) {
    if (config.extensionDirection === 'horizontal') {
      // Extension line ngang (cho maxX, minX)
      const offset = config.type === 'maxX' ? -10 : 10
      return new Konva.Line({
        points: [linePoint.x + offset, wallPoint.y, linePoint.x - offset, linePoint.y],
        ...lineConfig,
      })
    } else {
      // Extension line dọc (cho maxY, minY)
      const offset = config.type === 'maxY' ? 10 : -10
      return new Konva.Line({
        points: [wallPoint.x, linePoint.y + offset, linePoint.x, linePoint.y - offset],
        ...lineConfig,
      })
    }
  }

  /**
   * Tạo global dimension line tổng cho cả floor plan
   * Hiển thị kích thước tổng thể của mặt bằng (chiều rộng và chiều cao)
   */
  createGlobalDimensionLine() {
    const maxX = this.getMinMaxXY('maxX')
    const minX = this.getMinMaxXY('minX')
    const maxY = this.getMinMaxXY('maxY')
    const minY = this.getMinMaxXY('minY')

    // Tạo group chứa 4 line global
    const dimensionGlobalGroup = new Konva.Group({
      name: `dimensionGlobalGroup`,
      scaleY: -1,
    })

    // Cấu hình cho từng cạnh của global dimension
    const globalConfigs = [
      {
        type: 'maxX',
        startPoint: { x: maxX + this.config.globalOffsetDistance, y: maxY },
        endPoint: { x: maxX + this.config.globalOffsetDistance, y: minY },
        length: Math.abs(maxX - minX),
        textRotation: Math.PI / 2, // 90 độ
        extensionDirection: 'horizontal',
      },
      {
        type: 'minX',
        startPoint: { x: minX - this.config.globalOffsetDistance, y: minY },
        endPoint: { x: minX - this.config.globalOffsetDistance, y: maxY },
        length: Math.abs(minX - maxX),
        textRotation: Math.PI / 2, // 90 độ
        extensionDirection: 'horizontal',
      },
      {
        type: 'maxY',
        startPoint: { x: maxX, y: maxY + this.config.globalOffsetDistance },
        endPoint: { x: minX, y: maxY + this.config.globalOffsetDistance },
        length: Math.abs(maxY - minY),
        textRotation: 0, // 0 độ
        extensionDirection: 'vertical',
      },
      {
        type: 'minY',
        startPoint: { x: maxX, y: minY - this.config.globalOffsetDistance },
        endPoint: { x: minX, y: minY - this.config.globalOffsetDistance },
        length: Math.abs(minY - maxY),
        textRotation: 0, // 0 độ
        extensionDirection: 'vertical',
      },
    ]

    // Tạo dimension line cho từng cạnh
    globalConfigs.forEach((config) => {
      const dimensionLine = this.createGlobalDimensionLineForSide(config)
      dimensionGlobalGroup.add(dimensionLine)
    })

    this.dimensionGroup.add(dimensionGlobalGroup)
  }

  /**
   * Tạo dimension line cho một cạnh cụ thể của global dimension
   * @param {Object} config - Cấu hình cho cạnh
   * @returns {Konva.Group} Group chứa line và text
   */
  createGlobalDimensionLineForSide(config) {
    // Tạo group cho cạnh này
    const sideGroup = new Konva.Group({
      name: `globalDimension-${config.type}`,
    })

    // Cấu hình line
    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    }

    // Tính toán vị trí trung tâm cho text
    const centerX = (config.startPoint.x + config.endPoint.x) / 2
    const centerY = (config.startPoint.y + config.endPoint.y) / 2

    // Đường kích thước chính
    const mainLine = new Konva.Line({
      points: [config.startPoint.x, config.startPoint.y, config.endPoint.x, config.endPoint.y],
      ...lineConfig,
    })
    // Đường extension từ object ra dimension line
    const extStartLine = this.createExtensionLine(
      config.startPoint,
      config.startPoint,
      config,
      'start',
      lineConfig,
    )
    const extEndLine = this.createExtensionLine(
      config.endPoint,
      config.endPoint,
      config,
      'end',
      lineConfig,
    )
    // Chuyển đổi khoảng cách sang mét
    const lengthInMeters = (config.length / ViewerConfig.COMMON.SCALE).toFixed(2)

    // Text hiển thị kích thước
    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      config.textRotation,
    )

    // Thêm line và text vào group
    sideGroup.add(mainLine, dimensionText, extStartLine, extEndLine)

    return sideGroup
  }

  /**
   * Lấy giá trị min/max X/Y từ danh sách tường ngoài cùng.
   * @param {keyof typeof outerWalls} type - 'maxX' | 'minX' | 'maxY' | 'minY'
   * @returns {number | null}
   */
  getMinMaxXY(type) {
    const outerWalls = this.dataManager.getState('outerWalls')
    if (!outerWalls || !Array.isArray(outerWalls[type]) || outerWalls[type].length === 0) {
      return null
    }

    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity

    for (const wall of outerWalls[type]) {
      const [x, y] = wall.points()
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }

    switch (type) {
      case 'maxX':
        return maxX === -Infinity ? null : maxX
      case 'minX':
        return minX === Infinity ? null : minX
      case 'maxY':
        return maxY === -Infinity ? null : maxY
      case 'minY':
        return minY === Infinity ? null : minY
      default:
        return null
    }
  }

  getWallNodes(wallId) {
    const edge = this.wallRenderer.edges.get(wallId)
    if (!edge) {
      console.warn(`Wall với ID ${wallId} không tồn tại`)
      return
    }

    const startNode = this.wallRenderer.nodes.get(edge.startNode)
    const endNode = this.wallRenderer.nodes.get(edge.endNode)
    return { startNode, endNode }
  }
}
