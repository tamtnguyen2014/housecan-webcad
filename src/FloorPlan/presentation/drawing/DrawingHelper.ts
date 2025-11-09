/**
 * DrawingHelper.ts
 * Group factory and config factories for door, BIM, pillar
 */

import Konva from 'konva';
import { Point, EquipmentType, DoorType } from '../../types';
import * as THREE from 'three';
import { WallData } from '../../domain/models/RoomElements';

export interface StairType {
  name: string;
  imagePath?: string;
  width?: number;
  height?: number;
}

export const DOOR_DIMENSIONS = {
  single: { width: 50, height: 10 },
  double: { width: 100, height: 10 },
  default: { width: 50, height: 10 },
};

export function getDoorDimensions(doorType: DoorType): {
  width: number;
  height: number;
} {
  const name = doorType.name?.toLowerCase() || '';
  if (name.includes('double')) return DOOR_DIMENSIONS.double;
  if (name.includes('single')) return DOOR_DIMENSIONS.single;
  return {
    width: doorType.width || DOOR_DIMENSIONS.default.width,
    height: doorType.height || DOOR_DIMENSIONS.default.height,
  };
}

function create_door_western_single_hinged_group(
  group: Konva.Group,
  width: number,
  height: number,
  strokeWidth: number
): void {
  // Create rect
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: width,
    height: height,
    fill: 'rgba(255,0,0,0.2)',
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
    name: 'opening-rect',
  });
  group.add(rect);

  // Single door: one arc
  const doorArc = new Konva.Arc({
    x: width,
    y: 0,
    innerRadius: 0,
    outerRadius: width,
    angle: 90,
    rotation: 180,
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
  });
  rect.setAttr('arcRef', doorArc);
  group.add(doorArc);
}

function create_door_western_double_hinged_group(
  group: Konva.Group,
  width: number,
  height: number,
  strokeWidth: number
): void {
  // Create rect
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: width,
    height: height,
    fill: 'rgba(255,0,0,0.2)',
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
    name: 'opening-rect',
  });
  group.add(rect);

  // Double door: two arcs
  const doorArc1 = new Konva.Arc({
    x: width,
    y: 0,
    innerRadius: 0,
    outerRadius: width / 2,
    angle: 90,
    rotation: 180,
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
  });
  const doorArc2 = new Konva.Arc({
    x: 0,
    y: 0,
    innerRadius: 0,
    outerRadius: width / 2,
    angle: 270,
    clockwise: true,
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
  });
  rect.setAttr('arcRef1', doorArc1);
  rect.setAttr('arcRef2', doorArc2);
  group.add(doorArc1);
  group.add(doorArc2);
}
export interface DoorGroupOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  type?: string;
  scale?: number;
}
export interface PillarGroupOptions {
  x: number;
  y: number;
  size: number;
  scale?: number;
}
export interface BimGroupOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  scale?: number;
}
export interface StairGroupOptions {
  x: number;
  y: number;
  imagePath: string;
  width?: number;
  height?: number;
  scale?: number;
  identifier?: string;
  listening?: boolean;
  draggable?: boolean;
}
export interface WallGroupOptions {
  x: number;
  y: number;
  width: number;
  thickness: number;
  scale?: number;
}

export function createDoorGroup(options: DoorGroupOptions): Konva.Group {
  const { x, y, width, height, type = '', scale } = options;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    name: `${type}-group`,
    listening: true,
  });

  const strokeWidth = 2;

  // Check door type and call appropriate function
  switch (type) {
    case 'door_western_single_hinged':
      create_door_western_single_hinged_group(
        group,
        width,
        height,
        strokeWidth
      );
      break;
    case 'door_western_double_hinged':
      create_door_western_double_hinged_group(
        group,
        width,
        height,
        strokeWidth
      );
      break;
    default:
      // For other door types, create double door
      create_door_western_single_hinged_group(
        group,
        width,
        height,
        strokeWidth
      );
      break;
  }

  return group;
}

