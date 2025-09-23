// ==========OLD JS CODE==========
// import Konva from 'konva'
// import { ViewerConfig } from '../constants/ViewerConfig'
// import { MathUtils } from '../utils/MathUtils'
// import { EventBus } from '../core/EventBus'
// import { HelperUtils } from '../utils/HelperUtils'

// export class WallRenderer {
//   constructor(data, group, stage) {
//     this.eventBus = EventBus.getInstance()
//     this.stage = stage
//     this.data = data
//     this.group = group
//     this.nodes = new Map() // Map lưu trữ các node (điểm kết nối)
//     this.edges = new Map() // Map lưu trữ các edges (tường | cạnh)
//     this.wallPaths = []
//     this.showNodes = true
//     this.groupNode = new Konva.Group({ name: 'nodesGroup' })
//     this.detectionRadius = ViewerConfig.WALL.DETECTION_RADIUS
//     this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
//     this.drawingWalls = [] // tường đang vẽ
//     this.selectedWallId = null // ID của wall được chọn
//     this.onWallSelectCallback = null // Callback khi wall được chọn
//     this.createWallForm = {
//       isCreate: false,
//       startX: null,
//       startY: null,
//       endX: null,
//       endY: null,
//       currentWall: null,
//       drawingWalls: [],
//     }
//     this.createNewWall()
//   }
//   setCreateWallChangeStatus() {
//     this.createWallForm.isCreate = !this.createWallForm.isCreate
//     this.createNewWall()
//   }
//   /**
//    * Vẽ mạng lưới tường
//    * @param {Array} wallPaths - Mảng đường path tường
//    */
//   drawWallNetwork() {
//     // render wall path list
//     this.generateWallPaths()
//     // Xóa tường cũ
//     this.group.destroyChildren() // Xóa tường cũ
//     this.wallPaths.forEach((path) => {
//       if (path.points && path.points.length >= 4) {
//         const wallLine = new Konva.Line({
//           points: path.points,
//           stroke: ViewerConfig.WALL.COLOR,
//           strokeWidth: !this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS,
//           lineCap: 'square',
//           lineJoin: 'square',
//           closed: false,
//           listening: true, // Cho phép tương tác
//         })

//         // Thêm event listener cho việc click vào wall
//         this._addWallInteraction(wallLine, path)

//         this.group.add(wallLine)
//       }
//     })
//     if (this.showNodes) {
//       this.group.add(this.groupNode)
//       this.drawNodes()
//     }
//   }
//   setShowNodes(showNodes) {
//     this.showNodes = showNodes
//   }
//   /**
//    * Sinh đường dẫn tường để vẽ
//    * @returns {Array} Mảng các đường path cho rendering
//    */
//   generateWallPaths() {
//     const paths = []
//     const processedEdges = new Set()
//     for (let [edgeId, edge] of this.edges) {
//       if (!processedEdges.has(edgeId)) {
//         const startNode = this.nodes.get(edge.startNode)
//         const endNode = this.nodes.get(edge.endNode)
//         paths.push({
//           points: [startNode.x, startNode.y, endNode.x, endNode.y],
//           closed: false,
//           type: 'wall',
//           originalData: edge.originalData,
//           depth: edge.depth,
//         })
//         processedEdges.add(edgeId)
//       }
//     }
//     this.wallPaths = paths
//     return paths
//   }
//   /**
//    * Thêm tường vào đồ thị
//    * @param {Object} wall - Dữ liệu tường từ JSON
//    * @param {string|number} index - Chỉ số định danh tường
//    */
//   addWall(wall, index) {
//     if (!wall.transform || !wall.dimensions) return
//     // Trích xuất dữ liệu biến đổi từ ma trận
//     const transformData = MathUtils.extractTransformData(wall.transform)
//     const width = wall.dimensions[0] * ViewerConfig.COMMON.SCALE // Chiều dài tường
//     // Tính toán hai đầu mút của tường
//     const endpoints = this._calculateWallEndpoints(
//       transformData.posX,
//       transformData.posZ,
//       width,
//       transformData.rotation,
//     )

