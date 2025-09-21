import * as Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'

interface RawWindow {
  transform: number[] | Float32Array
  dimensions: number[] // [width, height, depth] (m)
  category?: {
    window?: {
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

interface WindowEndpoints {
  startX: number
  startY: number
  endX: number
  endY: number
}

interface WindowRecord {
  id: string
  type: 'window'
  centerX: number
  centerY: number
  startX: number
  startY: number
  endX: number
  endY: number
  width: number
  rotation: number
  originalData: RawWindow
}

export class WindowRenderer {
  private data: RawWindow[]
  private group: Konva.Group
  private windows: WindowRecord[]
  private isFixedDepth: boolean

  constructor(data: RawWindow[], group: Konva.Group) {
    this.data = data
    this.group = group
    this.windows = []
    this.isFixedDepth = true // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
  }

  /**
   * Vẽ tất cả cửa sổ đã được thêm qua addWindow
   */
  drawWindows(_window?: unknown): void {
    this.windows.forEach((window) => {
      const originalData = window.originalData
      const transformData = MathUtils.extractTransformData(originalData.transform) as TransformData
      const rotation = transformData.rotation
      const width = originalData.dimensions[0] * 100
      const depth = !this.isFixedDepth
        ? Math.max((originalData.dimensions[2] ?? 0) * 100, ViewerConfig.WALL.THICKNESS)
        : ViewerConfig.WALL.THICKNESS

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

      // Có thể bật lại logic mở/đóng cửa sổ nếu cần
      // if (originalData.category?.window?.isOpen) {
      //   const windowArc = new Konva.Arc({
      //     x: window.centerX,
      //     y: window.centerY,
      //     innerRadius: 0,
      //     outerRadius: window.width * 0.8,
      //     angle: 90,
      //     fill: 'transparent',
      //     stroke: '#39a5e9',
      //     strokeWidth: 1.5,
      //     rotation: rotation,
      //     dash: [4, 4],
      //   })
      //   this.group.add(windowArc)
      // }
    })
  }

  /**
   * Thêm cửa sổ vào danh sách để vẽ
   */
  addWindow(window: RawWindow, index: string | number): void {
    if (!window || !window.transform || !window.dimensions || window.dimensions.length < 1) return

    const transformData = MathUtils.extractTransformData(window.transform) as TransformData
    const width = window.dimensions[0] * ViewerConfig.COMMON.SCALE

    const endpoints = this._calculateDoorEndpoints(
      transformData.posX,
      transformData.posZ,
      width,
      transformData.rotation,
    )

    // Lưu thông tin cửa sổ
    this.windows.push({
      id: `WINDOW_${index}`,
      type: 'window',
      centerX: transformData.posX,
      centerY: transformData.posZ,
      startX: endpoints.startX,
      startY: endpoints.startY,
      endX: endpoints.endX,
      endY: endpoints.endY,
      width: width,
      rotation: transformData.rotation,
      originalData: window,
    })
  }

  /**
   * Tính toán tọa độ hai đầu mút của cửa sổ
   */
  private _calculateDoorEndpoints(posX: number, posY: number, width: number, rotation: number): WindowEndpoints {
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