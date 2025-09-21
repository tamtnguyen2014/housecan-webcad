// ==========OLD JS CODE==========
// import Konva from 'konva'
// import { ViewerConfig } from '../constants/ViewerConfig'
// import { MathUtils } from '../utils/MathUtils'

// export class WindowRenderer {
//   constructor(data, group) {
//     this.data = data
//     this.group = group
//     this.windows = []
//     this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
//   }

//   /**
//    * Vẽ cửa ra vào
//    * @param {Object} door - Dữ liệu cửa
//    */
//   drawWindows(window) {
//     this.windows.forEach((window) => {
//       // Window Rect
//       const originalData = window.originalData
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
//       // Window Line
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

//       // // Vẽ cung mở cửa
//       // console.log('originalData: ', originalData.category.window)
//       // if (originalData.category.window.isOpen) {
//       //   const windowArc = new Konva.Arc({
//       //     x: window.centerX,
//       //     y: window.centerY,
//       //     innerRadius: 0,
//       //     outerRadius: window.width * 0.8,
//       //     angle: 90,
//       //     fill: 'transparent',
//       //     stroke: '#39a5e9',
//       //     strokeWidth: 1.5,
//       //     rotation: door.rotation,
//       //     dash: [4, 4],
//       //   })

//       //   this.group.add(windowArc)
//       // }
//     })
//   }
//   /**
//    * Thêm cửa/cửa sổ vào hệ thống
//    * @param {Object} door - Dữ liệu cửa/cửa sổ
//    * @param {number} index - Chỉ số định danh
//    */
//   addWindow(window, index) {
//     if (!window.transform || !window.dimensions) return

//     const transformData = MathUtils.extractTransformData(window.transform)
//     const width = window.dimensions[0] * ViewerConfig.COMMON.SCALE

//     const endpoints = this._calculateDoorEndpoints(
//       transformData.posX,
//       transformData.posZ,
//       width,
//       transformData.rotation,
//     )
//     // Lưu thông tin cửa/cửa sổ
//     this.windows.push({
//       id: `WINDOW_${index}`,
//       type: 'window',
//       centerX: transformData.posX,
//       centerY: transformData.posZ,
//       startX: endpoints.startX,
//       startY: endpoints.startY,
//       endX: endpoints.endX,
//       endY: endpoints.endY,
//       width: width,
//       rotation: transformData.rotation,
//       originalData: window,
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