//     // Thêm hoặc merge các node đầu tường
//     const startNode = this._addOrMergeNode(endpoints.startX, endpoints.startY)
//     const endNode = this._addOrMergeNode(endpoints.endX, endpoints.endY)

//     // Tạo cạnh kết nối hai node
//     this._addEdge(startNode, endNode, endpoints, wall)
//   }
//   /**
//    * Thêm edge vào đồ thị
//    * @param {string|number} index - Chỉ số edge
//    * @param {Object} startNode - Node bắt đầu
//    * @param {Object} endNode - Node kết thúc
//    * @param {Object} endpoints - Tọa độ đầu mút
//    * @param {Object} wall - Dữ liệu tường gốc
//    */
//   _addEdge(startNode, endNode, endpoints, wall) {
//     const edgeId = wall.id
//     const length = MathUtils.calculateDistance(
//       endpoints.startX,
//       endpoints.startY,
//       endpoints.endX,
//       endpoints.endY,
//     )
//     const depth = Math.max(
//       wall.dimensions[2] * ViewerConfig.COMMON.SCALE,
//       ViewerConfig.WALL.THICKNESS,
//     ) // chiều sâu
//     // Tạo edge
//     this.edges.set(edgeId, {
//       id: edgeId,
//       startNode: startNode.id,
//       endNode: endNode.id,
//       type: 'wall',
//       length: length,
//       depth: depth,
//       originalData: wall,
//     })

//     // Cập nhật kết nối của các node
//     startNode.connections.push(edgeId)
//     endNode.connections.push(edgeId)
//   }
//   /**
//    * Tính toán tọa độ hai đầu mút của tường
//    * @param {number} posX - Vị trí X trung tâm
//    * @param {number} posY - Vị trí Y trung tâm
//    * @param {number} width - Chiều dài tường
//    * @param {number} rotation - Góc xoay
//    * @returns {Object} Tọa độ hai đầu tường
//    */
//   _calculateWallEndpoints(posX, posY, width, rotation) {
//     const halfWidth = width / 2
//     const radians = (rotation * Math.PI) / 180

//     return {
//       startX: posX - halfWidth * Math.cos(radians),
//       startY: posY - halfWidth * Math.sin(radians),
//       endX: posX + halfWidth * Math.cos(radians),
//       endY: posY + halfWidth * Math.sin(radians),
//     }
//   }
//   /**
//    * Thêm node mới hoặc merge với node gần đó
//    * @param {number} x - Tọa độ X
//    * @param {number} y - Tọa độ Y
//    * @returns {Object} Node đã thêm hoặc merge
//    */
//   _addOrMergeNode(x, y) {
//     // Kiểm tra có node nào gần đó không
//     for (let [nodeId, node] of this.nodes) {
//       const distance = MathUtils.calculateDistance(node.x, node.y, x, y)
//       if (distance <= this.detectionRadius) {
//         // Merge bằng cách tính trung bình tọa độ
//         node.x = (node.x + x) / 2
//         node.y = (node.y + y) / 2
//         return node
//       }
//     }

//     // Tạo node mới
//     const nodeId = `node_${this.nodes.size}`
//     const node = {
//       id: nodeId,
//       x: x,
//       y: y,
//       connections: [], // Danh sách edge kết nối
//     }

//     this.nodes.set(nodeId, node)
//     return node
//   }
//   /**
//    * Lấy danh sách tất cả nodes
//    * @returns {Array} Mảng các node
//    */
//   getNodes() {
//     return Array.from(this.nodes.values())
//   }
//   /**
//    * Vẽ các node kết nối
//    * @param {Array} nodes - Mảng các node
//    * @param {boolean} showNodes - Có hiển thị node không
//    */
//   drawNodes() {
//     this.groupNode.destroyChildren() // Xóa node cũ
//     const nodes = Array.from(this.nodes.values())
//     nodes.forEach((node) => {
//       const nodeCircle = new Konva.Circle({
//         x: node.x,
//         y: node.y,
//         radius: ViewerConfig.NODE.RADIUS,
//         fill: ViewerConfig.NODE.COLOR,
//         stroke: ViewerConfig.NODE.STROKE_COLOR,
//         strokeWidth: ViewerConfig.NODE.STROKE_WIDTH,
//         listening: true, // Đảm bảo node có thể tương tác
//         draggable: true,
//       })

