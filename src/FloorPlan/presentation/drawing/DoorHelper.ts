/**
 * DoorHelper.ts
 * Door drawing helper - sử dụng PlaceableDrawingHelper
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Opening } from '../../domain/models/RoomElements';
import {
  PlaceableDrawingHelper,
  PlaceableConfig,
} from './PlaceableDrawingHelper';
import { Point } from './BaseDrawingHelper';
import * as THREE from 'three';

export interface DoorType {
  id?: number;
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
    });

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
    });

    group.add(doorArc1);
    group.add(doorArc2);
  }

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
  enable(doorType: DoorType | string | { id: number; name: string; image?: string }): void {
    // Handle different input formats
    let doorTypeObj: DoorType;
    
    if (typeof doorType === 'string') {
      // String format: convert to DoorType object
      doorTypeObj = { name: doorType };
    } else if ('image' in doorType) {
      // Sidebar format: { id, name, image }
      doorTypeObj = {
        id: doorType.id,
        name: doorType.name,
      };
    } else {
      // Already a DoorType object
      doorTypeObj = doorType;
    }

    // Xác định loại door - kiểm tra theo name
    const nameLower = (doorTypeObj.name || '').toLowerCase();
    const doorTypeValue: 'single' | 'double' = nameLower.includes('double')
      ? 'double'
      : 'single';

    console.log('🚪 DoorHelper: Determining door type:', {
      id: doorTypeObj.id,
      name: doorTypeObj.name,
      doorTypeValue,
      nameLower,
    });

    // Get door dimensions based on door type
    const dimensions = getDoorDimensions(doorTypeObj);
    const width = dimensions.width;
    const height = dimensions.height;
    const thickness = doorTypeObj.thickness || 10; // Default thickness

    const config: PlaceableConfig = {
      name: doorTypeObj.name,
      width: width, // Keep in pixels for preview
      height: height,
      eventName: 'door-created',
      createDataCallback: (pos: Point) => {
        const doorData = {
          identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          name: doorTypeObj.name, // Cần giữ nguyên tên để OpeningRenderer nhận diện đúng
          doorId: doorTypeObj.id, // Add door ID for tracking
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
          doorTypeName: doorTypeObj.name,
          doorTypeId: doorTypeObj.id,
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
