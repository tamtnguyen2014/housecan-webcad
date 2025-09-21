// ==========OLD JS CODE==========
// import Konva from 'konva'
// import { ViewerConfig } from '../constants/ViewerConfig'
// import { MathUtils } from '../utils/MathUtils'

// export class DoorRenderer {
//   constructor(data, group) {
//     this.data = data
//     this.group = group
//     this.doors = []
//     this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
//   }

//   /**
//    * Vẽ cửa ra vào
//    * @param {Object} door - Dữ liệu cửa
//    */
//   drawDoors(door) {
//     this.doors.forEach((door) => {
//       // Door Rect
//       const originalData = door.originalData
//       const transformData = MathUtils.extractTransformData(originalData.transform)
//       const rotation = transformData.rotation
//       const width = originalData.dimensions[0] * 100
//       const depth = !this.isFixedDepth
//         ? Math.max(originalData.dimensions[2] * 100, ViewerConfig.WALL.THICKNESS)
//         : ViewerConfig.WALL.THICKNESS
//       const rect = new Konva.Rect({
//         x: transformData.posX,
//         y: transformData.posZ, // GIỐNG CODE GỐC
//         width: width,
//         height: depth + 1,
//         fill: '#e5e7eb', // Same as background
//         stroke: '#9ca3af',
//         rotation: rotation,
//         offsetX: width / 2,
//         offsetY: (depth + 1) / 2,
//       })
//       this.group.add(rect)
//       // Door Line
//       // const doorGap = new Konva.Line({
//       //   points: [door.startX, door.startY, door.endX, door.endY],
//       //   // stroke: ViewerConfig.COLORS.DOOR,
//       //   fill: '#e5e7eb', // Same as background
//       //   stroke: '#e5e7eb',
//       //   strokeWidth: ViewerConfig.WALL.THICKNESS + 2,
//       //   lineCap: 'square',
//       //   lineJoin: 'square',
//       // })

//       // this.group.add(doorGap)

//       // Vẽ cung mở cửa
//       // if (originalData.category.door.isOpen) {
//       //   const doorArc = new Konva.Arc({
//       //     x: door.centerX,
//       //     y: door.centerY,
//       //     innerRadius: 0,
//       //     outerRadius: door.width * 0.8,
//       //     angle: 90,
//       //     fill: 'transparent',
//       //     stroke: '#9ca3af',
//       //     strokeWidth: 1.5,
//       //     rotation: door.rotation,
//       //     dash: [4, 4],
//       //   })

//       //   this.group.add(doorArc)
//       // }
//     })
//   }
//   /**
//    * Thêm cửa/cửa sổ vào hệ thống
//    * @param {Object} door - Dữ liệu cửa/cửa sổ
//    * @param {number} index - Chỉ số định danh
//    */
//   addDoor(door, index) {
//     if (!door.transform || !door.dimensions) return

//     const transformData = MathUtils.extractTransformData(door.transform)
//     const width = door.dimensions[0] * ViewerConfig.COMMON.SCALE

//     const endpoints = this._calculateDoorEndpoints(
//       transformData.posX,
//       transformData.posZ,
//       width,
//       transformData.rotation,
//     )
//     // Lưu thông tin cửa/cửa sổ
//     this.doors.push({
//       id: `DOOR_${index}`,
//       type: 'door',
//       centerX: transformData.posX,
//       centerY: transformData.posZ,
//       startX: endpoints.startX,
//       startY: endpoints.startY,
//       endX: endpoints.endX,
//       endY: endpoints.endY,
//       width: width,
//       rotation: transformData.rotation,
//       originalData: door,
//     })
//   }
//   /**
//    * Tính toán tọa độ hai đầu mút của cửa
//    * @param {number} posX - Vị trí X trung tâm
//    * @param {number} posY - Vị trí Y trung tâm
//    * @param {number} width - Chiều dài cửa
//    * @param {number} rotation - Góc xoay
//    * @returns {Object} Tọa độ hai đầu cửa
//    */
//   _calculateDoorEndpoints(posX, posY, width, rotation) {
//     const halfWidth = width / 2
//     const radians = (rotation * Math.PI) / 180

//     return {
//       startX: posX - halfWidth * Math.cos(radians),
//       startY: posY - halfWidth * Math.sin(radians),
//       endX: posX + halfWidth * Math.cos(radians),
//       endY: posY + halfWidth * Math.sin(radians),
//     }
//   }
// }