//       // Thêm tooltip khi hover
//       this._addNodeInteraction(nodeCircle, node)
//       this.groupNode.add(nodeCircle)
//     })
//     this.groupNode.visible(this.showNodes)
//     // Đảm bảo node layer luôn nằm trên cùng
//     this.groupNode.moveToTop()
//   }
//   /**
//    * Cập nhật vị trí node và các edge liên quan (có điều kiện theo edge được chọn)
//    * @param {string} nodeId - ID của node
//    * @param {number} newX - Tọa độ X mới
//    * @param {number} newY - Tọa độ Y mới
//    */
//   updateNodePosition(nodeId, newX, newY) {
//     const node = this.nodes.get(nodeId)
//     if (!node) return
//     // Kiểm tra xem có edge nào được chọn không
//     if (this.selectedEdgeId) {
//       // Chỉ di chuyển nếu node này thuộc về edge được chọn
//       const selectedEdge = this.edges.get(this.selectedEdgeId)
//       if (selectedEdge && (selectedEdge.startNode === nodeId || selectedEdge.endNode === nodeId)) {
//         this._updateSelectedEdgeNode(nodeId, newX, newY)
//       }
//     } else {
//       // Cập nhật bình thường nếu không có edge nào được chọn
//       this._updateAllConnectedEdges(nodeId, newX, newY)
//     }
//   }
//   /**
//    * Cập nhật node của edge được chọn
//    * @param {string} nodeId - ID của node
//    * @param {number} newX - Tọa độ X mới
//    * @param {number} newY - Tọa độ Y mới
//    */
//   _updateSelectedEdgeNode(nodeId, newX, newY) {
//     const selectedEdge = this.edges.get(this.selectedEdgeId)
//     if (!selectedEdge) return

//     const node = this.nodes.get(nodeId)
//     const oldX = node.x
//     const oldY = node.y

//     // Kiểm tra xem có cần tạo node mới không
//     // const shouldCreateNewNode = this._shouldCreateNewNode(nodeId, newX, newY)

//     // if (shouldCreateNewNode) {
//     //   // Tạo node mới cho vị trí mới
//     //   const newNode = this._createNewNode(newX, newY)

//     //   // Cập nhật edge được chọn để sử dụng node mới
//     //   if (selectedEdge.startNode === nodeId) {
//     //     selectedEdge.startNode = newNode.id
//     //   } else {
//     //     selectedEdge.endNode = newNode.id
//     //   }

//     //   // Thêm kết nối mới
//     //   newNode.connections.push(this.selectedEdgeId)

//     //   // Xóa kết nối cũ từ node cũ
//     //   node.connections = node.connections.filter((conn) => conn !== this.selectedEdgeId)

//     //   // Cập nhật độ dài edge
//     //   this._updateEdgeLength(this.selectedEdgeId)

//     //   console.log(
//     //     `Tạo node mới ${newNode.id} tại (${newX.toFixed(2)}, ${newY.toFixed(2)}) cho edge ${this.selectedEdgeId}`,
//     //   )
//     // } else {
//     // Cập nhật vị trí node hiện tại
//     node.x = newX
//     node.y = newY

//     // Chỉ cập nhật edge được chọn
//     this._updateEdgeLength(this.selectedEdgeId)
//     // }
//   } /**
//    * Cập nhật độ dài của edge
//    * @param {string} edgeId - ID của edge
//    */
//   _updateEdgeLength(edgeId) {
//     const edge = this.edges.get(edgeId)
//     if (!edge) return

//     const startNode = this.nodes.get(edge.startNode)
//     const endNode = this.nodes.get(edge.endNode)

