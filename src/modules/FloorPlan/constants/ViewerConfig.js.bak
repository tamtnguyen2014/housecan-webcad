/**
 * Lớp quản lý cấu hình toàn cục cho ứng dụng
 * Chứa tất cả các hằng số về kích thước, màu sắc, và cài đặt hệ thống
 */
export class ViewerConfig {
  /**
   * Cấu hình chung
   */
  static get COMMON() {
    return {
      SCALE: 100,
    }
  }
  static get GRID() {
    return {
      SIZE: 25, // Kích thước ô lưới => 0.25m
    }
  }
  /**
   * Cấu hình canvas chính
   * @returns {Object} Đối tượng chứa kích thước canvas và lưới
   */
  static get CANVAS() {
    return {
      WIDTH: 1200, // Chiều rộng canvas
      HEIGHT: 700, // Chiều cao canvas
      GRID_SIZE: 50, // Kích thước ô lưới
    }
  }

  /**
   * Cấu hình tường
   * @returns {Object} Đối tượng chứa thuộc tính tường
   */
  static get WALL() {
    return {
      THICKNESS: 10, // Độ dày tường (pixel)
      // COLOR: '#b0b0b0', // Màu tường
      COLOR: '#1e3a8a', // Màu tường
      DETECTION_RADIUS: 5, // Phạm vi tìm kiếm node gần nhất (pixel)
      DRAWING_THICKNESS: 10, // Độ dày tường khi vẽ (pixel)
    }
  }

  /**
   * Cấu hình node (điểm kết nối)
   * @returns {Object} Đối tượng chứa thuộc tính node
   */
  static get NODE() {
    return {
      RADIUS: 3, // Bán kính node
      COLOR: '#dc2626', // Màu node
      STROKE_COLOR: '#ffffff', // Màu viền node
      STROKE_WIDTH: 1, // Độ dày viền node
      SNAP_DISTANCE: 15, // Khoảng cách để snap node
    }
  }

  /**
   * Cấu hình dimension helper
   * @returns {Object} Đối tượng chứa thuộc tính dimension
   */
  static get DIMENSION() {
    return {
      LINE_COLOR: '#ff6b35', // Màu đường dimension
      TEXT_COLOR: '#1f2937', // Màu text
      LINE_WIDTH: 1, // Độ dày đường
      FONT_SIZE: 11, // Kích thước font
      FONT_FAMILY: 'Arial', // Font family
      OFFSET_DISTANCE: 20, // Khoảng cách từ object đến dimension line
      ARROW_SIZE: 6, // Kích thước mũi tên
      TEXT_PADDING: 8, // Padding cho text background
      MIN_DIMENSION_LENGTH: 30, // Chiều dài tối thiểu để hiển thị dimension
      EXTENSION_LINE_LENGTH: 8, // Chiều dài đường extension
      TEXT_BACKGROUND_COLOR: '#ffffff', // Màu nền text
      TEXT_BORDER_COLOR: '#ff6b35', // Màu viền text
      TEXT_BORDER_WIDTH: 1, // Độ dày viền text
      TEXT_CORNER_RADIUS: 3, // Bo góc text background
      PRECISION: 2, // Số chữ số thập phân hiển thị
    }
  }

  /**
   * Bảng màu chính của hệ thống
   * @returns {Object} Đối tượng chứa các màu được sử dụng
   */
  static get COLORS() {
    return {
      WALL: '#1e3a8a',
      DOOR: '#ffffff',
      WINDOW: '#0ea5e9',
      FURNITURE: '#6b7280',
      NODE: {
        FILL: '#dc2626',
        STROKE: '#ffffff',
        HOVER: '#ef4444',
      },
      SELECTED: '#fbbf24',
      TRANSFORMER: '#0ea5e9',
      DIMENSION: {
        LINE: '#ff6b35',
        TEXT: '#1f2937',
        BACKGROUND: '#ffffff',
        BORDER: '#ff6b35',
      },
    }
  }
  /**
   * Bảng màu chính của hệ thống
   * @returns {Object} Đối tượng chứa các màu được sử dụng
   */
  static get RENDERING() {
    return {
      WALL_THICKNESS: 8,
      DOOR_WIDTH: 4,
      WINDOW_WIDTH: 3,
      NODE_RADIUS: 5,
      NODE_HOVER_RADIUS: 7,
      NODE_TOLERANCE: 15,
      LABEL_FONT_SIZE: 12,
      MIN_ROOM_AREA: 1, // m²
    }
  }
  /**
   * Cấu hình zoom và scale
   * @returns {Object} Đối tượng chứa giới hạn zoom
   */
  static get ZOOM() {
    return {
      MIN_SCALE: 0.3, // Tỷ lệ zoom tối thiểu
      MAX_SCALE: 3, // Tỷ lệ zoom tối đa
      FACTOR: 1.05, // Hệ số zoom mỗi lần cuộn chuột
      SPEED: 0.1, // Tốc độ zoom
    }
  }
}
