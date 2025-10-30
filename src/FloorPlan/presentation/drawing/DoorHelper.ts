/**
 * DoorHelper.ts
 * Door drawing helper - sử dụng PlaceableDrawingHelper
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Opening } from '../../domain/models/RoomElements';
import { PlaceableDrawingHelper } from './PlaceableDrawingHelper';
import { PlaceableConfig } from '../../types';
import { Point } from '../../types';
import * as THREE from 'three';

export interface DoorType {
  name: string;
  width?: number; // Optional - will use defaults based on name
  height?: number; // Optional - will use defaults based on name
  thickness?: number;
}

/**
 * Default door dimensions
 */
export const DOOR_DIMENSIONS = {
  single: { width: 50, height: 10 },
  double: { width: 100, height: 10 },
  default: { width: 50, height: 10 },
};

/**
 * Get door dimensions based on door type name
 */
export function getDoorDimensions(doorType: DoorType): {
  width: number;
  height: number;
} {
  const name = doorType.name?.toLowerCase() || '';

  if (name.includes('double')) {
    return DOOR_DIMENSIONS.double;
  } else if (name.includes('single')) {
    return DOOR_DIMENSIONS.single;
  }

  // Use provided dimensions or default
  return {
    width: doorType.width || DOOR_DIMENSIONS.default.width,
    height: doorType.height || DOOR_DIMENSIONS.default.height,
  };
}

export interface DoorGroupOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  type?: 'single' | 'double';
  scale?: number;
}

export interface PillarGroupOptions {
  x: number;
  y: number;
  size: number; // Size cho hình vuông
  scale?: number;
}

export interface BimGroupOptions {
  x: number;
  y: number;
  width: number; // Chiều dài dầm
  height: number; // Chiều cao dầm
  scale?: number;
}

/**
 * Create door konva group with position and dimensions
 * Tự động vẽ rect và arc bên trong group
 * Có thể dùng lại ở DoorRenderer
 */
export function createDoorGroup(options: DoorGroupOptions): Konva.Group {
  const { x, y, width, height, type = 'single', scale } = options;

  console.log('🚪 createDoorGroup called with:', {
    type,
    width,
    height,
    scale,
  });

  const groupName =
    type === 'single' ? 'door-single-group' : 'door-double-group';

  // Apply scale: scale dùng để chia (floorPlan context)
  const scaledWidth = scale ? width / scale : width;
  const scaledHeight = scale ? height / scale : height;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y; // Đảo dấu y vì Konva coordinate system

  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    width: scaledWidth,
    height: scaledHeight,
    name: groupName,
    rotation: 0,
    listening: true, // Cho phép click trên group
  });

  // Nếu không có scale (preview), cần xoay 180 độ
  const arcRotation = scale ? 0 : 180;

  // Tính strokeWidth theo scale (giống OpeningRenderer: 0.02)
  const strokeWidth = scale ? 0.02 : 2;

  // Tạo rect cho door
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: scaledWidth,
    height: scaledHeight,
    rotation: arcRotation,
    fill: 'rgba(255, 0, 0, 0.2)',
    stroke: '#9ca3af',
    strokeWidth: strokeWidth,
    listening: true, // Cho phép click
    name: 'opening-rect', // Thêm name để OpeningRenderer tìm được
  });

  group.add(rect);

  // Single door: 1 cung
  if (type === 'single') {
    const doorArc = new Konva.Arc({
      x: 0, // Vị trí góc trái trên của rect
      y: scale ? scaledHeight : -scaledHeight,
      innerRadius: 0,
      outerRadius: scaledWidth, // Bán kính = chiều dài cửa
      angle: 90, // 90 độ swing
      rotation: arcRotation,
      fill: undefined,
      stroke: '#9ca3af',
      strokeWidth: strokeWidth,
      listening: true, // Cho phép click
      name: 'opening-arc', // Add name for identification
    });

    // Store arc reference in rect for transformer
    rect.setAttr('arcRef', doorArc);

    group.add(doorArc);
  }
  // Double door: 2 cung đối nhau
  else if (type === 'double') {
    // Cung trái - counter clockwise
    const doorArc1 = new Konva.Arc({
      x: 0,
      y: scale ? scaledHeight : -scaledHeight,
      innerRadius: 0,
      outerRadius: scaledWidth / 2,
      angle: 90,
      rotation: scale ? 0 : 180,
      fill: undefined,
      stroke: '#9ca3af',
      strokeWidth: strokeWidth,
      listening: true, // Cho phép click
      name: 'opening-arc-1',
    });

    // Cung phải - clockwise
    const doorArc2 = new Konva.Arc({
      x: scale ? scaledWidth : -scaledWidth, // Đổi về giữa để căn chỉnh
      y: scale ? scaledHeight : -scaledHeight,
      innerRadius: 0,
      outerRadius: scaledWidth / 2,
      angle: 270,
      clockwise: true, // Clockwise để ngược chiều
      rotation: scale ? 180 : 0,
      fill: undefined,
      stroke: '#9ca3af',
      strokeWidth: strokeWidth,
      listening: true, // Cho phép click
      name: 'opening-arc-2',
    });

    // Store arc references in rect for transformer (for double doors, store both arcs)
    rect.setAttr('arcRef', doorArc1); // Primary arc reference
    rect.setAttr('arcRef2', doorArc2); // Secondary arc reference

    group.add(doorArc1);
    group.add(doorArc2);
  }

  return group;
}