//     if (startNode && endNode) {
//       edge.length = MathUtils.calculateDistance(startNode.x, startNode.y, endNode.x, endNode.y)
//     }
//   }
//   /**
//    * Cập nhật tất cả edges kết nối với node
//    * @param {string} nodeId - ID của node
//    * @param {number} newX - Tọa độ X mới
//    * @param {number} newY - Tọa độ Y mới
//    */
//   _updateAllConnectedEdges(nodeId, newX, newY) {
//     const node = this.nodes.get(nodeId)
//     if (!node) return

//     // Cập nhật vị trí node
//     node.x = newX
//     node.y = newY

//     // Cập nhật tất cả edges liên kết với node này
//     node.connections.forEach((edgeId) => {
//       this._updateEdgeLength(edgeId)
//     })
//   }
//   /**
//    * Cập nhật lại tường khi node di chuyển
//    */
//   updateWallsAfterNodeMove() {
//     // Sinh lại wall paths với vị trí node mới
//     const wallPaths = this.generateWallPaths()
//     this.drawWallNetwork(wallPaths)

//     // Vẽ lại canvas
//     // this.redraw()
//     // this.stage.batchDraw()
//     this.group.draw()
//   }
//   /**
//    * Lấy edge được chọn
//    * @returns {Object|null} Edge được chọn hoặc null
//    */
//   getSelectedEdge() {
//     return this.selectedEdgeId ? this.edges.get(this.selectedEdgeId) : null
//   }
//   createWallBorder(startX, startY, endX, endY, width) {
//     // Tạo 4 điểm của hình chữ nhật (theo thứ tự: điểm 1 -> 2 -> 3 -> 4)
//     const points = this.renderPoint(startX, startY, endX, endY, width)
//     // Tạo hình chữ nhật sử dụng Konva.Line
//     const wall = new Konva.Line({
//       points, // Các điểm tạo hình chữ nhật
//       stroke: '#347deb', // Màu viền
//       strokeWidth: 1, // Độ dày viền
//       closed: true, // Khép kín để tạo thành hình
//       fill: '#2a6beb3d', // Không tô màu (rỗng ruột)
//     })
//     return wall // Trả về hình chữ nhật đại diện cho tường
//   }
//   renderPoint(startX, startY, endX, endY, width) {
//     // Tính vector hướng từ điểm đầu đến điểm cuối
//     const dx = endX - startX
//     const dy = endY - startY
//     // Tính độ dài của đoạn thẳng
//     const length = Math.sqrt(dx * dx + dy * dy)
//     // Tính vector vuông góc (đơn vị) và nhân với nửa chiều rộng tường
//     const offsetX = (width * dy) / length / 2
//     const offsetY = (width * -dx) / length / 2
//     const points = [
//       startX + offsetX,
//       startY + offsetY, // Điểm trên bên trái
//       endX + offsetX,
//       endY + offsetY, // Điểm trên bên phải
//       endX - offsetX,
//       endY - offsetY, // Điểm dưới bên phải
//       startX - offsetX,
//       startY - offsetY, // Điểm dưới bên trái
//     ]
//     return points
//   }

//   /**
//    * Thêm tooltip cho node
//    * @param {Konva.Circle} nodeCircle - Hình tròn node
//    * @param {Object} node - Dữ liệu node
//    */
//   _addNodeInteraction(nodeCircle, node) {
//     let isDragging = false

//     nodeCircle.on('mouseenter', () => {
//       // console.log('node: ', node)
//       // console.log(`Node: ${node.connections.length} kết nối`)
//       // // Tạo tooltip hiển thị thông tin node
//       // const tooltip = new Konva.Text({
//       //   x: node.x + 10,
//       //   y: node.y - 10,
//       //   text: `Node: ${node.connections.length} kết nối`,
//       //   fontSize: 12,
//       //   fill: '#1f2937',
//       //   background: '#ffffff',
//       //   padding: 5,
//       // })

//       // this.groupNode.add(tooltip)

