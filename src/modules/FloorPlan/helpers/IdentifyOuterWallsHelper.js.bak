import Konva from 'konva'
import { HelperUtils } from '../utils/HelperUtils'
import { MathUtils } from '../utils/MathUtils'
import { ViewerConfig } from '../constants/ViewerConfig'
import _ from 'lodash'
import { DataManager } from '../store/DataManager'
export class IdentifyOuterWallsHelper {
  constructor(stage) {
    this.stage = stage
    this.dataManager = DataManager.getInstance()
    this.group = new Konva.Group()
    this.mainLayer = null
    this.allWalls = []
    this.outerWalls = {
      maxX: [],
      minX: [],
      maxY: [],
      minY: [],
    }
    // Thêm biến loading để theo dõi trạng thái xử lý
    this.loading = false
    this.init()
  }

  init() {
    this.mainLayer = this.getMainLayer()
    this.mainLayer.add(this.group)
    this.getAllWalls()
    this.loading = true
    this.getOuterWallsBounds()
    this.dataManager.setState('outerWalls', this.outerWalls)
  }
  getMainLayer() {
    const mainLayer = this.stage.findOne('.mainLayer')
    return mainLayer
  }
  getAllWalls() {
    const wallGroup = this.stage.findOne('.wallsGroup')
    this.allWalls = wallGroup.children
  }
  setOuterWalls(outerWalls, type) {
    const checkExist = this.outerWalls[type].find((wall) => wall.wallId == outerWalls.wallId)
    if (!checkExist) {
      this.outerWalls[type].push(outerWalls)
    }
  }
  /**
   * Tìm và xác định các tường ngoài cùng của floor plan
   * Sử dụng thuật toán quét từng pixel để tìm tường giao cắt
   */
  async getOuterWallsBounds() {
    try {
      // Lấy bounding box của floorPlanGroup (tọa độ toàn cục)
      const floorPlanGroup = this.mainLayer.findOne('.floorPlanGroup')
      if (!floorPlanGroup) {
        console.warn('Không tìm thấy floorPlanGroup')
        this.loading = false
        return
      }

      const bbox = floorPlanGroup.getClientRect()

      // Chuyển các tọa độ bounding box về local coordinate của floorPlanGroup
      const toLocal = floorPlanGroup.getAbsoluteTransform().copy().invert()

      // Tính các góc của bounding box trong local coordinates
      const topLeft = toLocal.point({ x: bbox.x, y: bbox.y })
      const topRight = toLocal.point({ x: bbox.x + bbox.width, y: bbox.y })
      const bottomLeft = toLocal.point({ x: bbox.x, y: bbox.y + bbox.height })

      // Tối ưu hóa: Tăng step size để giảm số lần lặp
      // Thay vì quét từng pixel, quét theo khoảng cách lớn hơn
      const stepX = Math.max(5, Math.floor((topRight.x - topLeft.x) / 100)) // Tối thiểu 5px, tối đa 100 lần quét
      const stepY = Math.max(5, Math.floor((-bottomLeft.y + topLeft.y) / 100)) // Tối thiểu 5px, tối đa 100 lần quét
      // const stepX = 5
      // const stepY = 5

      console.log(`Quét với stepX: ${stepX}, stepY: ${stepY}`)

      // Cache các tường đã tìm thấy để tránh tìm lại
      const foundWallsX = new Set()
      const foundWallsY = new Set()

      // Xử lý đường ngang (quét theo trục Y) - tìm tường maxX và minX
      await this.scanHorizontalLines(topLeft, topRight, bottomLeft, stepY, foundWallsX)

      // Xử lý đường dọc (quét theo trục X) - tìm tường maxY và minY
      await this.scanVerticalLines(topLeft, topRight, bottomLeft, stepX, foundWallsY)

      console.log('Hoàn thành tìm tường ngoài cùng:', this.outerWalls)
    } catch (error) {
      console.error('Lỗi trong quá trình tìm tường ngoài cùng:', error)
    } finally {
      // Đảm bảo loading luôn được set về false khi hoàn thành
      this.loading = false
      console.log('Trạng thái loading đã được set về false')
    }
  }

