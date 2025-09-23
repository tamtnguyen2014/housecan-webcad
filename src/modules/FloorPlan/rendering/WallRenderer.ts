import Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'
import { EventBus } from '../core/EventBus'
// import { HelperUtils } from '../utils/HelperUtils'

interface Point {
  x: number
  y: number
}

interface WallEndpoints {
  startX: number
  startY: number
  endX: number
  endY: number
}

interface WallNode {
  id: string
  x: number
  y: number
  connections: string[]
}

interface WallEdge {
  id: string
  startNode: string
  endNode: string
  type: 'wall'
  length: number
  depth: number
  originalData: RawWall | null
}

interface WallPath {
  points: number[]
  closed: boolean
  type: 'wall'
  originalData: RawWall | null
  depth: number
}

interface RawWall {
  id: string
  transform: number[] | Float32Array
  dimensions: number[] // [width, height, depth] (m)
  [key: string]: unknown
}

interface TransformData {
  posX: number
  posZ: number
  rotation: number
}

interface CreateWallForm {
  isCreate: boolean
  startX: number | null
  startY: number | null
  endX: number | null
  endY: number | null
  currentWall: Konva.Line | null
  drawingWalls: Konva.Line[]
}

interface DrawingWall {
  wallData: WallPath
  drawingWall: Konva.Line
  type: 'START' | 'END'
}

interface NodeMoveEvent {
  nodeId: string
  newX: number
  newY: number
}

export class WallRenderer {
  private eventBus: EventBus
  private stage: Konva.Stage
  private data: RawWall[]
  private group: Konva.Group
  private nodes: Map<string, WallNode>
  private edges: Map<string, WallEdge>
  private wallPaths: WallPath[]
  private showNodes: boolean
  private groupNode: Konva.Group
  private detectionRadius: number
  private isFixedDepth: boolean
  private drawingWalls: DrawingWall[]
  private selectedWallId: string | null
  private onWallSelectCallback: ((wallId: string) => void) | null
  private createWallForm: CreateWallForm
  private selectedEdgeId: string | null = null

  constructor(data: RawWall[], group: Konva.Group, stage: Konva.Stage) {
    this.eventBus = EventBus.getInstance()
    this.stage = stage
    this.data = data
    this.group = group
    this.nodes = new Map()
    this.edges = new Map()
    this.wallPaths = []
    this.showNodes = true
    this.groupNode = new Konva.Group({ name: 'nodesGroup' })
    this.detectionRadius = ViewerConfig.WALL.DETECTION_RADIUS
    this.isFixedDepth = true
    this.drawingWalls = []
    this.selectedWallId = null
    this.onWallSelectCallback = null
    this.createWallForm = {
      isCreate: false,
      startX: null,
      startY: null,
      endX: null,
      endY: null,
      currentWall: null,
      drawingWalls: [],
    }
    this.createNewWall()
  }

  setCreateWallChangeStatus(): void {
    this.createWallForm.isCreate = !this.createWallForm.isCreate
    this.createNewWall()
  }

  /**
   * Vẽ mạng lưới tường
   */
  drawWallNetwork(): void {
    this.generateWallPaths()
    this.group.destroyChildren()
    
    this.wallPaths.forEach((path) => {
      if (path.points && path.points.length >= 4) {
        const wallLine = new Konva.Line({
          points: path.points,
          stroke: ViewerConfig.WALL.COLOR,
          strokeWidth: !this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS,
          lineCap: 'square',
          lineJoin: 'miter' ,
          closed: false,
          listening: true,
        })

        this._addWallInteraction(wallLine, path)
        this.group.add(wallLine)
      }
    })

    if (this.showNodes) {
      this.group.add(this.groupNode)
      this.drawNodes()
    }
  }

  setShowNodes(showNodes: boolean): void {
    this.showNodes = showNodes
  }