//       // // Tự động xóa tooltip sau 2 giây
//       // setTimeout(() => {
//       //   tooltip.destroy()
//       //   this.group.draw()
//       // }, 2000)
//       // Drag start - thay đổi màu khi bắt đầu kéo
//       nodeCircle.on('mousedown', () => {
//         console.log('mousedown', node)
//         const nodeX = node.x
//         const nodeY = node.y
//         const wallConnections = node.connections
//         wallConnections.forEach((wallId) => {
//           const wall = this.getWallById(wallId)
//           console.log('các wall được kết nối với node này: ', wall)
//           // Tạo drawingWalls với các wall được kết nối với node này
//           const wallStartX = wall.points[0]
//           const wallStartY = wall.points[1]
//           const wallEndX = wall.points[2]
//           const wallEndY = wall.points[3]
//           const wallPoints = [wallStartX, wallStartY, wallEndX, wallEndY]

//           const drawingWall = this.createWallBorder(
//             wallStartX,
//             wallStartY,
//             wallEndX,
//             wallEndY,
//             ViewerConfig.WALL.DRAWING_THICKNESS,
//           )
//           this.group.add(drawingWall)
//           if (wallStartX === nodeX && wallStartY === nodeY) {
//             this.drawingWalls.push({
//               wallData: wall,
//               drawingWall: drawingWall,
//               type: 'START',
//             })
//           } else if (wallEndX === nodeX && wallEndY === nodeY) {
//             this.drawingWalls.push({
//               wallData: wall,
//               drawingWall: drawingWall,
//               type: 'END',
//             })
//           }
//         })
//         console.log('this.drawingWalls: ', this.drawingWalls)
//         //   isDragging = true
//         //   nodeCircle.fill(ViewerConfig.NODE.DRAG_COLOR)
//         //   nodeCircle.radius(ViewerConfig.NODE.RADIUS + 2) // Tăng kích thước
//         //   // this.layers.main.draw()
//         //   this.group.draw()
//         // this.drawingWall = new Konva.Line({
//         //   points: [newPos.x, newPos.y, newPos.x, newPos.y],
//         //   stroke: ViewerConfig.WALL.COLOR,
//         //   strokeWidth: ViewerConfig.WALL.THICKNESS,
//         //   lineCap: 'round',
//         //   lineJoin: 'round',
//         // })
//       })

//       // Drag move - cập nhật vị trí node và tường theo thời gian thực
//       nodeCircle.on('dragmove', () => {
//         const newPos = nodeCircle.position()
//         // Cập nhật vị trí của tường đang vẽ
//         this.drawingWalls.forEach((item) => {
//           console.log('item: ', item)
//           if (item.type === 'START') {
//             console.log('item.wallData:', item.wallData)
//             console.log('item.drawingWall:', item.drawingWall)
//             const wallPoints = this.renderPoint(
//               newPos.x,
//               newPos.y,
//               item.wallData.points[2],
//               item.wallData.points[3],
//               ViewerConfig.WALL.DRAWING_THICKNESS,
//             )
//             item.drawingWall.points(wallPoints)
//           } else if (item.type === 'END') {
//             const wallPoints = this.renderPoint(
//               item.wallData.points[0],
//               item.wallData.points[1],
//               newPos.x,
//               newPos.y,
//               ViewerConfig.WALL.DRAWING_THICKNESS,
//             )
//             item.drawingWall.points(wallPoints)
//           }
//         })
//         // Cập nhật vị trí node trong wall graph system
//         // this.updateNodePosition(node.id, newPos.x, newPos.y)
//         // Cập nhật lại tường
//         // this.updateWallsAfterNodeMove()
//       })

//       // Drag end - khôi phục màu và cursor
//       nodeCircle.on('dragend', () => {
//         isDragging = false

//         // Kiểm tra xem node có thuộc edge được chọn không để set màu phù hợp
//         const selectedEdge = this.getSelectedEdge()
//         const isSelectedNode =
//           selectedEdge && (selectedEdge.startNode === node.id || selectedEdge.endNode === node.id)

