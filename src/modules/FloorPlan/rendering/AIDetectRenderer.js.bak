// ==========OLD JS CODE==========
// import Konva from 'konva'
// import { ViewerConfig } from '../constants/ViewerConfig'
// import { MathUtils } from '../utils/MathUtils'
// export class AIDetectRenderer {
//   constructor(data, group) {
//     this.data = data
//     this.group = group
//     this.openings = []
//     this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
//     this.init()
//   }
//   init() {
//     const rotation = 22.41781843794658
//     console.log('data:', this.data)
//     this.data.forEach((item) => {
//       const x = item.x * 100
//       const y = item.z * 100

//       // Tạo hình ảnh từ url public/icon/switch.png thay cho nodeCircle
//       // Đặt x, y là tâm của hình ảnh
//       const imageWidth = 30
//       const imageHeight = 30
//       const nodeImage = new Konva.Image({
//         x: x - imageWidth / 2,
//         y: y - imageHeight / 2,
//         width: imageWidth,
//         height: imageHeight,
//         draggable: true,
//         listening: true,
//         rotation: rotation,
//       })
//       const imageUrls = {
//         switch: '/icon/switch.png',
//         'air-conditioner': '/icon/air-conditioner.png',
//         light: '/icon/light.png',
//         outlet: '/icon/outlet.png',
//         'smoke-detection': '/icon/smoke-detection.png',
//       }
//       const imageObj = new window.Image()
//       imageObj.src = imageUrls[item.label]
//       imageObj.onload = () => {
//         nodeImage.image(imageObj)
//         this.group.getLayer()?.batchDraw()
//       }

//       const nodeLabel = new Konva.Text({
//         x: x + ViewerConfig.NODE.RADIUS + 8, // Đặt text bên phải node
//         y: y - ViewerConfig.NODE.RADIUS / 2,
//         text: item.label ?? '',
//         fontSize: 12,
//         fontFamily: 'Inter, Arial, sans-serif',
//         fill: '#222',
//         align: 'left',
//         verticalAlign: 'middle',
//         listening: false,
//         rotation: rotation,
//       })

//       this.group.add(nodeImage)
//       this.group.add(nodeLabel)
//     })
//   }
//   // drawNodes() {
//   //   this.groupNode.destroyChildren() // Xóa node cũ
//   //   const nodes = Array.from(this.nodes.values())
//   //   nodes.forEach((node) => {
//   //     const nodeCircle = new Konva.Circle({
//   //       x: node.x,
//   //       y: node.y,
//   //       radius: ViewerConfig.NODE.RADIUS,
//   //       fill: ViewerConfig.NODE.COLOR,
//   //       stroke: ViewerConfig.NODE.STROKE_COLOR,
//   //       strokeWidth: ViewerConfig.NODE.STROKE_WIDTH,
//   //       listening: true, // Đảm bảo node có thể tương tác
//   //       draggable: true,
//   //     })

//   //     // Thêm tooltip khi hover
//   //     this._addNodeInteraction(nodeCircle, node)
//   //     this.groupNode.add(nodeCircle)
//   //   })
//   //   this.groupNode.visible(this.showNodes)
//   //   // Đảm bảo node layer luôn nằm trên cùng
//   //   this.groupNode.moveToTop()
//   // }
// }