  /**
   * Sinh đường dẫn tường để vẽ
   */
  generateWallPaths(): WallPath[] {
    const paths: WallPath[] = []
    const processedEdges = new Set<string>()

    for (const [edgeId, edge] of this.edges) {
      if (!processedEdges.has(edgeId)) {
        const startNode = this.nodes.get(edge.startNode)
        const endNode = this.nodes.get(edge.endNode)
        
        if (startNode && endNode) {
          paths.push({
            points: [startNode.x, startNode.y, endNode.x, endNode.y],
            closed: false,
            type: 'wall',
            originalData: edge.originalData,
            depth: edge.depth,
          })
          processedEdges.add(edgeId)
        }
      }
    }
    
    this.wallPaths = paths
    return paths
  }

  /**
   * Thêm tường vào đồ thị
   */
  addWall(wall: RawWall, index: string | number): void {
    if (!wall.transform || !wall.dimensions) return

    const transformData = MathUtils.extractTransformData(wall.transform) as TransformData
    const width = wall.dimensions[0] * ViewerConfig.COMMON.SCALE

    const endpoints = this._calculateWallEndpoints(
      transformData.posX,
      transformData.posZ,
      width,
      transformData.rotation,
    )

    const startNode = this._addOrMergeNode(endpoints.startX, endpoints.startY)
    const endNode = this._addOrMergeNode(endpoints.endX, endpoints.endY)

    this._addEdge(startNode, endNode, endpoints, wall)
  }

  /**
   * Thêm edge vào đồ thị
   */
  private _addEdge(startNode: WallNode, endNode: WallNode, endpoints: WallEndpoints, wall: RawWall): void {
    const edgeId = wall.id
    const length = MathUtils.calculateDistance(
      endpoints.startX,
      endpoints.startY,
      endpoints.endX,
      endpoints.endY,
    )
    const depth = Math.max(
      wall.dimensions[2] * ViewerConfig.COMMON.SCALE,
      ViewerConfig.WALL.THICKNESS,
    )

    this.edges.set(edgeId, {
      id: edgeId,
      startNode: startNode.id,
      endNode: endNode.id,
      type: 'wall',
      length: length,
      depth: depth,
      originalData: wall,
    })

    startNode.connections.push(edgeId)
    endNode.connections.push(edgeId)
  }

  /**
   * Tính toán tọa độ hai đầu mút của tường
   */
  private _calculateWallEndpoints(posX: number, posY: number, width: number, rotation: number): WallEndpoints {
    const halfWidth = width / 2
    const radians = (rotation * Math.PI) / 180

    return {
      startX: posX - halfWidth * Math.cos(radians),
      startY: posY - halfWidth * Math.sin(radians),
      endX: posX + halfWidth * Math.cos(radians),
      endY: posY + halfWidth * Math.sin(radians),
    }
  }

  /**
   * Thêm node mới hoặc merge với node gần đó
   */
  private _addOrMergeNode(x: number, y: number): WallNode {
    for (const [nodeId, node] of this.nodes) {
      const distance = MathUtils.calculateDistance(node.x, node.y, x, y)
      if (distance <= this.detectionRadius) {
        node.x = (node.x + x) / 2
        node.y = (node.y + y) / 2
        return node
      }
    }

    const nodeId = `node_${this.nodes.size}`
    const node: WallNode = {
      id: nodeId,
      x: x,
      y: y,
      connections: [],
    }

    this.nodes.set(nodeId, node)
    return node
  }

  /**
   * Lấy danh sách tất cả nodes
   */
  getNodes(): WallNode[] {
    return Array.from(this.nodes.values())
  }