export function createPillarGroup(options: PillarGroupOptions): Konva.Group {
  const { x, y, size, scale } = options;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    name: 'pillar-group',
    listening: true,
  });
  const strokeWidth = 2;
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: size,
    height: size,
    fill: 'rgba(200,200,200,0.3)',
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
    name: 'pillar-rect',
  });
  group.add(rect);
  const centerX = size / 2,
    centerY = size / 2;
  const crossLength = size * 0.6,
    crossThickness = size * 0.1;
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
    strokeWidth,
    listening: true,
    name: 'pillar-cross-horizontal',
  });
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
    strokeWidth,
    listening: true,
    name: 'pillar-cross-vertical',
  });
  group.add(horizontalLine);
  group.add(verticalLine);
  return group;
}

export function createBimGroup(options: BimGroupOptions): Konva.Group {
  const { x, y, width, height, scale } = options;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    name: 'bim-group',
    listening: true,
  });
  const strokeWidth = 2;
  const rect = new Konva.Rect({
    x: 0,
    y: 0,
    width: width,
    height: height,
    fill: 'rgba(200,200,200,0.3)',
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
    name: 'bim-rect',
  });
  group.add(rect);
  const linePadding = height / 4;
  const lineStrokeWidth = strokeWidth * 1.5;
  const topLine = new Konva.Line({
    points: [0, linePadding, width, linePadding],
    stroke: '#9ca3af',
    strokeWidth: lineStrokeWidth,
    listening: true,
    name: 'bim-line-top',
  });
  const bottomLine = new Konva.Line({
    points: [0, height - linePadding, width, height - linePadding],
    stroke: '#9ca3af',
    strokeWidth: lineStrokeWidth,
    listening: true,
    name: 'bim-line-bottom',
  });
  group.add(topLine);
  group.add(bottomLine);
  return group;
}

