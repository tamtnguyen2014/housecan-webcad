/**
 * Lớp quản lý cấu hình toàn cục cho ứng dụng
 * Chứa tất cả các hằng số về kích thước, màu sắc, và cài đặt hệ thống
 */

// Type definitions for configuration objects
// Export interfaces for Rollup TypeScript plugin compatibility
export interface CommonConfig {
  readonly SCALE: number;
}

export interface GridConfig {
  readonly MIN_MODULE: number; // Minimum module value (mm)
  readonly MAX_MODULE: number; // Maximum module value (mm)
  readonly MODULE_INCREMENT: number; // Step size for module (mm)
  readonly DEFAULT_MODULE: number; // Default module value (mm)
}

export interface CanvasConfig {
  readonly WIDTH: number;
  readonly HEIGHT: number;
  readonly GRID_SIZE: number;
}

export interface WallConfig {
  readonly THICKNESS: number;
  readonly COLOR: string;
  readonly DETECTION_RADIUS: number;
  readonly DRAWING_THICKNESS: number;
}

export interface NodeConfig {
  readonly RADIUS: number;
  readonly COLOR: string;
  readonly STROKE_COLOR: string;
  readonly STROKE_WIDTH: number;
  readonly SNAP_DISTANCE: number;
}

export interface DimensionConfig {
  readonly LINE_COLOR: string;
  readonly TEXT_COLOR: string;
  readonly LINE_WIDTH: number;
  readonly FONT_SIZE: number;
  readonly FONT_FAMILY: string;
  readonly OFFSET_DISTANCE: number;
  readonly ARROW_SIZE: number;
  readonly TEXT_PADDING: number;
  readonly MIN_DIMENSION_LENGTH: number;
  readonly EXTENSION_LINE_LENGTH: number;
  readonly TEXT_BACKGROUND_COLOR: string;
  readonly TEXT_BORDER_COLOR: string;
  readonly TEXT_BORDER_WIDTH: number;
  readonly TEXT_CORNER_RADIUS: number;
  readonly PRECISION: number;
}

export interface NodeColors {
  readonly FILL: string;
  readonly STROKE: string;
  readonly HOVER: string;
}

export interface DimensionColors {
  readonly LINE: string;
  readonly TEXT: string;
  readonly BACKGROUND: string;
  readonly BORDER: string;
}

export interface ColorsConfig {
  readonly WALL: string;
  readonly DOOR: string;
  readonly WINDOW: string;
  readonly FURNITURE: string;
  readonly NODE: NodeColors;
  readonly SELECTED: string;
  readonly TRANSFORMER: string;
  readonly DIMENSION: DimensionColors;
}

export interface RenderingConfig {
  readonly WALL_THICKNESS: number;
  readonly DOOR_WIDTH: number;
  readonly WINDOW_WIDTH: number;
  readonly NODE_RADIUS: number;
  readonly NODE_HOVER_RADIUS: number;
  readonly NODE_TOLERANCE: number;
  readonly LABEL_FONT_SIZE: number;
  readonly MIN_ROOM_AREA: number;
}

export interface ZoomConfig {
  readonly MIN_SCALE: number;
  readonly MAX_SCALE: number;
  readonly STEP_PERCENTAGE: number; // Step zoom theo phần trăm (5% hoặc 10%)
  readonly FACTOR: number;
  readonly SPEED: number;
}

export class ViewerConfig {
  /**
   * Cấu hình chung
   */
  public static get COMMON(): CommonConfig {
    return {
      SCALE: 100,
    };
  }

  public static get GRID(): GridConfig {
    return {
      MIN_MODULE: 900, // Minimum module value (mm)
      MAX_MODULE: 1200, // Maximum module value (mm)
      MODULE_INCREMENT: 5, // Step size (mm)
      DEFAULT_MODULE: 900, // Default module value (mm)
    };
  }

  /**
   * Cấu hình canvas chính
   * @returns {Object} Đối tượng chứa kích thước canvas và lưới
   */
  public static get CANVAS(): CanvasConfig {
    return {
      WIDTH: 1200, // Chiều rộng canvas
      HEIGHT: 700, // Chiều cao canvas
      GRID_SIZE: 100, // Kích thước ô lưới
    };
  }

  /**
   * Cấu hình tường
   * @returns {Object} Đối tượng chứa thuộc tính tường
   */
  public static get WALL(): WallConfig {
    return {
      THICKNESS: 12, // Độ dày tường (pixel)
      COLOR: '#B4B4B4', // Màu tường
      DETECTION_RADIUS: 5, // Phạm vi tìm kiếm node gần nhất (pixel)
      DRAWING_THICKNESS: 10, // Độ dày tường khi vẽ (pixel)
    };
  }

  /**
   * Cấu hình node (điểm kết nối)
   * @returns {Object} Đối tượng chứa thuộc tính node
   */
  public static get NODE(): NodeConfig {
    return {
      RADIUS: 3, // Bán kính node
      COLOR: '#dc2626', // Màu node
      STROKE_COLOR: '#ffffff', // Màu viền node
      STROKE_WIDTH: 1, // Độ dày viền node
      SNAP_DISTANCE: 0.3, // Khoảng cách để snap node
    };
  }

  /**
   * Cấu hình dimension helper
   * @returns {Object} Đối tượng chứa thuộc tính dimension
   */
  public static get DIMENSION(): DimensionConfig {
    return {
      LINE_COLOR: '#ff6b35', // Màu đường dimension
      TEXT_COLOR: '#1f2937', // Màu text
      LINE_WIDTH: 1, // Độ dày đường
      FONT_SIZE: 25, // Kích thước font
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
    };
  }

  /**
   * Bảng màu chính của hệ thống
   * @returns {Object} Đối tượng chứa các màu được sử dụng
   */
  public static get COLORS(): ColorsConfig {
    return {
      WALL: '#B4B4B4',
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
    };
  }

  /**
   * Cấu hình rendering
   * @returns {Object} Đối tượng chứa cấu hình rendering
   */
  public static get RENDERING(): RenderingConfig {
    return {
      WALL_THICKNESS: 8,
      DOOR_WIDTH: 4,
      WINDOW_WIDTH: 3,
      NODE_RADIUS: 5,
      NODE_HOVER_RADIUS: 7,
      NODE_TOLERANCE: 15,
      LABEL_FONT_SIZE: 12,
      MIN_ROOM_AREA: 1, // m²
    };
  }

  /**
   * Cấu hình zoom và scale
   * @returns {Object} Đối tượng chứa giới hạn zoom
   */
  public static get ZOOM(): ZoomConfig {
    return {
      MIN_SCALE: 0.1, // Tỷ lệ zoom tối thiểu (10%)
      MAX_SCALE: 3, // Tỷ lệ zoom tối đa (300%)
      STEP_PERCENTAGE: 5, // Step zoom 5% mỗi lần click
      FACTOR: 1.05, // Hệ số zoom mỗi lần cuộn chuột
      SPEED: 0.1, // Tốc độ zoom
    };
  }
}