  /**
   * Vẽ các node kết nối
   */
  drawNodes(): void {
    this.groupNode.destroyChildren()
    const nodes = Array.from(this.nodes.values())
    
    nodes.forEach((node) => {
      const nodeCircle = new Konva.Circle({
        x: node.x,
        y: node.y,
        radius: ViewerConfig.NODE.RADIUS,
        fill: ViewerConfig.NODE.COLOR,
        stroke: ViewerConfig.NODE.STROKE_COLOR,
        strokeWidth: ViewerConfig.NODE.STROKE_WIDTH,
        listening: true,
        draggable: true,
      })

      this._addNodeInteraction(nodeCircle, node)
      this.groupNode.add(nodeCircle)
    })
    
    this.groupNode.visible(this.showNodes)
    this.groupNode.moveToTop()
  }

  /**
   * Cập nhật vị trí node và các edge liên quan
   */
  updateNodePosition(nodeId: string, newX: number, newY: number): void {
    const node = this.nodes.get(nodeId)
    if (!node) return

    if (this.selectedEdgeId) {
      const selectedEdge = this.edges.get(this.selectedEdgeId)
      if (selectedEdge && (selectedEdge.startNode === nodeId || selectedEdge.endNode === nodeId)) {
        this._updateSelectedEdgeNode(nodeId, newX, newY)
      }
    } else {
      this._updateAllConnectedEdges(nodeId, newX, newY)
    }
  }

  /**
   * Cập nhật node của edge được chọn
   */
  private _updateSelectedEdgeNode(nodeId: string, newX: number, newY: number): void {
    const selectedEdge = this.edges.get(this.selectedEdgeId!)
    if (!selectedEdge) return

    const node = this.nodes.get(nodeId)
    if (!node) return

    node.x = newX
    node.y = newY
    this._updateEdgeLength(this.selectedEdgeId!)
  }

  /**
   * Cập nhật độ dài của edge
   */
  private _updateEdgeLength(edgeId: string): void {
    const edge = this.edges.get(edgeId)
    if (!edge) return

    const startNode = this.nodes.get(edge.startNode)
    const endNode = this.nodes.get(edge.endNode)

    if (startNode && endNode) {
      edge.length = MathUtils.calculateDistance(startNode.x, startNode.y, endNode.x, endNode.y)
    }
  }

  /**
   * Cập nhật tất cả edges kết nối với node
   */
  private _updateAllConnectedEdges(nodeId: string, newX: number, newY: number): void {
    const node = this.nodes.get(nodeId)
    if (!node) return

    node.x = newX
    node.y = newY

    node.connections.forEach((edgeId) => {
      this._updateEdgeLength(edgeId)
    })
  }

  /**
   * Cập nhật lại tường khi node di chuyển
   */
  updateWallsAfterNodeMove(): void {
    this.generateWallPaths()
    this.drawWallNetwork()
    this.group.draw()
  }

  /**
   * Lấy edge được chọn
   */
  getSelectedEdge(): WallEdge | null {
    return this.selectedEdgeId ? this.edges.get(this.selectedEdgeId) || null : null
  }

  createWallBorder(startX: number, startY: number, endX: number, endY: number, width: number): Konva.Line {
    const points = this.renderPoint(startX, startY, endX, endY, width)
    
    return new Konva.Line({
      points,
      stroke: '#347deb',
      strokeWidth: 1,
      closed: true,
      fill: '#2a6beb3d',
    })
  }

  renderPoint(startX: number, startY: number, endX: number, endY: number, width: number): number[] {
    const dx = endX - startX
    const dy = endY - startY
    const length = Math.sqrt(dx * dx + dy * dy)
    const offsetX = (width * dy) / length / 2
    const offsetY = (width * -dx) / length / 2

    return [
      startX + offsetX,
      startY + offsetY,
      endX + offsetX,
      endY + offsetY,
      endX - offsetX,
      endY - offsetY,
      startX - offsetX,
      startY - offsetY,
    ]
  }

