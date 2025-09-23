import Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'

interface RawFurniture {
  transform: number[] | Float32Array
  dimensions: number[] // [width, height, depth] (m)
  category?: Record<string, unknown>
  [key: string]: unknown
}

interface TransformData {
  posX: number
  posZ: number
  rotation: number
}

interface Dimensions {
  width: number
  depth: number
}

interface FurnitureStyle {
  fill: string
  stroke: string
  strokeWidth: number
}

type FurnitureType = 'chair' | 'table' | 'sofa' | 'bed' | 'cabinet' | 'storage' | 'unknown'

export class FurnitureRenderer {
  private data: RawFurniture[]
  private group: Konva.Group
  private objects: unknown[]

  constructor(data: RawFurniture[], group: Konva.Group) {
    this.data = data
    this.group = group
    this.objects = []
  }

  /**
   * Vẽ nội thất
   */
  drawFurniture(objects: RawFurniture[]): void {
    this.group.destroyChildren() // Xóa nội thất cũ

    if (!objects) return

    objects.forEach((obj, index) => {
      if (obj.transform && obj.dimensions) {
        const transformData = MathUtils.extractTransformData(obj.transform) as TransformData
        const dimensions: Dimensions = {
          width: obj.dimensions[0] * 100,
          depth: obj.dimensions[2] * 100,
        }

        const objType: FurnitureType = obj.category ? Object.keys(obj.category)[0] as FurnitureType : 'unknown'

        // Vẽ theo loại nội thất
        if (objType === 'chair') {
          this._drawChair(transformData, dimensions, obj)
        } else {
          this._drawGenericFurniture(transformData, dimensions, objType, obj)
        }
      }
    })

    // Sắp xếp thứ tự hiển thị
    this.group.children.forEach((child: Konva.Node) => {
      if (child.attrs.key !== 'CHAIR_GROUP') {
        child.moveToTop()
      } else {
        child.moveToBottom()
      }
    })

    this.group.children.forEach((child: Konva.Node) => {
      if (child?.attrs.originalData?.category?.television) {
        child.moveToTop()
      }
    })
  }

  /**
   * Vẽ ghế ngồi
   */
  private _drawChair(transformData: TransformData, dimensions: Dimensions, obj: RawFurniture): void {
    const chairGroup = new Konva.Group({
      x: transformData.posX,
      y: transformData.posZ,
      rotation: transformData.rotation,
      key: 'CHAIR_GROUP',
      priority: MathUtils.getTopDownPriority(obj.transform),
      originalData: obj,
    })

    // Vẽ mặt ghế
    const chairSeat = new Konva.Rect({
      x: -dimensions.width / 2,
      y: -dimensions.depth / 2,
      width: dimensions.width,
      height: dimensions.depth,
      fill: '#ffffff',
      stroke: ViewerConfig.COLORS.FURNITURE,
      strokeWidth: 1,
      cornerRadius: 2,
    })

    // Vẽ tựa lưng ghế
    const chairBackrest = new Konva.Rect({
      x: -dimensions.width / 2,
      y: dimensions.depth * 0.3,
      width: dimensions.width,
      height: 0.5,
      fill: '#ffffff',
      stroke: ViewerConfig.COLORS.FURNITURE,
      strokeWidth: 1,
      cornerRadius: 15,
    })

    chairGroup.add(chairSeat)
    chairGroup.add(chairBackrest)
    this.group.add(chairGroup)
  }

  /**
   * Vẽ nội thất chung
   */
  private _drawGenericFurniture(
    transformData: TransformData, 
    dimensions: Dimensions, 
    objType: FurnitureType, 
    obj: RawFurniture
  ): void {
    // Định nghĩa style cho từng loại nội thất
    const furnitureStyles: Record<FurnitureType, FurnitureStyle> = {
      table: { fill: '#ffffff', stroke: '#9ca3af', strokeWidth: 2 },
      sofa: { fill: '#f9fafb', stroke: '#4b5563', strokeWidth: 2 },
      bed: { fill: '#ffffff', stroke: '#4b5563', strokeWidth: 2 },
      cabinet: { fill: '#f3f4f6', stroke: '#6b7280', strokeWidth: 1.5 },
      storage: { fill: '#f3f4f6', stroke: '#6b7280', strokeWidth: 1.5 },
      chair: { fill: '#ffffff', stroke: '#9ca3af', strokeWidth: 1.5 }, // fallback
      unknown: { fill: '#ffffff', stroke: '#9ca3af', strokeWidth: 1.5 },
    }

    const style = furnitureStyles[objType] || furnitureStyles.unknown

    // Vẽ hình chữ nhật đại diện cho nội thất
    const furniture = new Konva.Rect({
      x: transformData.posX,
      y: transformData.posZ,
      width: dimensions.width,
      height: dimensions.depth,
      fill: style.fill,
      stroke: style.stroke,
      strokeWidth: style.strokeWidth,
      cornerRadius: 3,
      rotation: transformData.rotation,
      offsetX: dimensions.width / 2,
      offsetY: dimensions.depth / 2,
      key: 'FURNITURE_GROUP',
      priority: MathUtils.getTopDownPriority(obj.transform),
      originalData: obj,
    })

    this.group.add(furniture)
  }
}