export function createStairGroup(options: StairGroupOptions): Konva.Group {
  const {
    x,
    y,
    imagePath,
    width,
    height,
    scale,
    identifier,
    listening = true,
    draggable = true,
  } = options;
  console.log('🪜 [STAIR GROUP] scale:', scale);
  console.log('🪜 [STAIR GROUP] x:', x);
  console.log('🪜 [STAIR GROUP] y:', y);
  console.log('🪜 [STAIR GROUP] width:', width);
  console.log('🪜 [STAIR GROUP] height:', height);

  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    listening: listening,
    draggable: draggable,
    name: 'stair-group',
    id: identifier,
  });

  // Use provided width/height or default size for temporary rect
  // Default size: 200x300 pixels (same as defaultWidth/defaultHeight in createStairConfig)
  const defaultWidth = 200 / 2; // Convert to meters (divide by 2 like image dimensions)
  const defaultHeight = 300 / 2;
  // Treat 0 as undefined (use image dimensions instead)
  const tempWidth = width !== undefined && width > 0 ? width : defaultWidth;
  const tempHeight =
    height !== undefined && height > 0 ? height : defaultHeight;
  const tempRect = new Konva.Rect({
    x: 0,
    y: 0,
    width: tempWidth,
    height: tempHeight,
    fill: undefined, // Transparent
    stroke: '#dc2626', // Red border
    strokeWidth: 2,
    listening: true,
    name: 'stair-rect-temp',
    id: identifier ? `stair-rect-temp-${identifier}` : undefined,
  });
  group.add(tempRect);

  // Load image to get dimensions
  if (imagePath) {
    const img = new Image();
    img.onload = () => {
      const imgWidth = img.width;
      const imgHeight = img.height;

      // Use provided width/height if available and valid (> 0), otherwise use image dimensions
      // Convert pixels to meters using scale (like BIM/Pillar)
      const baseWidth = width !== undefined && width > 0 ? width : imgWidth / 2;
      const baseHeight =
        height !== undefined && height > 0 ? height : imgHeight / 2;

      const backgroundRect = new Konva.Rect({
        x: 0,
        y: 0,
        width: baseWidth,
        height: baseHeight,
        fill: undefined, // Transparent background
        stroke: '#dc2626', // Red border
        strokeWidth: 2,
        listening: true, // Enable listening so group can be dragged
        name: 'stair-background-rect',
        id: identifier ? `stair-rect-${identifier}` : undefined,
      });

      // Create image with actual dimensions
      const stairImage = new Konva.Image({
        x: 0,
        y: 0,
        width: baseWidth,
        height: baseHeight,
        image: img,
        listening: true, // Enable listening so group can be dragged
        name: 'stair-image',
      });

      // Remove temporary rect and add actual rect and image
      const tempRect = group.findOne(
        (node: Konva.Node) => node.name() === 'stair-rect-temp'
      );
      if (tempRect) {
        tempRect.destroy();
      }

      group.add(backgroundRect);
      group.add(stairImage);

      // Update group y position to account for baseHeight
      // group.y(scaledY - baseHeight)

      // Emit event to notify that image has loaded so transformer can be updated
      const stage = group.getStage();
      if (stage) {
        const customEvent = new CustomEvent('stair-image-loaded', {
          detail: { identifier, group },
        });
        stage.content?.dispatchEvent(customEvent);
      }

      group.getLayer()?.batchDraw();
    };
    img.onerror = () => {
      console.warn('[IMAGE] Failed to load stair image:', imagePath);

      // Remove temporary rect if exists
      const tempRect = group.findOne(
        (node: Konva.Node) => node.name() === 'stair-rect-temp'
      );
      if (tempRect) {
        tempRect.destroy();
      }

      // Use provided width/height or default size
      const defaultWidth = 200 / 2;
      const defaultHeight = 300 / 2;
      // Treat 0 as undefined (use default dimensions instead)
      const textWidth = width !== undefined && width > 0 ? width : defaultWidth;
      const textHeight =
        height !== undefined && height > 0 ? height : defaultHeight;

      // Add text as fallback
      const stairText = new Konva.Text({
        x: 0,
        y: 0,
        width: textWidth,
        height: textHeight,
        text: '🪜',
        fontSize: Math.min(textWidth, textHeight) * 0.5,
        fontFamily: 'Arial',
        align: 'center',
        verticalAlign: 'middle',
        listening: true, // Enable listening so group can be dragged
        name: 'stair-text',
      });
      group.add(stairText);
      group.getLayer()?.batchDraw();
    };
    img.src = imagePath;
  }

  return group;
}

export function createWallGroup(options: WallGroupOptions): Konva.Group {
  const { x, y, width, thickness, scale } = options;
  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    name: 'wall-group',
    listening: true,
  });

  // Create wall line (horizontal by default)
  const wallLine = new Konva.Line({
    points: [0, 0, width, 0],
    stroke: '#4a5568',
    strokeWidth: thickness,
    lineCap: 'round',
    lineJoin: 'round',
    listening: true,
    name: 'room-wall',
  });
  group.add(wallLine);

  // Add 2 nodes at ends
  const nodeRadius = 5;
  const startNode = new Konva.Circle({
    x: 0,
    y: 0,
    radius: nodeRadius,
    fill: '#ef4444',
    stroke: '#ffffff',
    strokeWidth: 1,
    listening: true,
    name: 'wall-node-start',
    draggable: true,
  });
  const endNode = new Konva.Circle({
    x: width,
    y: 0,
    radius: nodeRadius,
    fill: '#ef4444',
    stroke: '#ffffff',
    strokeWidth: 1,
    listening: true,
    name: 'wall-node-end',
    draggable: true,
  });
  group.add(startNode);
  group.add(endNode);
  addWallNodeHandlers(startNode, group, true);
  addWallNodeHandlers(endNode, group, false);
  return group;
}

export function addWallNodeHandlers(node: Konva.Circle, group: Konva.Group, isStart: boolean): void 
{
  node.on('click', (e) => {
    e.cancelBubble = true;
    e.evt.stopPropagation();
  });

  node.on('dragmove', (e) => {
    e.cancelBubble = true;
    e.evt.stopPropagation();
    handleNodeDrag(e, group, node, isStart);
  });

  node.on('dragend', (e) => {
    e.cancelBubble = true;
    e.evt.stopPropagation();
    handleNodeDragEnd(e, group, node, isStart);
  });
}