  /**
   * Thêm tooltip cho node
   */
  private _addNodeInteraction(nodeCircle: Konva.Circle, node: WallNode): void {
    let isDragging = false

    nodeCircle.on('mouseenter', () => {
      nodeCircle.on('mousedown', () => {
        console.log('mousedown', node)
        const nodeX = node.x
        const nodeY = node.y
        const wallConnections = node.connections
        
        wallConnections.forEach((wallId) => {
          const wall = this.getWallById(wallId)
          if (wall) {
            const wallStartX = wall.points[0]
            const wallStartY = wall.points[1]
            const wallEndX = wall.points[2]
            const wallEndY = wall.points[3]

            const drawingWall = this.createWallBorder(
              wallStartX,
              wallStartY,
              wallEndX,
              wallEndY,
              ViewerConfig.WALL.DRAWING_THICKNESS,
            )
            this.group.add(drawingWall)
            
            if (wallStartX === nodeX && wallStartY === nodeY) {
              this.drawingWalls.push({
                wallData: wall,
                drawingWall: drawingWall,
                type: 'START',
              })
            } else if (wallEndX === nodeX && wallEndY === nodeY) {
              this.drawingWalls.push({
                wallData: wall,
                drawingWall: drawingWall,
                type: 'END',
              })
            }
          }
        })
      })

      nodeCircle.on('dragmove', () => {
        const newPos = nodeCircle.position()
        this.drawingWalls.forEach((item) => {
          if (item.type === 'START') {
            const wallPoints = this.renderPoint(
              newPos.x,
              newPos.y,
              item.wallData.points[2],
              item.wallData.points[3],
              ViewerConfig.WALL.DRAWING_THICKNESS,
            )
            item.drawingWall.points(wallPoints)
          } else if (item.type === 'END') {
            const wallPoints = this.renderPoint(
              item.wallData.points[0],
              item.wallData.points[1],
              newPos.x,
              newPos.y,
              ViewerConfig.WALL.DRAWING_THICKNESS,
            )
            item.drawingWall.points(wallPoints)
          }
        })
      })

      nodeCircle.on('dragend', () => {
        isDragging = false

        const selectedEdge = this.getSelectedEdge()
        const isSelectedNode = selectedEdge && (selectedEdge.startNode === node.id || selectedEdge.endNode === node.id)

        nodeCircle.fill(isSelectedNode ? ViewerConfig.COLORS.SELECTED : ViewerConfig.NODE.COLOR)
        nodeCircle.radius(ViewerConfig.NODE.RADIUS)

        const finalPos = nodeCircle.position()
        this.updateNodePosition(node.id, finalPos.x, finalPos.y)
        this.updateWallsAfterNodeMove()

        console.log(`Node ${node.id} đã được di chuyển đến (${finalPos.x.toFixed(2)}, ${finalPos.y.toFixed(2)})`)
        this.eventBus.emit('node-move', {
          nodeId: node.id,
          newX: finalPos.x,
          newY: finalPos.y,
        } as NodeMoveEvent)
      })

      nodeCircle.on('mouseenter', () => {
        if (!isDragging) {
          this.stage.container().style.cursor = 'grab'
        }
      })

      nodeCircle.on('mouseleave', () => {
        if (!isDragging) {
          this.stage.container().style.cursor = 'default'
        }
      })
    })

    nodeCircle.on('mouseup', () => {
      console.log('mouseup', node)
      this.drawingWalls.forEach((item) => {
        item.drawingWall.destroy()
      })
      this.drawingWalls = []
    })
  }

  /**
   * Lấy wall theo id
   */
  getWallById(id: string): WallPath | null {
    return this.wallPaths.find((wall) => wall.originalData?.id === id) || null
  }