  /**
   * Quét các đường ngang để tìm tường ngoài cùng theo hướng X
   */
  async scanHorizontalLines(topLeft, topRight, bottomLeft, stepY, foundWalls) {
    const totalSteps = Math.floor((-bottomLeft.y + topLeft.y) / stepY)
    console.log(`Bắt đầu quét ${totalSteps} đường ngang`)

    for (let i = 0; i < totalSteps; i++) {
      const y = -topLeft.y + i * stepY
      const points = [topLeft.x, y, topRight.x, y]

      // Tìm tường ngoài cùng theo hướng maxX và minX
      const maxXWall = this.findOutermostWall(points, 'maxX')
      if (maxXWall && !foundWalls.has(maxXWall.wallId)) {
        // maxXWall.stroke('#00ff00')
        this.setOuterWalls(maxXWall, 'maxX')
        foundWalls.add(maxXWall.wallId)
      }

      const minXWall = this.findOutermostWall(points, 'minX')
      if (minXWall && !foundWalls.has(minXWall.wallId)) {
        // minXWall.stroke('#00ff00')
        this.setOuterWalls(minXWall, 'minX')
        foundWalls.add(minXWall.wallId)
      }
    }
  }

  /**
   * Quét các đường dọc để tìm tường ngoài cùng theo hướng Y
   */
  async scanVerticalLines(topLeft, topRight, bottomLeft, stepX, foundWalls) {
    const totalSteps = Math.floor((topRight.x - topLeft.x) / stepX)
    console.log(`Bắt đầu quét ${totalSteps} đường dọc`)

    for (let i = 0; i < totalSteps; i++) {
      const x = topLeft.x + i * stepX
      const points = [x, -topLeft.y, x, -bottomLeft.y]

      const maxYWall = this.findOutermostWall(points, 'maxY')
      if (maxYWall && !foundWalls.has(maxYWall.wallId)) {
        // maxYWall.stroke('#00ff00')
        this.setOuterWalls(maxYWall, 'maxY')
        foundWalls.add(maxYWall.wallId)
      }

      const minYWall = this.findOutermostWall(points, 'minY')
      if (minYWall && !foundWalls.has(minYWall.wallId)) {
        // minYWall.stroke('#00ff00')
        this.setOuterWalls(minYWall, 'minY')
        foundWalls.add(minYWall.wallId)
      }
    }
  }
  /**
   * Tìm tường ngoài cùng theo hướng chỉ định
   * @param {Array} points - Điểm của đường quét [x1, y1, x2, y2]
   * @param {string} direction - Hướng tìm kiếm: 'maxX', 'minX', 'maxY', 'minY'
   * @returns {Konva.Line|null} Tường ngoài cùng hoặc null nếu không tìm thấy
   */
  findOutermostWall(points, direction) {
    let outermostWall = null
    let maxDistance = 0

    // Tối ưu hóa: Lọc tường hợp lệ trước khi xử lý
    const validWalls = this.allWalls.filter((wall) => {
      // Bỏ qua các group không phải tường
      if (wall.attrs.name === 'nodesGroup') return false

      // Chỉ xử lý các tường có wallId chứa 'WALL'
      if (!wall?.wallId?.includes('WALL')) return false

      return true
    })

    // Xử lý từng tường hợp lệ
    for (const wall of validWalls) {
      const wallPoints = _.cloneDeep(wall.points())

      // Mở rộng tường một chút để dễ dàng phát hiện giao cắt
      // Xử lý cho trường hợp wall nằm vuông góc với trục Y (wall dọc)
      if (Math.abs(wallPoints[1] - wallPoints[3]) <= 1) {
        wallPoints[1] = wallPoints[1] - 5
        wallPoints[3] = wallPoints[3] + 5
      }

      // Xử lý cho trường hợp wall nằm vuông góc với trục X (wall ngang)
      if (Math.abs(wallPoints[0] - wallPoints[2]) <= 1) {
        wallPoints[0] = wallPoints[0] - 5
        wallPoints[2] = wallPoints[2] + 5
      }

      // Kiểm tra giao cắt giữa đường quét và tường
      const isIntersects = MathUtils.lineIntersectsLine(
        points[0],
        -points[1],
        points[2],
        -points[3],
        wallPoints[0],
        wallPoints[1],
        wallPoints[2],
        wallPoints[3],
      )

      if (isIntersects) {
        // Tính khoảng cách từ tường đến biên của floor plan
        const distances = this.getWallLineStageDistances({ wallLine: wall })

        // So sánh khoảng cách theo hướng chỉ định
        let currentDistance = 0
        let shouldUpdate = false

        switch (direction) {
          case 'maxX':
            currentDistance = distances.maxX
            shouldUpdate = maxDistance === 0 || currentDistance < maxDistance
            break
          case 'minX':
            currentDistance = distances.minX
            shouldUpdate = maxDistance === 0 || currentDistance < maxDistance
            break
          case 'maxY':
            currentDistance = distances.maxY
            shouldUpdate = maxDistance === 0 || currentDistance < maxDistance
            break
          case 'minY':
            currentDistance = distances.minY
            shouldUpdate = maxDistance === 0 || currentDistance < maxDistance
            break
        }

        // Cập nhật tường ngoài cùng nếu khoảng cách nhỏ hơn
        if (shouldUpdate) {
          maxDistance = currentDistance
          outermostWall = wall
        }
      }
    }

    return outermostWall
  }
  /**
   * Tính khoảng cách từ tường đến biên của floor plan (4 hướng: minX, maxX, minY, maxY)
   * @param {Konva.Line} wallLine - Đối tượng Konva.Line đại diện cho tường
   * @returns {{ minX: number, maxX: number, minY: number, maxY: number }} Khoảng cách đến 4 biên
   */
  getWallLineStageDistances({ wallLine }) {
    // Kiểm tra tính hợp lệ của wallLine
    if (!wallLine || typeof wallLine.points !== 'function') {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0 }
    }