export function handleNodeDrag(
  e: Konva.KonvaEventObject<DragEvent>,
  group: Konva.Group,
  node: Konva.Circle,
  isStart: boolean
): void {
  const absolutePos = node.getAbsolutePosition();

  // Tọa độ local (ở trong hệ của group) sau khi đảo transform hiện tại
  const groupTransform = group.getAbsoluteTransform().copy();
  groupTransform.invert();
  const localPoint = groupTransform.point(absolutePos);

  // Chuẩn bị vị trí mới của group trong hệ tọa độ của parent
  const parent = group.getParent();
  let newGroupPos = { x: absolutePos.x, y: absolutePos.y };
  if (parent) {
    const parentTransform = parent.getAbsoluteTransform().copy();
    parentTransform.invert();
    newGroupPos = parentTransform.point(absolutePos);
  }

  if (isStart) {
    // Khi kéo node đầu, cập nhật vị trí group để start node nằm đúng vị trí mouse
    group.position(newGroupPos);
    node.position({ x: 0, y: 0 });
    console.log('[Wall][drag] start node moved', {
      nodeName: node.name(),
      parentPos: newGroupPos,
    });
  } else {
    // Khi kéo node cuối, chỉ cần cập nhật điểm kết thúc của line
    node.position(localPoint);
    console.log('[Wall][drag] end node moved', {
      nodeName: node.name(),
      localPoint,
    });
  }

  updateWallGeometry(group);
  group.getLayer()?.batchDraw();
}

export function handleNodeDragEnd(
  e: Konva.KonvaEventObject<DragEvent>,
  group: Konva.Group,
  node: Konva.Circle,
  isStart: boolean
): void {
  const absolutePos = node.getAbsolutePosition();

  // Tính toạ độ local so với group
  const groupTransform = group.getAbsoluteTransform().copy();
  groupTransform.invert();
  const localPoint = groupTransform.point(absolutePos);

  // Tính vị trí của node trong hệ toạ độ parent (để dời group nếu node đầu thay đổi)
  const parent = group.getParent();
  let parentSpacePos = { x: absolutePos.x, y: absolutePos.y };
  if (parent) {
    const parentTransform = parent.getAbsoluteTransform().copy();
    parentTransform.invert();
    parentSpacePos = parentTransform.point(absolutePos);
  }

  if (isStart) {
    // Cố định group vào vị trí node đầu và reset node về (0,0)
    group.position(parentSpacePos);
    node.position({ x: 0, y: 0 });
    console.log('[Wall][dragEnd] start node dropped', {
      nodeName: node.name(),
      parentPos: parentSpacePos,
    });
  } else {
    // Cập nhật vị trí node cuối trong hệ local
    node.position(localPoint);
    console.log('[Wall][dragEnd] end node dropped', {
      nodeName: node.name(),
      localPoint,
    });
  }

  updateWallGeometry(group);
  group.getLayer()?.batchDraw();
}

function updateWallGeometry(group: Konva.Group): void {
  const startNode = group.findOne('.wall-node-start') as Konva.Circle | null;
  const endNode = group.findOne('.wall-node-end') as Konva.Circle | null;
  const wallLine = group.findOne('.room-wall') as Konva.Line | null;

  const startPos = startNode
    ? { x: startNode.x(), y: startNode.y() }
    : { x: 0, y: 0 };
  const endPos = endNode
    ? { x: endNode.x(), y: endNode.y() }
    : startPos;

  if (wallLine) {
    wallLine.points([startPos.x, startPos.y, endPos.x, endPos.y]);
  }

  const vector = { x: endPos.x - startPos.x, y: endPos.y - startPos.y };
  const length = Math.hypot(vector.x, vector.y);
  const angle = (Math.atan2(vector.y, vector.x) * 180) / Math.PI;

  group.setAttrs({
    wallVector: vector,
    wallLength: length,
    wallAngle: angle,
  });
}
// ========= CONFIG FACTORIES =========