  private _createStartWall(lastPos: Point | null = null): void {
    const localPos = lastPos || MathUtils.getPointerPositionRelativeToGroup(this.stage, this.group)
    const wallStartX = localPos?.x ?? 0
    const wallStartY = localPos?.y ?? 0
    const wallEndX = localPos?.x ?? 0
    const wallEndY = localPos?.y ?? 0
    
    this.createWallForm.startX = wallStartX
    this.createWallForm.startY = wallStartY
    
    const drawingWall = this.createWallBorder(
      wallStartX,
      wallStartY,
      wallEndX + 10,
      wallEndY + 10,
      ViewerConfig.WALL.DRAWING_THICKNESS,
    )
    drawingWall.visible(false)
    this.group.add(drawingWall)
    this.createWallForm.currentWall = drawingWall
    this.createWallForm.drawingWalls.push(drawingWall)
  }

  private _createWallSnap(): Point {
    const localPos = MathUtils.getPointerPositionRelativeToGroup(this.stage, this.group)
    let snapPos: Point = { x: localPos?.x ?? 0, y: localPos?.y ?? 0 }
    const snapDistance = ViewerConfig.NODE.SNAP_DISTANCE

    const nodes = this.groupNode.children
    for (const node of nodes) {
      const distance = MathUtils.calculateDistance(node.x(), node.y(), localPos?.x ?? 0, localPos?.y ?? 0)

      if (distance <= snapDistance) {
        snapPos = { x: node.x(), y: node.y() }
        return snapPos
      }
    }

    const groupRotation = this.group.getParent()?.rotation() || 0
    const radians = (groupRotation * Math.PI) / 180

    const dx = snapPos.x - this.createWallForm.startX!
    const dy = snapPos.y - this.createWallForm.startY!

    const length = Math.sqrt(dx * dx + dy * dy)
    const currentAngle = Math.atan2(dy, dx)
    const adjustedAngle = currentAngle - radians
    const snapAngle = Math.round(adjustedAngle / (Math.PI / 2)) * (Math.PI / 2)
    const finalAngle = snapAngle + radians

    const snappedEndX = this.createWallForm.startX! + length * Math.cos(finalAngle)
    const snappedEndY = this.createWallForm.startY! + length * Math.sin(finalAngle)

    const distanceToSnap = MathUtils.calculateDistance(
      snapPos.x,
      snapPos.y,
      snappedEndX,
      snappedEndY,
    )
    const snapThreshold = ViewerConfig.NODE.SNAP_DISTANCE

    if (distanceToSnap <= snapThreshold) {
      snapPos = { x: snappedEndX, y: snappedEndY }
    }
    
    return snapPos
  }