//         nodeCircle.fill(isSelectedNode ? ViewerConfig.NODE.SELECTED_COLOR : ViewerConfig.NODE.COLOR)
//         nodeCircle.radius(ViewerConfig.NODE.RADIUS) // Khôi phục kích thước

//         const finalPos = nodeCircle.position()

//         // Cập nhật vị trí cuối cùng
//         this.updateNodePosition(node.id, finalPos.x, finalPos.y)

//         // Cập nhật lại tường và phòng
//         this.updateWallsAfterNodeMove()

//         console.log(
//           `Node ${node.id} đã được di chuyển đến (${finalPos.x.toFixed(2)}, ${finalPos.y.toFixed(2)})`,
//         )
//         this.eventBus.emit('node-move', {
//           nodeId: node.id,
//           newX: finalPos.x,
//           newY: finalPos.y,
//         })
//       })

//       // Thay đổi cursor khi hover
//       nodeCircle.on('mouseenter', () => {
//         if (!isDragging) {
//           this.stage.container().style.cursor = 'grab'
//         }
//       })

//       nodeCircle.on('mouseleave', () => {
//         if (!isDragging) {
//           this.stage.container().style.cursor = 'default'
//         }
//       })
//     })
//     nodeCircle.on('mouseup', () => {
//       console.log('mouseup', node)
//       this.drawingWalls.forEach((item) => {
//         item.drawingWall.destroy()
//       })
//       this.drawingWalls = []
//     })
//   }
//   /**
//    * Lấy wall theo id
//    * @param {string} id - ID của wall
//    * @returns {Object|null} Wall được chọn hoặc null
//    */
//   getWallById(id) {
//     const wall = this.wallPaths.find((wall) => wall.originalData.id === id)
//     return wall
//   }
//   _createStartWall(lastPos = null) {
//     const localPos = lastPos || MathUtils.getPointerPositionRelativeToGroup(this.stage, this.group)
//     const wallStartX = localPos.x
//     const wallStartY = localPos.y
//     const wallEndX = localPos.x
//     const wallEndY = localPos.y
//     this.createWallForm.startX = wallStartX
//     this.createWallForm.startY = wallStartY
//     const drawingWall = this.createWallBorder(
//       wallStartX,
//       wallStartY,
//       wallEndX + 10,
//       wallEndY + 10,
//       ViewerConfig.WALL.DRAWING_THICKNESS,
//     )
//     drawingWall.visible(false)
//     this.group.add(drawingWall)
//     this.createWallForm.currentWall = drawingWall
//     this.createWallForm.drawingWalls.push(drawingWall)
//   }
//   _createWallSnap() {
//     const localPos = MathUtils.getPointerPositionRelativeToGroup(this.stage, this.group)
//     let snapPos = { x: localPos.x, y: localPos.y }
//     const snapDistance = ViewerConfig.NODE.SNAP_DISTANCE // Khoảng cách để snap
//     // Lấy tất cả các node từ groupNode
//     const nodes = this.groupNode.children
//     for (let node of nodes) {
//       const distance = MathUtils.calculateDistance(node.x(), node.y(), localPos.x, localPos.y)

//       // Nếu khoảng cách nhỏ hơn ngưỡng snap
//       if (distance <= snapDistance) {
//         snapPos = { x: node.x(), y: node.y() }
//         return snapPos
//       }
//     }
//     const groupRotation = this.group.getParent().getRotation()
//     const radians = (groupRotation * Math.PI) / 180

//     // Tính vector hướng từ điểm bắt đầu đến vị trí chuột
//     const dx = snapPos.x - this.createWallForm.startX
//     const dy = snapPos.y - this.createWallForm.startY

//     // Tính độ dài vector
//     const length = Math.sqrt(dx * dx + dy * dy)

//     // Tính góc hiện tại của vector so với trục x
//     const currentAngle = Math.atan2(dy, dx)

//     // Tính góc sau khi trừ đi góc xoay của group
//     const adjustedAngle = currentAngle - radians