export function createStairConfig(stairType: StairType) {
  // Use default dimensions if width/height not provided
  const defaultWidth = 200;
  const defaultHeight = 300;

  return {
    type: 'stair' as const,
    name: stairType.name,
    imagePath: stairType.imagePath,
    width: stairType.width || defaultWidth,
    height: stairType.height || defaultHeight,
    createDataCallback: (pos: Point) => ({
      identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: stairType.name,
      type: 'stair',
      x: pos.x,
      y: pos.y,
      imagePath: stairType.imagePath,
      transform: new (THREE as any).Matrix4()
        .setPosition(pos.x, 0, pos.y)
        .toArray(),
    }),
  };
}

export function createDoorConfig(doorType: DoorType) {
  // Use provided width/height if available, otherwise use default dimensions
  const width = doorType.width || getDoorDimensions(doorType).width;
  const height = doorType.height || getDoorDimensions(doorType).height;
  const thickness = doorType.thickness || 10;
  return {
    type: 'door' as const,
    name: doorType.name,
    width,
    height,
    thickness,
    doorType: doorType.key,
    createDataCallback: (pos: Point) => ({
      identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: doorType.name,
      type: 'door', // Changed from 'opening' to 'door' for consistency
      dimensions: [width, thickness, height],
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
      x: pos.x,
      y: pos.y,
      category: { opening: { isOpen: false, swingAngle: 0 } },
      story: '0',
      parentIdentifier: null,
      doorType: doorType.key,
    }),
  };
}

export function createBimConfig(bimType: EquipmentType) {
  const width = bimType.width || 200;
  const height = bimType.height || 40;
  return {
    type: 'bim' as const,
    name: bimType.key,
    width,
    height,
    createDataCallback: (pos: Point) => ({
      identifier: `bim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: bimType.key,
      type: 'bim',
      width,
      height,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
    }),
  };
}

export function createPillarConfig(pillarType: EquipmentType) {
  const size = pillarType.size || 50;
  return {
    type: 'pillar' as const,
    name: pillarType.key,
    size,
    width: size,
    height: size,
    createDataCallback: (pos: Point) => ({
      identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: pillarType.key,
      type: 'pillar',
      size,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
    }),
  };
}

export function createWallConfig(wallType: EquipmentType): any {
  const width = wallType.width || 400;
  const thickness = wallType.thickness || 10;
  return {
    type: 'wall' as const,
    name: wallType.key,
    width: width,
    height: thickness, // For PlaceableConfig compatibility
    createDataCallback: (pos: Point) => ({
      identifier: `wall_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: wallType.key,
      type: 'wall',
      dimensions: [width, thickness, 3000],
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
    }),
  };
}

// ========= UNIFIED GROUP CREATOR =========

export function createGroup(options: {
  x: number;
  y: number;
  width: number;
  height: number;
  thickness?: number;
  size?: number;
  type: 'door' | 'bim' | 'pillar' | 'stair' | 'wall';
  doorType?: 'single' | 'double';
  scale?: number;
  imagePath?: string;
  identifier?: string;
  listening?: boolean;
  draggable?: boolean;
}): Konva.Group {
  const {
    x,
    y,
    width,
    height,
    thickness,
    size,
    type,
    doorType,
    scale,
    imagePath,
    identifier,
    listening,
    draggable,
  } = options;
  if (type === 'door')
    return createDoorGroup({
      x,
      y,
      width,
      height,
      type: doorType || 'single',
      scale,
    });
  if (type === 'bim') return createBimGroup({ x, y, width, height, scale });
  if (type === 'pillar')
    return createPillarGroup({ x, y, size: size || width, scale });
  if (type === 'stair')
    return createStairGroup({
      x,
      y,
      imagePath: imagePath || '',
      width,
      height,
      scale,
      identifier,
      listening,
      draggable,
    });
  if (type === 'wall')
    return createWallGroup({
      x,
      y,
      width,
      thickness: thickness || height,
      scale,
    });
  throw new Error(`Unknown group type: ${type}`);
}