  createNewWall(): void {
    if (this.createWallForm.isCreate) {
      this.stage.container().style.cursor = 'crosshair'
      
      this.stage.on('mousedown', () => {
        if (this.createWallForm.isCreate && !this.createWallForm.currentWall) {
          console.log('createNewWall: ', this.createWallForm)
          this._createStartWall()
        } else {
          if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
            this.createRealWall()
          }
        }
      })

      this.stage.on('mousemove', () => {
        if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
          this.createWallForm.currentWall.visible(true)
          const snapPos = this._createWallSnap()
          const wallPoints = this.renderPoint(
            this.createWallForm.startX!,
            this.createWallForm.startY!,
            snapPos.x,
            snapPos.y,
            ViewerConfig.WALL.DRAWING_THICKNESS,
          )
          this.createWallForm.currentWall.points(wallPoints)
          this.createWallForm.endX = snapPos.x
          this.createWallForm.endY = snapPos.y
        }
      })

      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          this._cancelCreateWall()
        }
      })
    } else {
      this.stage.off('mousedown')
    }
  }

  private _cancelCreateWall(): void {
    this.createWallForm.isCreate = false
    if (this.createWallForm.currentWall) {
      this.createWallForm.currentWall.destroy()
    }
    this.createWallForm.drawingWalls = []
    this.createWallForm.startX = null
    this.createWallForm.startY = null
    this.createWallForm.endX = null
    this.createWallForm.endY = null
    this.stage.container().style.cursor = 'default'
  }

  createRealWall(): void {
    console.log('createRealWall: ', this.createWallForm)
    
    const createWallForm = this.createWallForm
    const startNode = this._addOrMergeNode(createWallForm.startX!, createWallForm.startY!)
    const endNode = this._addOrMergeNode(createWallForm.endX!, createWallForm.endY!)
    
    const length = MathUtils.calculateDistance(
      this.createWallForm.startX!,
      this.createWallForm.startY!,
      this.createWallForm.endX!,
      this.createWallForm.endY!,
    )
    const depth = ViewerConfig.WALL.THICKNESS
    const edgeId = `WALL-${this.edges.size + 1}`
    
    this.edges.set(edgeId, {
      id: edgeId,
      startNode: startNode.id,
      endNode: endNode.id,
      type: 'wall',
      length: length,
      depth: depth,
      originalData: null,
    })

    startNode.connections.push(edgeId)
    endNode.connections.push(edgeId)
    this.drawWallNetwork()
    this._createStartWall({ x: createWallForm.endX!, y: createWallForm.endY! })
  }

  /**
   * Thêm interaction cho wall
   */
  private _addWallInteraction(wallLine: Konva.Line, path: WallPath): void {
    let wallId: string | null = null
    
    for (const [edgeId, edge] of this.edges) {
      const startNode = this.nodes.get(edge.startNode)
      const endNode = this.nodes.get(edge.endNode)
      if (startNode && endNode) {
        const edgePoints = [startNode.x, startNode.y, endNode.x, endNode.y]
        if (JSON.stringify(edgePoints) === JSON.stringify(path.points)) {
          wallId = edgeId
          break
        }
      }
    }

    if (!wallId) return

    (wallLine as any).wallId = wallId

    wallLine.on('mouseenter', () => {
      this.stage.container().style.cursor = 'pointer'
      wallLine.strokeWidth((!this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS) + 2)
      this.stage.batchDraw()
    })

    wallLine.on('mouseleave', () => {
      this.stage.container().style.cursor = 'default'
      wallLine.strokeWidth(!this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS)
      this.stage.batchDraw()
    })

    wallLine.on('click', () => {
      this.selectWall(wallId!)
    })
  }

  /**
   * Chọn wall
   */
  selectWall(wallId: string): void {
    if (this.selectedWallId) {
      this.deselectWall()
    }

    this.selectedWallId = wallId
    console.log(`Wall ${wallId} được chọn`)

    this._highlightSelectedWall()

    if (this.onWallSelectCallback) {
      this.onWallSelectCallback(wallId)
    }
  }

  /**
   * Bỏ chọn wall
   */
  deselectWall(): void {
    if (this.selectedWallId) {
      this._unhighlightSelectedWall()
      this.selectedWallId = null
      console.log('Wall đã được bỏ chọn')
    }
  }

  /**
   * Highlight wall được chọn
   */
  private _highlightSelectedWall(): void {
    this.group.children.forEach((child: Konva.Node) => {
      if ((child as any).wallId === this.selectedWallId) {
        (child as any).stroke('#dc2626')
        (child as any).strokeWidth((!this.isFixedDepth ? (child as any).depth : ViewerConfig.WALL.THICKNESS) + 3)
      }
    })
    this.stage.batchDraw()
  }

  /**
   * Bỏ highlight wall được chọn
   */
  private _unhighlightSelectedWall(): void {
    this.group.children.forEach((child: Konva.Node) => {
      if ((child as any).wallId === this.selectedWallId) {
        (child as any).stroke(ViewerConfig.WALL.COLOR)
        (child as any).strokeWidth(!this.isFixedDepth ? (child as any).depth : ViewerConfig.WALL.THICKNESS)
      }
    })
    this.stage.batchDraw()
  }

  /**
   * Set callback khi wall được chọn
   */
  setWallSelectCallback(callback: (wallId: string) => void): void {
    this.onWallSelectCallback = callback
  }

  /**
   * Lấy ID của wall được chọn
   */
  getSelectedWallId(): string | null {
    return this.selectedWallId
  }
}