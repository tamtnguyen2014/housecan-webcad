// =========================== MathUtils Old JS Code ===========================
// import { ViewerConfig } from '../constants/ViewerConfig'

// /**
//  * Lớp chứa các hàm tiện ích toán học
//  * Xử lý tính toán hình học, ma trận và các phép toán không gian
//  */
// export class MathUtils {
//   /**
//    * Tính khoảng cách giữa hai điểm
//    * @param {number} x1 - Tọa độ x điểm 1
//    * @param {number} y1 - Tọa độ y điểm 1
//    * @param {number} x2 - Tọa độ x điểm 2
//    * @param {number} y2 - Tọa độ y điểm 2
//    * @returns {number} Khoảng cách Euclidean
//    */
//   static calculateDistance(x1, y1, x2, y2) {
//     return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2))
//   }

//   /**
//    * Tính diện tích đa giác bằng công thức Shoelace
//    * @param {Array} points - Mảng tọa độ [x1, y1, x2, y2, ...]
//    * @returns {number} Diện tích đa giác (pixel²)
//    */
//   static calculatePolygonArea(points) {
//     let area = 0
//     for (let i = 0; i < points.length - 2; i += 2) {
//       const x1 = points[i]
//       const y1 = points[i + 1]
//       const x2 = points[i + 2] || points[0]
//       const y2 = points[i + 3] || points[1]
//       area += x1 * y2 - x2 * y1
//     }
//     return Math.abs(area) / 2
//   }

//   /**
//    * Tính tâm hình học của đa giác
//    * @param {Array} points - Mảng tọa độ đỉnh đa giác
//    * @returns {Object} Tọa độ tâm {x, y}
//    */
//   static calculatePolygonCenter(points) {
//     let x = 0,
//       y = 0,
//       count = 0
//     for (let i = 0; i < points.length; i += 2) {
//       x += points[i]
//       y += points[i + 1]
//       count++
//     }
//     return { x: x / count, y: y / count }
//   }

//   /**
//    * Kiểm tra điểm có nằm trong đa giác không (thuật toán ray casting)
//    * @param {number} x - Tọa độ x điểm kiểm tra
//    * @param {number} y - Tọa độ y điểm kiểm tra
//    * @param {Array} polygon - Mảng tọa độ đỉnh đa giác
//    * @returns {boolean} True nếu điểm nằm trong đa giác
//    */
//   static isPointInPolygon(x, y, polygon) {
//     let inside = false
//     for (let i = 0, j = polygon.length - 2; i < polygon.length; j = i, i += 2) {
//       const xi = polygon[i],
//         yi = polygon[i + 1]
//       const xj = polygon[j],
//         yj = polygon[j + 1]

//       if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
//         inside = !inside
//       }
//     }
//     return inside
//   }

//   /**
//    * Trích xuất góc xoay từ ma trận biến đổi
//    * @param {Array} matrix - Ma trận biến đổi 4x4
//    * @returns {number} Góc xoay theo độ
//    */
//   static getRotationFromMatrix(matrix) {
//     const m00 = matrix[0]
//     const m10 = matrix[4]
//     const rad = Math.atan2(m10, m00)
//     return rad * (180 / Math.PI)
//   }

//   /**
//    * Trích xuất dữ liệu biến đổi từ ma trận transform
//    * @param {Array} transform - Ma trận biến đổi từ file JSON
//    * @returns {Object} Đối tượng chứa vị trí và góc xoay
//    */
//   static extractTransformData(transform) {
//     return {
//       posX: transform[12] * 100, // Vị trí X (chuyển từ m sang cm)
//       posY: transform[13] * 100, // Vị trí Y (thêm góc y, chuyển từ m sang cm)
//       posZ: -transform[14] * 100, // Vị trí Z (đảo chiều Y)
//       rotation: (Math.atan2(transform[8], transform[10]) * 180) / Math.PI, // Góc xoay
//     }
//   }
//   static getTopDownPriority(transform) {
//     const worldY = transform[13] // vị trí theo trục Y (dòng thứ 2, cột 4)
//     return -worldY // càng thấp thì càng gần camera nhìn từ trên
//   }
//   /**
//    * Lấy vị trí con trỏ theo global (toàn Stage)
//    * @param {Konva.Stage} stage - Stage
//    * @param {Konva.Group} group - Group
//    * @returns {Object|null} Vị trí con trỏ theo local trong group hoặc null
//    */
//   static getPointerPositionRelativeToGroup(stage, group) {
//     // Lấy vị trí con trỏ theo global (toàn Stage)
//     const pointerPos = stage.getPointerPosition()
//     if (!pointerPos) return null

//     // Dùng hàm chuyển đổi tọa độ toàn cục về local trong group
//     const transform = group.getAbsoluteTransform().copy().invert()
//     const localPos = transform.point(pointerPos)

//     return localPos
//   }
//   /**
//    * Lấy vị trí con trỏ ở stage
//    * @param {Konva.Stage} stage - Stage
//    * @param {Konva.Group} group - Group
//    * @returns {Object|null} Vị trí con trỏ theo local trong group hoặc null
//    */
//   static getPointerPositionRelativeToStage(stage) {
//     // Lấy vị trí con trỏ theo global (toàn Stage)
//     const pointerPosition = stage.getPointerPosition()
//     if (!pointerPosition) return null
//     return pointerPosition
//   }
//   /**
//    * Kiểm tra xem 2 đoạn thẳng có cắt nhau hay không
//    * Sử dụng công thức toán học để tính giao điểm
//    * @param {number} x1, y1 - Tọa độ điểm đầu đoạn thẳng 1
//    * @param {number} x2, y2 - Tọa độ điểm cuối đoạn thẳng 1
//    * @param {number} x3, y3 - Tọa độ điểm đầu đoạn thẳng 2
//    * @param {number} x4, y4 - Tọa độ điểm cuối đoạn thẳng 2
//    * @returns {boolean} - true nếu 2 đoạn thẳng cắt nhau
//    */
//   static lineIntersectsLine(x1, y1, x2, y2, x3, y3, x4, y4) {
//     // Tính mẫu số của công thức giao điểm
//     // Nếu mẫu số = 0 thì 2 đường thẳng song song hoặc trùng nhau
//     const denominator = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1)

//     if (denominator === 0) {
//       return false // Không có giao điểm
//     }

//     // Tính các tham số ua, ub để xác định vị trí giao điểm
//     // ua, ub phải nằm trong khoảng [0,1] để giao điểm nằm trên cả 2 đoạn thẳng
//     const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denominator
//     const ub = ((x2 - x1) * (y1 - y3) - (y2 - y1) * (x1 - x3)) / denominator

//     // Kiểm tra xem giao điểm có nằm trên cả 2 đoạn thẳng không
//     return ua >= 0 && ua <= 1 && ub >= 0 && ub <= 1
//   }
// }