//     // Tính góc gần nhất với 0, 90, 180, 270 độ
//     const snapAngle = Math.round(adjustedAngle / (Math.PI / 2)) * (Math.PI / 2)

//     // Tính lại góc sau khi cộng thêm góc xoay của group
//     const finalAngle = snapAngle + radians

//     // Tính lại vị trí kết thúc dựa trên góc đã snap
//     const snappedEndX = this.createWallForm.startX + length * Math.cos(finalAngle)
//     const snappedEndY = this.createWallForm.startY + length * Math.sin(finalAngle)

//     // Kiểm tra khoảng cách với vị trí chuột để quyết định có snap hay không
//     const distanceToSnap = MathUtils.calculateDistance(
//       snapPos.x,
//       snapPos.y,
//       snappedEndX,
//       snappedEndY,
//     )
//     const snapThreshold = ViewerConfig.NODE.SNAP_DISTANCE

//     // Nếu khoảng cách đủ gần thì sử dụng vị trí đã snap
//     if (distanceToSnap <= snapThreshold) {
//       snapPos = { x: snappedEndX, y: snappedEndY }
//     }
//     return snapPos
//   }
//   createNewWall() {
//     if (this.createWallForm.isCreate) {
//       this.stage.container().style.cursor = 'crosshair'
//       this.stage.on('mousedown', () => {
//         if (this.createWallForm.isCreate && !this.createWallForm.currentWall) {
//           console.log('createNewWall: ', this.createWallForm)
//           this._createStartWall()
//         } else {
//           if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
//             this.createRealWall()
//           }
//         }
//       })
//       this.stage.on('mousemove', () => {
//         if (this.createWallForm.isCreate && this.createWallForm.currentWall) {
//           this.createWallForm.currentWall.visible(true)
//           // Kiểm tra khoảng cách với các node hiện có
//           let snapPos = this._createWallSnap()
//           const wallPoints = this.renderPoint(
//             this.createWallForm.startX,
//             this.createWallForm.startY,
//             snapPos.x,
//             snapPos.y,
//             ViewerConfig.WALL.DRAWING_THICKNESS,
//           )
//           this.createWallForm.currentWall.points(wallPoints)
//           this.createWallForm.endX = snapPos.x
//           this.createWallForm.endY = snapPos.y
//         }
//       })
//       // Xử lý ESC thì huỷ tạo tường
//       window.addEventListener('keydown', (e) => {
//         if (e.key === 'Escape') {
//           this._cancelCreateWall()
//         }
//       })
//     } else {
//       this.stage.off('mousedown')
//     }
//   }
//   _cancelCreateWall() {
//     this.createWallForm.isCreate = false
//     if (this.createWallForm.currentWall) {
//       this.createWallForm.currentWall.destroy()
//     }
//     this.createWallForm.drawingWalls = []
//     this.createWallForm.startX = null
//     this.createWallForm.startY = null
//     this.createWallForm.endX = null
//     this.createWallForm.endY = null
//     this.stage.container().style.cursor = 'default'
//   }
//   createRealWall() {
//     console.log('createRealWall: ', this.createWallForm)
//     console.log('this.nodes: ', this.nodes)
//     console.log('this.edges: ', this.edges)
//     console.log('this.wallPaths: ', this.wallPaths)
//     // Tạo Edge

