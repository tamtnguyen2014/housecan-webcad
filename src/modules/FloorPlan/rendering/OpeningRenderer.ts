import * as Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'

interface RawOpening {
  transform: number[] | Float32Array
  dimensions: number[] // [width, height, depth] (m)
  category?: {
    opening?: {
      isOpen?: boolean
    }
  }
  [key: string]: unknown
}

interface TransformData {
  posX: number
  posZ: number
  rotation: number
}

interface OpeningEndpoints {
  startX: number
  startY: number
  endX: number
  endY: number
}

interface OpeningRecord {
  id: string
  type: 'opening'
  centerX: number
  centerY: number
  startX: number
  startY: number
  endX: number
  endY: number
  width: number
  rotation: number
  originalData: RawOpening
}

export class OpeningRenderer {
  private data: RawOpening[]
  private group: Konva.Group
  private openings: OpeningRecord[]
  private isFixedDepth: boolean

  constructor(data: RawOpening[], group: Konva.Group) {
    this.data = data
    this.group = group
    this.openings = []
    this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
  }

  /**
   * Vẽ tất cả opening đã được thêm qua addOpening
   */
  drawOpenings(_opening?: unknown): void {
    this.openings.forEach((opening) => {
      const originalData = opening.originalData
      const transformData = MathUtils.extractTransformData(originalData.transform) as TransformData
      const rotation = transformData.rotation
      const width = originalData.dimensions[0] * 100
      const depth = !this.isFixedDepth
        ? Math.max((originalData.dimensions[2] ?? 0) * 100, ViewerConfig.WALL.THICKNESS)
        : ViewerConfig.WALL.THICKNESS

      // Vẽ hình chữ nhật đại diện cho opening
      const rect = new Konva.Rect({
        x: transformData.posX,
        y: transformData.posZ,
        width: width,
        height: depth + 1,
        fill: '#e5e7eb', // Same as background
        stroke: '#9ca3af',
        rotation: rotation,
        offsetX: width / 2,
        offsetY: (depth + 1) / 2,
      })
      this.group.add(rect)

      // Vẽ cung mở cửa (luôn hiển thị)
      const doorArc = new Konva.Arc({
        x: transformData.posX,
        y: transformData.posZ,
        innerRadius: 0,
        outerRadius: width,
        angle: 30,
        fill: 'transparent',
        stroke: '#9ca3af',
        strokeWidth: 1.5,
        rotation: rotation,
        offsetX: width / 2,
      })
      this.group.add(doorArc)

      // Có thể bật lại logic mở/đóng cửa nếu cần
      // if (originalData.category?.opening?.isOpen) {
      //   const openingArc = new Konva.Arc({
      //     x: opening.centerX,
      //     y: opening.centerY,
      //     innerRadius: 0,
      //     outerRadius: opening.width * 0.8,
      //     angle: 90,
      //     fill: 'transparent',
      //     stroke: '#39a5e9',
      //     strokeWidth: 1.5,
      //     rotation: rotation,
      //     dash: [4, 4],
      //   })
      //   this.group.add(openingArc)
      // }
    })
  }

  /**
   * Thêm opening vào danh sách để vẽ
   */
  addOpening(opening: RawOpening, index: number): void {
    if (!opening || !opening.transform || !opening.dimensions || opening.dimensions.length < 1) return

    const transformData = MathUtils.extractTransformData(opening.transform) as TransformData
    const width = opening.dimensions[0] * ViewerConfig.COMMON.SCALE

    const endpoints = this._calculateDoorEndpoints(
      transformData.posX,
      transformData.posZ,
      width,
      transformData.rotation,
    )

    // Lưu thông tin opening
    this.openings.push({
      id: `OPENING_${index}`,
      type: 'opening',
      centerX: transformData.posX,
      centerY: transformData.posZ,
      startX: endpoints.startX,
      startY: endpoints.startY,
      endX: endpoints.endX,
      endY: endpoints.endY,
      width: width,
      rotation: transformData.rotation,
      originalData: opening,
    })
  }

  /**
   * Tính toán tọa độ hai đầu mút của opening
   */
  private _calculateDoorEndpoints(posX: number, posY: number, width: number, rotation: number): OpeningEndpoints {
    const halfWidth = width / 2
    const radians = (rotation * Math.PI) / 180

    return {
      startX: posX - halfWidth * Math.cos(radians),
      startY: posY - halfWidth * Math.sin(radians),
      endX: posX + halfWidth * Math.cos(radians),
      endY: posY + halfWidth * Math.sin(radians),
    }
  }
}