/**
 * Create pillar konva group with position and size
 * Tạo group chứa rect hình vuông và dấu cộng ở giữa
 */
export function createPillarGroup(options: PillarGroupOptions): Konva.Group {
  const { x, y, size, scale } = options;

  // Apply scale: scale dùng để chia (floorPlan context)
  const scaledSize = scale ? size / scale : size;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y; // Đảo dấu y vì Konva coordinate system

  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    width: scaledSize,
    height: scaledSize,
    name: 'pillar-group',
    listening: true, // Cho phép click trên group
  });

  // Tính strokeWidth theo scale
  const strokeWidth = scale ? 0.02 : 2;

  // Tạo rect hình vuông cho pillar
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: scaledSize,
    height: scaledSize,
    fill: 'rgba(200, 200, 200, 0.3)',
    stroke: '#9ca3af',
    strokeWidth: strokeWidth,
    listening: true,
    name: 'pillar-rect',
  });

  group.add(rect);

  // Tính toán vị trí và kích thước cho dấu cộng
  const centerX = scaledSize / 2;
  const centerY = scaledSize / 2;
  const crossLength = scaledSize * 0.6; // 60% của size
  const crossThickness = scaledSize * 0.1; // 10% của size cho độ dày

  // Vẽ đường ngang (horizontal line) của dấu cộng
  const horizontalLine = new Konva.Line({
    points: [
      centerX - crossLength / 2,
      centerY - crossThickness / 2,
      centerX + crossLength / 2,
      centerY - crossThickness / 2,
      centerX + crossLength / 2,
      centerY + crossThickness / 2,
      centerX - crossLength / 2,
      centerY + crossThickness / 2,
    ],
    closed: true,
    fill: '#9ca3af',
    stroke: '#9ca3af',
    strokeWidth: strokeWidth,
    listening: true,
    name: 'pillar-cross-horizontal',
  });

  // Vẽ đường dọc (vertical line) của dấu cộng
  const verticalLine = new Konva.Line({
    points: [
      centerX - crossThickness / 2,
      centerY - crossLength / 2,
      centerX + crossThickness / 2,
      centerY - crossLength / 2,
      centerX + crossThickness / 2,
      centerY + crossLength / 2,
      centerX - crossThickness / 2,
      centerY + crossLength / 2,
    ],
    closed: true,
    fill: '#9ca3af',
    stroke: '#9ca3af',
    strokeWidth: strokeWidth,
    listening: true,
    name: 'pillar-cross-vertical',
  });

  group.add(horizontalLine);
  group.add(verticalLine);

  return group;
}

/**
 * Create BIM (dầm) konva group with position and dimensions
 * Tạo group chứa rect hình chữ nhật dài và hai đường gạch dài bên trong
 */
