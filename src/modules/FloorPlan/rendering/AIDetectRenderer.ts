import Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'
interface AIDetectItem {
    x: number
    z: number
    label?: ImageLabel | string
  }
  
  type ImageLabel = 'switch' | 'air-conditioner' | 'light' | 'outlet' | 'smoke-detection'
  
  export class AIDetectRenderer {
    private data: AIDetectItem[]
    private group: Konva.Group
    // Giữ nguyên thuộc tính hiện có dù chưa dùng tới (phục vụ tương thích)
    private openings: unknown[]
    private isFixedDepth: boolean
  
    constructor(data: AIDetectItem[], group: Konva.Group) {
      this.data = data
      this.group = group
      this.openings = []
      this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
      this.init()
    }
  
    private init(): void {
      const rotation = 22.41781843794658
  
      const imageUrls: Record<ImageLabel, string> = {
        switch: '/icon/switch.png',
        'air-conditioner': '/icon/air-conditioner.png',
        light: '/icon/light.png',
        outlet: '/icon/outlet.png',
        'smoke-detection': '/icon/smoke-detection.png',
      }
  
      this.data.forEach((item) => {
        const x = item.x * 100
        const y = item.z * 100
  
        const imageWidth = 30
        const imageHeight = 30
  
        const nodeImage = new Konva.Image({
          x: x - imageWidth / 2,
          y: y - imageHeight / 2,
          width: imageWidth,
          height: imageHeight,
          draggable: true,
          listening: true,
          rotation: rotation,
          image: undefined,
        })
  
        const label = (item.label as ImageLabel) ?? undefined
        const src = label && imageUrls[label]
  
        if (src) {
          const imageObj = new Image()
          imageObj.src = src
          imageObj.onload = () => {
            nodeImage.image(imageObj)
            this.group.getLayer()?.batchDraw()
          }
        }
  
        const nodeLabel = new Konva.Text({
          x: x + ViewerConfig.NODE.RADIUS + 8,
          y: y - ViewerConfig.NODE.RADIUS / 2,
          text: item.label ?? '',
          fontSize: 12,
          fontFamily: 'Inter, Arial, sans-serif',
          fill: '#222',
          align: 'left',
          verticalAlign: 'middle',
          listening: false,
          rotation: rotation,
        })
  
        this.group.add(nodeImage)
        this.group.add(nodeLabel)
      })
    }
  }