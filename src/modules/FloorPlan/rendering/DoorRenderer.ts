import  Konva from 'konva'
import { ViewerConfig } from '../constants/ViewerConfig'
import { MathUtils } from '../utils/MathUtils'

interface RawDoor {
  transform: number[] | Float32Array
  dimensions: number[] // [width, height, depth] (m)
  [key: string]: unknown
}

interface TransformData {
  posX: number
  posZ: number
  rotation: number
}

interface DoorEndpoints {
  startX: number
  startY: number
  endX: number
  endY: number
}

interface DoorRecord {
  id: string
  type: 'door'
  centerX: number
  centerY: number
  startX: number
  startY: number
  endX: number
  endY: number
  width: number
  rotation: number
  originalData: RawDoor
}

export class DoorRenderer {
  private data: RawDoor[]
  private group: Konva.Group
  private doors: DoorRecord[]
  private isFixedDepth: boolean

  constructor(data: RawDoor[], group: Konva.Group) {
    this.data = data
    this.group = group
    this.doors = []
    this.isFixedDepth = true
  }

  /**
   * Vẽ tất cả cửa đã được thêm qua addDoor
   */
  drawDoors(_door?: unknown): void {
    this.doors.forEach((door) => {
      const originalData = door.originalData
      const transformData = MathUtils.extractTransformData(originalData.transform ) as TransformData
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
        fill: '#e5e7eb',
        stroke: '#9ca3af',
        rotation: rotation,
        offsetX: width / 2,
        offsetY: (depth + 1) / 2,
      })

      this.group.add(rect)
      // Cung mở cửa có thể bật lại nếu cần, dựa theo isOpen trong originalData
    })
  }

  /**
   * Thêm cửa vào danh sách để vẽ
   */
  addDoor(door: RawDoor, index: number): void {
    if (!door || !door.transform || !door.dimensions || door.dimensions.length < 1) return

    const transformData = MathUtils.extractTransformData(door.transform) as TransformData
    const width = door.dimensions[0] * ViewerConfig.COMMON.SCALE

    const endpoints = this._calculateDoorEndpoints(
      transformData.posX,
      transformData.posZ,
      width,
      transformData.rotation,
    )

    this.doors.push({
      id: `DOOR_${index}`,
      type: 'door',
      centerX: transformData.posX,
      centerY: transformData.posZ,
      startX: endpoints.startX,
      startY: endpoints.startY,
      endX: endpoints.endX,
      endY: endpoints.endY,
      width: width,
      rotation: transformData.rotation,
      originalData: door,
    })
  }

  /**
   * Tính toán tọa độ hai đầu mút của cửa
   */
  private _calculateDoorEndpoints(posX: number, posY: number, width: number, rotation: number): DoorEndpoints {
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