export function createBimGroup(options: BimGroupOptions): Konva.Group {
  const { x, y, width, height, scale } = options;

  // Apply scale: scale dùng để chia (floorPlan context)
  const scaledWidth = scale ? width / scale : width;
  const scaledHeight = scale ? height / scale : height;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y; // Đảo dấu y vì Konva coordinate system

  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    width: scaledWidth,
    height: scaledHeight,
    name: 'bim-group',
    listening: true, // Cho phép click trên group
  });

  // Tính strokeWidth theo scale
  const strokeWidth = scale ? 0.02 : 2;

  // Tạo rect hình chữ nhật cho dầm
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: scaledWidth,
    height: scaledHeight,
    fill: 'rgba(200, 200, 200, 0.3)',
    stroke: '#9ca3af',
    strokeWidth: strokeWidth,
    listening: true,
    name: 'bim-rect',
  });

  group.add(rect);

  // Tính toán vị trí cho 2 đường gạch dài bên trong
  const linePadding = scaledHeight / 4; // Khoảng cách từ mép đến đường gạch
  const lineStrokeWidth = strokeWidth * 1.5; // Độ dày của đường gạch

  // Vẽ đường gạch trên
  const topLine = new Konva.Line({
    points: [0, linePadding, scaledWidth, linePadding],
    stroke: '#9ca3af',
    strokeWidth: lineStrokeWidth,
    listening: true,
    name: 'bim-line-top',
  });

  // Vẽ đường gạch dưới
  const bottomLine = new Konva.Line({
    points: [
      0,
      scaledHeight - linePadding,
      scaledWidth,
      scaledHeight - linePadding,
    ],
    stroke: '#9ca3af',
    strokeWidth: lineStrokeWidth,
    listening: true,
    name: 'bim-line-bottom',
  });

  group.add(topLine);
  group.add(bottomLine);

  return group;
}

export class DoorHelper {
  private stage: Konva.Stage;
  private mainLayer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  // Composition: sử dụng PlaceableDrawingHelper
  private placeableHelper: PlaceableDrawingHelper;

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.mainLayer = mainLayer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;

    // Initialize PlaceableDrawingHelper
    this.placeableHelper = new PlaceableDrawingHelper(
      stage,
      mainLayer,
      drawGroup,
      eventBus,
      scale
    );
  }

  /**
   * Enable door drawing with door type
   */
  enable(doorType: DoorType): void {
    // Xác định loại door - kiểm tra theo name
    const nameLower = doorType.name.toLowerCase();
    const doorTypeValue: 'single' | 'double' = nameLower.includes('double')
      ? 'double'
      : 'single';

    console.log('🚪 DoorHelper: Determining door type:', {
      name: doorType.name,
      doorTypeValue,
      nameLower,
    });

    // Get door dimensions based on door type
    const dimensions = getDoorDimensions(doorType);
    const width = dimensions.width;
    const height = dimensions.height;
    const thickness = doorType.thickness || 10; // Default thickness

    const config: PlaceableConfig = {
      name: doorType.name,
      width: width, // Keep in pixels for preview
      height: height,
      eventName: 'door-created',
      createDataCallback: (pos: Point) => {
        const doorData = {
          identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: doorType.name, // Cần giữ nguyên tên để OpeningRenderer nhận diện đúng
          type: 'opening',
          dimensions: [
            width, // width in meters
            thickness, // thickness in meters
            height, // height in meters
          ],
          transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
          x: pos.x,
          y: pos.y,
          category: {
            opening: {
              isOpen: false,
              swingAngle: 0,
            },
          },
          story: '0',
          parentIdentifier: null,
          // Thêm property để lưu doorType
          doorType: doorTypeValue,
        };

        console.log('🚪 DoorHelper: Door data created:', {
          ...doorData,
          source: 'USER_DRAWING',
          doorTypeValue,
          doorTypeName: doorType.name,
        });

        return doorData;
      },
    };

    // Tạo preview group trước
    const initialPos = { x: 0, y: 0 };
    const previewGroup = createDoorGroup({
      x: initialPos.x,
      y: initialPos.y,
      width: width,
      height: height,
      type: doorTypeValue,
      // Không truyền scale để preview hiển thị đúng
      scale: undefined,
    });

    // Enable PlaceableDrawingHelper với previewGroup
    this.placeableHelper.enable(config, previewGroup);
  }

  /**
   * Disable door drawing
   */
  disable(): void {
    this.placeableHelper.disable();
  }

  /**
   * Check if currently drawing
   */
  isDrawing(): boolean {
    return (this.placeableHelper as any).isEnabled || false;
  }

  /**
   * Helper method to create door group (delegates to exported function)
   */
  static createDoorGroup(options: DoorGroupOptions): Konva.Group {
    return createDoorGroup(options);
  }
}