    const points = wallLine.points()
    if (!Array.isArray(points) || points.length < 4) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0 }
    }

    // Tìm min/max X/Y của các điểm của tường
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity

    // Tối ưu hóa: Chỉ duyệt qua các điểm X và Y một lần
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i]
      const y = points[i + 1]

      // Cập nhật min/max X
      if (x < minX) minX = x
      if (x > maxX) maxX = x

      // Cập nhật min/max Y
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }

    // Lấy floorPlanGroup từ stage
    const floorPlanGroup = this.stage.findOne('.floorPlanGroup')
    if (!floorPlanGroup) {
      return { minX: 0, maxX: 0, minY: 0, maxY: 0 }
    }

    // Lấy bounding box của floor plan
    const floorClientRect = floorPlanGroup.getClientRect({ relativeTo: this.stage })

    // Tính toán các biên của floor plan
    const floorClientRectMinX = floorClientRect.x
    const floorClientRectMaxX = floorClientRect.x + floorClientRect.width
    const floorClientRectMinY = floorClientRect.y
    const floorClientRectMaxY = floorClientRect.y + floorClientRect.height

    // Tính khoảng cách từ tường đến 4 biên của floor plan
    return {
      minX: minX - floorClientRectMinX, // Khoảng cách đến biên trái
      maxX: floorClientRectMaxX - maxX, // Khoảng cách đến biên phải
      minY: minY - floorClientRectMinY, // Khoảng cách đến biên trên
      maxY: floorClientRectMaxY - maxY, // Khoảng cách đến biên dưới
    }
  }

  /**
   * Kiểm tra xem có đang trong quá trình xử lý không
   * @returns {boolean} true nếu đang loading, false nếu đã hoàn thành
   */
  isLoading() {
    return this.loading
  }

  /**
   * Reset trạng thái loading về false
   * Sử dụng khi cần force stop quá trình xử lý
   */
  resetLoading() {
    this.loading = false
    console.log('Đã reset trạng thái loading')
  }

  /**
   * Lấy danh sách tường ngoài cùng đã tìm được
   * @returns {Object} Object chứa các tường ngoài cùng theo 4 hướng
   */
  getOuterWalls() {
    return this.outerWalls
  }
}
