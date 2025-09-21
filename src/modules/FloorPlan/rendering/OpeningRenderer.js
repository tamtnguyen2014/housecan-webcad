// ==========OLD JS CODE==========
// import Konva from 'konva'
// import { ViewerConfig } from '../constants/ViewerConfig'
// import { MathUtils } from '../utils/MathUtils'

// export class OpeningRenderer {
//   constructor(data, group) {
//     this.data = data
//     this.group = group
//     this.openings = []
//     this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
//   }

//   /**
//    * Vẽ cửa ra vào
//    * @param {Object} door - Dữ liệu cửa
//    */
//   drawOpenings(opening) {
//     this.openings.forEach((opening) => {
//       // Opening Rect
//       const originalData = opening.originalData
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
//       // Opening Line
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
//       const doorArc = new Konva.Arc({
//         x: transformData.posX,
//         y: transformData.posZ,
//         innerRadius: 0,
//         outerRadius: width,
//         angle: 30,
//         fill: 'transparent',
//         stroke: '#9ca3af',
//         strokeWidth: 1.5,
//         rotation: rotation,
//         offsetX: width / 2,
//       })
//       this.group.add(doorArc)
//       // console.log('originalData: ', originalData.category.opening)
//       // if (originalData.category.opening.isOpen) {
//       //   const openingArc = new Konva.Arc({
//       //     x: opening.centerX,
//       //     y: opening.centerY,
//       //     innerRadius: 0,
//       //     outerRadius: opening.width * 0.8,
//       //     angle: 90,
//       //     fill: 'transparent',
//       //     stroke: '#39a5e9',
//       //     strokeWidth: 1.5,
//       //     rotation: door.rotation,
//       //     dash: [4, 4],
//       //   })

//       //   this.group.add(openingArc)
//       // }
//     })
//   }
//   /**
//    * Thêm cửa/cửa sổ vào hệ thống
//    * @param {Object} door - Dữ liệu cửa/cửa sổ
//    * @param {number} index - Chỉ số định danh
//    */
//   addOpening(opening, index) {
//     if (!opening.transform || !opening.dimensions) return

//     const transformData = MathUtils.extractTransformData(opening.transform)
//     const width = opening.dimensions[0] * ViewerConfig.COMMON.SCALE

//     const endpoints = this._calculateDoorEndpoints(
//       transformData.posX,
//       transformData.posZ,
//       width,
//       transformData.rotation,
//     )
//     // Lưu thông tin cửa/cửa sổ
//     this.openings.push({
//       id: `OPENING_${index}`,
//       type: 'opening',
//       centerX: transformData.posX,
//       centerY: transformData.posZ,
//       startX: endpoints.startX,
//       startY: endpoints.startY,
//       endX: endpoints.endX,
//       endY: endpoints.endY,
//       width: width,
//       rotation: transformData.rotation,
//       originalData: opening,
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