export interface BIMType {
  name: string;
  width?: number;
  height?: number;
}

export interface PillarType {
  name: string;
  size?: number;
}

export class BIMHelper {
  private stage: Konva.Stage;
  private mainLayer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  // Composition: sử dụng PlaceableDrawingHelper
  private placeableHelper: PlaceableDrawingHelper;

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.mainLayer = mainLayer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;

    // Initialize PlaceableDrawingHelper
    this.placeableHelper = new PlaceableDrawingHelper(
      stage,
      mainLayer,
      drawGroup,
      eventBus,
      scale
    );
  }

  /**
   * Enable BIM drawing with BIM type
   */
  enable(bimType: BIMType): void {
    const width = bimType.width || 200; // Default width
    const height = bimType.height || 40; // Default height

    const config: PlaceableConfig = {
      name: bimType.name,
      width: width,
      height: height,
      eventName: 'bim-created',
      createDataCallback: (pos: Point) => {
        const bimData = {
          identifier: `bim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: bimType.name,
          type: 'bim',
          width: width,
          height: height,
          x: pos.x,
          y: pos.y,
          transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
        };

        console.log('🏗️ BIMHelper: BIM data created:', bimData);

        return bimData;
      },
    };

    // Tạo preview group trước
    const initialPos = { x: 0, y: 0 };
    const previewGroup = createBimGroup({
      x: initialPos.x,
      y: initialPos.y,
      width: width,
      height: height,
      // Không truyền scale để preview hiển thị đúng
      scale: undefined,
    });

    // Enable PlaceableDrawingHelper với previewGroup
    this.placeableHelper.enable(config, previewGroup);
  }

  /**
   * Disable BIM drawing
   */
  disable(): void {
    this.placeableHelper.disable();
  }

  /**
   * Check if currently drawing
   */
  isDrawing(): boolean {
    return (this.placeableHelper as any).isEnabled || false;
  }
}

export class PillarHelper {
  private stage: Konva.Stage;
  private mainLayer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  // Composition: sử dụng PlaceableDrawingHelper
  private placeableHelper: PlaceableDrawingHelper;

  constructor(
    stage: Konva.Stage,
    mainLayer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.mainLayer = mainLayer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;

    // Initialize PlaceableDrawingHelper
    this.placeableHelper = new PlaceableDrawingHelper(
      stage,
      mainLayer,
      drawGroup,
      eventBus,
      scale
    );
  }

  /**
   * Enable Pillar drawing with Pillar type
   */
  enable(pillarType: PillarType): void {
    const size = pillarType.size || 50; // Default size

    const config: PlaceableConfig = {
      name: pillarType.name,
      width: size,
      height: size,
      eventName: 'pillar-created',
      createDataCallback: (pos: Point) => {
        const pillarData = {
          identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: pillarType.name,
          type: 'pillar',
          size: size,
          x: pos.x,
          y: pos.y,
          transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
        };

        console.log('🏛️ PillarHelper: Pillar data created:', pillarData);

        return pillarData;
      },
    };

    // Tạo preview group trước
    const initialPos = { x: 0, y: 0 };
    const previewGroup = createPillarGroup({
      x: initialPos.x,
      y: initialPos.y,
      size: size,
      // Không truyền scale để preview hiển thị đúng
      scale: undefined,
    });

    // Enable PlaceableDrawingHelper với previewGroup
    this.placeableHelper.enable(config, previewGroup);
  }

  /**
   * Disable Pillar drawing
   */
  disable(): void {
    this.placeableHelper.disable();
  }

  /**
   * Check if currently drawing
   */
  isDrawing(): boolean {
    return (this.placeableHelper as any).isEnabled || false;
  }
}