//     // Tạo Node
//     // Kiểm tra có node ở vị trí startX, startY không
//     // Thêm hoặc merge các node đầu tường
//     const createWallForm = this.createWallForm
//     const startNode = this._addOrMergeNode(createWallForm.startX, createWallForm.startY)
//     const endNode = this._addOrMergeNode(createWallForm.endX, createWallForm.endY)
//     // Tạo edge
//     const length = MathUtils.calculateDistance(
//       this.createWallForm.startX,
//       this.createWallForm.startY,
//       this.createWallForm.endX,
//       this.createWallForm.endY,
//     )
//     const depth = ViewerConfig.WALL.THICKNESS
//     const edgeId = `WALL-${this.edges.size + 1}`
//     this.edges.set(edgeId, {
//       id: edgeId,
//       startNode: startNode.id,
//       endNode: endNode.id,
//       type: 'wall',
//       length: length,
//       depth: depth,
//       originalData: null,
//     })
//     // Cập nhật kết nối của các node
//     startNode.connections.push(edgeId)
//     endNode.connections.push(edgeId)
//     this.drawWallNetwork()
//     this._createStartWall({ x: createWallForm.endX, y: createWallForm.endY })
//   }
//   /**
//    * Thêm interaction cho wall
//    */
//   _addWallInteraction(wallLine, path) {
//     // Tìm edge tương ứng với path này
//     let wallId = null
//     for (let [edgeId, edge] of this.edges) {
//       const startNode = this.nodes.get(edge.startNode)
//       const endNode = this.nodes.get(edge.endNode)
//       if (startNode && endNode) {
//         const edgePoints = [startNode.x, startNode.y, endNode.x, endNode.y]
//         if (JSON.stringify(edgePoints) === JSON.stringify(path.points)) {
//           wallId = edgeId
//           break
//         }
//       }
//     }

//     if (!wallId) return

//     // Lưu wallId vào wallLine để sử dụng sau
//     wallLine.wallId = wallId

//     // Thêm hover effect
//     wallLine.on('mouseenter', () => {
//       this.stage.container().style.cursor = 'pointer'
//       wallLine.strokeWidth((!this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS) + 2)
//       this.stage.batchDraw()
//     })

//     wallLine.on('mouseleave', () => {
//       this.stage.container().style.cursor = 'default'
//       wallLine.strokeWidth(!this.isFixedDepth ? path.depth : ViewerConfig.WALL.THICKNESS)
//       this.stage.batchDraw()
//     })

//     // Thêm click event
//     wallLine.on('click', () => {
//       this.selectWall(wallId)
//     })
//   }

//   /**
//    * Chọn wall
//    */
//   selectWall(wallId) {
//     // Bỏ chọn wall cũ
//     if (this.selectedWallId) {
//       this.deselectWall()
//     }

//     // Chọn wall mới
//     this.selectedWallId = wallId
//     console.log(`Wall ${wallId} được chọn`)

//     // Highlight wall được chọn
//     this._highlightSelectedWall()

//     // Gọi callback nếu có
//     if (this.onWallSelectCallback) {
//       this.onWallSelectCallback(wallId)
//     }
//   }

//   /**
//    * Bỏ chọn wall
//    */
//   deselectWall() {
//     if (this.selectedWallId) {
//       this._unhighlightSelectedWall()
//       this.selectedWallId = null
//       console.log('Wall đã được bỏ chọn')
//     }
//   }

//   /**
//    * Highlight wall được chọn
//    */
//   _highlightSelectedWall() {
//     this.group.children.forEach((child) => {
//       if (child.wallId === this.selectedWallId) {
//         child.stroke('#dc2626') // Màu đỏ cho wall được chọn
//         child.strokeWidth((!this.isFixedDepth ? child.depth : ViewerConfig.WALL.THICKNESS) + 3)
//       }
//     })
//     this.stage.batchDraw()
//   }

//   /**
//    * Bỏ highlight wall được chọn
//    */
//   _unhighlightSelectedWall() {
//     this.group.children.forEach((child) => {
//       if (child.wallId === this.selectedWallId) {
//         child.stroke(ViewerConfig.WALL.COLOR)
//         child.strokeWidth(!this.isFixedDepth ? child.depth : ViewerConfig.WALL.THICKNESS)
//       }
//     })
//     this.stage.batchDraw()
//   }

//   /**
//    * Set callback khi wall được chọn
//    */
//   setWallSelectCallback(callback) {
//     this.onWallSelectCallback = callback
//   }

//   /**
//    * Lấy ID của wall được chọn
//    */
//   getSelectedWallId() {
//     return this.selectedWallId
//   }
// }
