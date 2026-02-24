/**
 * DrawingUtils.ts
 * Utility functions for drawing operations
 * Moved from DrawingHelper.ts
 */

import Konva from 'konva';
import { Point, FittingType, FacilityType, EquipmentType } from '../../FloorPlan/types';
import { Category, getLocalImageUrl, StructureKey, FittingKey, ShapeKey, WindowKey, VentilationEquipmentKey, StairKey, EquipmentKey, ElectricalKey, RoomKey, ObjectKey, FacilityItem, FittingItem, StairItem, EquipmentItem, ElectricalItem, VentilationItem, WindowItem } from '../../Services';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { Point2D } from './MathUtils';
import * as THREE from 'three';
import { IMetaData } from '../Properties/IMetaData';

import {
  parseSVGText,
  updateRectFromSVGData,
  calculateImageFromRectData,
  calculateImageFromRectDataTopAligned,
} from './SVGParsers';

import type {
  IRectDimensions,
  SVGViewBoxData,
  SVGRectData,
  SVGData,
  ImageNodeDimensions,
} from './SVGParsers';







// ========= WALL HANDLER FUNCTIONS =========

/**
 * Handle node drag event for wall nodes
 */
function handleNodeDrag(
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

  node.position(localPoint);
  console.log('[Wall][drag] node moved', {
    nodeName: node.name(),
    isStart,
    parentPos: newGroupPos,
    localPoint,
  });

  updateWallGeometry(group);
  group.getLayer()?.batchDraw();
}

/**
 * Handle node drag end event for wall nodes
 */
function handleNodeDragEnd(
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

  node.position(localPoint);
  console.log('[Wall][dragEnd] node dropped', {
    nodeName: node.name(),
    isStart,
    parentPos: parentSpacePos,
    localPoint,
  });

  updateWallGeometry(group);
  group.getLayer()?.batchDraw();
}

/**
 * Update wall geometry based on node positions
 */
function updateWallGeometry(group: Konva.Group): void {
  const startNode = group.findOne('.wall-node-start') as Konva.Circle | null;
  const endNode = group.findOne('.wall-node-end') as Konva.Circle | null;
  const wallLine = group.findOne('.room-wall') as Konva.Line | null;

  const startPos = startNode
    ? { x: startNode.x(), y: startNode.y() }
    : { x: 0, y: 0 };
  const endPos = endNode ? { x: endNode.x(), y: endNode.y() } : startPos;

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

// ========= CONVERSION FUNCTIONS =========

/**
 * Convert two points to wall data
 */
export function convertToWallData(
  startPos: Point,
  endPos: Point,
  structureType?: any
): any {
  // Calculate wall center
  const centerX = (startPos.x + endPos.x) / 2;
  const centerY = (startPos.y + endPos.y) / 2;

  // Calculate wall length
  const length = Math.sqrt(
    (endPos.x - startPos.x) ** 2 + (endPos.y - startPos.y) ** 2
  );

  // Calculate rotation angle
  const angle = -Math.atan2(endPos.y - startPos.y, endPos.x - startPos.x);

  // Create wall transform
  const wallTransform = new THREE.Matrix4();
  wallTransform.makeRotationY(angle);
  wallTransform.setPosition(centerX, 0, -centerY);

  const wallTransformArray = new Array(16);
  wallTransform.toArray(wallTransformArray);

  // Get wall dimensions from structureType or use defaults
  const thickness = structureType?.thickness || 10;
  const height = structureType?.height || 3000;

  return {
    identifier: `wall_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    id: structureType?.id?.toString() || '',
    name: structureType?.name || 'Wall',
    category: { structure: {} },
    story: 'default',
    parentIdentifier: null,
    transform: wallTransformArray,
    dimensions: [length, height, thickness], // [length, height, thickness]
    x: centerX,
    y: centerY,
    width: length,
    height: thickness,
    imagePath: structureType?.imagePath,
    rotate: 0, // Góc quay ban đầu, mặc định = 0
  };
}



/**
 * Shape drawing utilities based on ShapeRenderer implementation
 */
import { RectangleData, CircleData, OvalData, TriangleData, LineData, ArrowData, TextData, FreeDrawData } from '../Types';
import { IDraft } from '../Properties';

/**
 * Create rectangle shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createRectangle(data: RectangleData, scale: number = 1): Konva.Rect {
  const rect = new Konva.Rect({
    x: data.x,
    y: data.y,
    width: data.width,
    height: data.height,
    fill: data.fill || 'transparent',
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    cornerRadius: data.cornerRadius || 0, // No division by scale
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present (these are additional transforms)
  if (data.scaleX !== undefined) rect.scaleX(data.scaleX);
  if (data.scaleY !== undefined) rect.scaleY(data.scaleY);
  if (data.rotation !== undefined) rect.rotation(data.rotation);

  return rect;
}

/**
 * Create circle shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createCircle(data: CircleData, scale: number = 1): Konva.Circle {
  const circle = new Konva.Circle({
    x: data.x,
    y: data.y,
    radius: data.radius,
    fill: data.fill || 'transparent',
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) circle.scaleX(data.scaleX);
  if (data.scaleY !== undefined) circle.scaleY(data.scaleY);
  if (data.rotation !== undefined) circle.rotation(data.rotation);

  return circle;
}

/**
 * Create oval shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createOval(data: OvalData, scale: number = 1): Konva.Ellipse {
  const ellipse = new Konva.Ellipse({
    x: data.x,
    y: data.y,
    radiusX: data.radiusX,
    radiusY: data.radiusY,
    fill: data.fill || 'transparent',
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) ellipse.scaleX(data.scaleX);
  if (data.scaleY !== undefined) ellipse.scaleY(data.scaleY);
  if (data.rotation !== undefined) ellipse.rotation(data.rotation);

  return ellipse;
}

/**
 * Create triangle shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createTriangle(data: TriangleData, scale: number = 1): Konva.Line {
  const line = new Konva.Line({
    x: data.x || 0,
    y: data.y || 0,
    points: data.points,
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    fill: data.fill || 'transparent',
    closed: true, // Make it a shape, not just a line
    lineJoin: 'round',
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) line.scaleX(data.scaleX);
  if (data.scaleY !== undefined) line.scaleY(data.scaleY);
  if (data.rotation !== undefined) line.rotation(data.rotation);

  return line;
}

/**
 * Create line shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createLine(data: LineData, scale: number = 1): Konva.Line {
  const line = new Konva.Line({
    x: data.x || 0,
    y: data.y || 0,
    points: data.points,
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    lineCap: 'round',
    lineJoin: 'round',
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) line.scaleX(data.scaleX);
  if (data.scaleY !== undefined) line.scaleY(data.scaleY);
  if (data.rotation !== undefined) line.rotation(data.rotation);

  return line;
}

/**
 * Create arrow shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createArrow(data: ArrowData, scale: number = 1): Konva.Arrow {
  const arrow = new Konva.Arrow({
    x: data.x || 0,
    y: data.y || 0,
    points: data.points,
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    fill: data.stroke || '#1976d2',
    pointerLength: data.pointerLength || 20, // No division by scale
    pointerWidth: data.pointerWidth || 20, // No division by scale
    lineCap: 'round',
    lineJoin: 'round',
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) arrow.scaleX(data.scaleX);
  if (data.scaleY !== undefined) arrow.scaleY(data.scaleY);
  if (data.rotation !== undefined) arrow.rotation(data.rotation);

  return arrow;
}

/**
 * Create text shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createText(data: TextData, scale: number = 1): Konva.Text {
  const text = new Konva.Text({
    x: data.x,  // World coordinates (không chia scale)
    y: data.y,  // World coordinates (không chia scale)
    text: data.text || 'TextBox',
    fontSize: data.fontSize, // No division by scale
    fontFamily: data.fontFamily,
    fontStyle: data.fontStyle,
    align: data.align,
    width: data.width, // World coordinates (không chia scale)
    // Apply shape-specific scale (these are additional transforms for text rendering)
    scaleX: data.scaleX !== undefined ? data.scaleX : 1,
    scaleY: data.scaleY !== undefined ? data.scaleY : 1,
  });

  // Apply rotation if present
  if (data.rotation !== undefined) text.rotation(data.rotation);

  return text;
}

/**
 * Create free draw shape
 * @param data - Shape data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createFreeDraw(data: FreeDrawData, scale: number = 1): Konva.Line {
  const line = new Konva.Line({
    x: data.x || 0,
    y: data.y || 0,
    points: data.points,
    stroke: data.stroke || '#1976d2',
    strokeWidth: data.strokeWidth || 2, // No division by scale
    lineCap: 'round',
    lineJoin: 'round',
    tension: 0.5, // Smooth the line
    opacity: 1, // Ensure full opacity for clear visibility
  });

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) line.scaleX(data.scaleX);
  if (data.scaleY !== undefined) line.scaleY(data.scaleY);
  if (data.rotation !== undefined) line.rotation(data.rotation);

  return line;
}

/**
 * Create draft image shape
 * @param data - Draft data in world coordinates (meters)
 * @param scale - Scale factor to convert from world to local coordinates (default: 1)
 */
export function createDraftImage(data: IDraft, scale: number = 1): Konva.Image {
  const imageObj = new Image();
  imageObj.crossOrigin = 'Anonymous';

  const kImage = new Konva.Image({
    x: 0, // Position relative to group
    y: 0,
    width: data.width,
    height: data.height,
    image: imageObj,
    draggable: false, // controlled by group
    opacity: data.opacity ?? 0.5,
    name: 'draft-image'
  });

  imageObj.onload = () => {
    kImage.getLayer()?.batchDraw();
  };

  // Set source
  imageObj.src = data.imageUrl;

  // Apply shape-specific scale and rotation if present
  if (data.scaleX !== undefined) kImage.scaleX(data.scaleX);
  if (data.scaleY !== undefined) kImage.scaleY(data.scaleY);
  if (data.rotation !== undefined) kImage.rotation(data.rotation);

  // Add load handler to redraw layer when image loads
  imageObj.onload = () => {
    const layer = kImage.getLayer();
    if (layer) {
      layer.batchDraw();
    }
  };

  return kImage;
}



// ========= HELPER FUNCTIONS =========

/**
 * Helper function chung để kiểm tra id có thuộc enum không
 */
function isKeyInEnum(
  id: string | number,
  enumObject: Record<string, number | string>
): boolean {
  const idNum = typeof id === 'string' ? parseInt(id, 10) : id;
  if (isNaN(idNum)) return false;

  // Kiểm tra xem id có nằm trong các giá trị của enum không
  return Object.values(enumObject).includes(idNum);
}

/**
 * Kiểm tra xem id có phải là FittingKey không
 */
function isFittingKey(id: string | number): boolean {
  return isKeyInEnum(id, FittingKey);
}

/**
 * Kiểm tra xem id có phải là ShapeKey không
 */
function isShapeType(id: string | number): boolean {
  return isKeyInEnum(id, ShapeKey);
}

/**
 * Kiểm tra xem id có phải là WindowKey không
 */
function isWindowKey(id: string | number): boolean {
  return isKeyInEnum(id, WindowKey);
}

/**
 * Kiểm tra xem id có phải là VentilationEquipmentKey không
 */
function isVentilationEquipmentKey(id: string | number): boolean {
  return isKeyInEnum(id, VentilationEquipmentKey);
}

/**
 * Kiểm tra xem id có phải là StairKey không
 */
function isStairKey(id: string | number): boolean {
  return isKeyInEnum(id, StairKey);
}

/**
 * Kiểm tra xem id có phải là EquipmentKey không
 */
function isEquipmentKey(id: string | number): boolean {
  return isKeyInEnum(id, EquipmentKey);
}

/**
 * Kiểm tra xem id có phải là ElectricalKey không
 */
function isElectricalKey(id: string | number): boolean {
  return isKeyInEnum(id, ElectricalKey);
}

/**
 * Kiểm tra xem id có phải là RoomKey không
 */
function isRoomKey(id: string | number): boolean {
  return isKeyInEnum(id, RoomKey);
}

/**
 * Kiểm tra xem id có phải là ObjectKey không
 */
function isObjectType(id: string | number): boolean {
  return isKeyInEnum(id, ObjectKey);
}

// ========= TIMESTAMP FUNCTIONS =========

/**
 * Get current timestamp with offset
 */
function getCurrentTimestampWithOffset(): string {
  const now = new Date();
  const pad = (num: number, size: number = 2) =>
    num.toString().padStart(size, '0');

  const year = now.getFullYear();
  const month = pad(now.getMonth() + 1);
  const day = pad(now.getDate());
  const hours = pad(now.getHours());
  const minutes = pad(now.getMinutes());
  const seconds = pad(now.getSeconds());
  // JS only has milliseconds (3 digits). We pad with '000' to simulate microseconds (6 digits) as requested.
  const ms = pad(now.getMilliseconds(), 3) + '000';

  return `${year}${month}${day}${hours}${minutes}${seconds}${ms}`;
}

/**
 * Initialize metadata with current timestamp
 */
export function initMetaData(id: number): IMetaData {
  const currentTime = getCurrentTimestampWithOffset();

  return {
    metaData: {
      id: id,
      created_at: currentTime,
      updated_at: currentTime,
      created_by: null,
      updated_by: null,
      deleted_at: null,
      client_id: 2,
      project_room_id: "40",
      project_drawing2ds_id: null,
      type: 'existing',
      category_spec_master_id: null,
      element_master_id: null,
      specs_id: null,
      room_specs_id: null,
      object_type: null,
      project: 8,
      location: 64,
      spec_master_id: null,
    },
  };
}

// ==========================================
// MIGRATED FROM DrawingHelper.ts
// ==========================================

export const DOOR_DIMENSIONS = {
  single: { width: 0.5, height: 0.1 },
  double: { width: 1.0, height: 0.1 },
  default: { width: 0.5, height: 0.1 },
};

export function getDoorDimensions(doorType: FittingType): {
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
export interface FittingGroupOptions {
  id: number;
  category: Category;
  x: number;
  y: number;
  width: number;
  height: number;
  imagePath?: string;
  identifier?: string;
  scale?: number;
  listening?: boolean;
  draggable?: boolean;
  attachNodeHandlers?: boolean;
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
  id: number;
  category: Category;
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
export interface FacilityGroupOptions {
  id: number;
  category: Category;
  x: number;
  y: number;
  width: number;
  height: number;
  scale?: number;
  imagePath?: string;
  identifier: string;
  listening?: boolean;
  draggable?: boolean;
  attachNodeHandlers?: boolean;
}

// Helper to handle loading split SVG parts
const handleSplitParts = (
  group: Konva.Group,
  svgData: any,
  rectX: number,
  rectY: number,
  rectWidth: number,
  rectHeight: number,
  callback?: () => void
) => {
  const { rectSvg, mainSvg } = svgData.parts;
  const loadSplitImage = (svgString: string, name: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let imageX = rectX;
      let imageY = rectY;
      let imageW = rectWidth;
      let imageH = rectHeight;

      console.log(`[FITTING] Loading Part: ${name}`);

      if (name === 'rect-group-image') {
        // RECT GROUP: Stretch MainRect to Fit KonvaRect (Non-Uniform Scale)
        if (svgData.mainRect && svgData.viewBox) {
          const sX = rectWidth / svgData.mainRect.width;
          const sY = rectHeight / svgData.mainRect.height;

          imageW = svgData.viewBox.width * sX;
          imageH = svgData.viewBox.height * sY;

          const mainRectRelX = svgData.mainRect.x - svgData.viewBox.x;
          const mainRectRelY = svgData.mainRect.y - svgData.viewBox.y;

          imageX = rectX - (mainRectRelX * sX);
          imageY = rectY - (mainRectRelY * sY);

          console.log('[FITTING] RectGroup Stretch:', { sX, sY, imageX, imageY, imageW, imageH });
        }
      } else if (name === 'main-group-image') {
        // MAIN GROUP: Top-Aligned Fit (Uniform Scale)
        if (svgData.mainRect && svgData.viewBox) {
          const imageData = calculateImageFromRectDataTopAligned(
            { x: rectX, y: rectY, width: rectWidth, height: rectHeight },
            svgData
          );
          imageX = imageData.x;
          imageY = imageData.y;
          imageW = imageData.width;
          imageH = imageData.height;
          console.log('[FITTING] MainGroup Fit:', imageData);
        }
      }

      const imageNode = new Konva.Image({
        image: img,
        x: imageX,
        y: imageY,
        width: imageW,
        height: imageH,
        name: name,
      });

      // Layering and Metadata
      if (name === 'main-group-image') {
        imageNode.setAttr('mainLineY', 0);
        group.add(imageNode);
        imageNode.moveToTop();
      } else {
        group.add(imageNode);
        imageNode.moveToBottom();
      }

      group.getLayer()?.batchDraw();
      URL.revokeObjectURL(img.src);
    };

    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      console.warn('[FITTING] Failed to load part', name);
    };

    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const blobUrl = URL.createObjectURL(blob);
    img.src = blobUrl;
  };

  loadSplitImage(rectSvg, 'rect-group-image');
  loadSplitImage(mainSvg, 'main-group-image');

  if (callback) callback();
};

export interface WallGroupOptions {
  x: number;
  y: number;
  width: number;
  thickness: number;
  scale?: number;
  attachNodeHandlers?: boolean;
}

export function addFittingGroup(
  group: Konva.Group,
  options: FittingGroupOptions,
  callback?: () => void
): Konva.Group {
  const { category, width, height, imagePath, id } = options;
  const rectWidth = width && width > 0 ? width : 100;
  let rectHeight = height && height > 0 ? height : 10;

  if (
    category === Category.FITTING ||
    (category as any) === 'door' ||
    (category as any) === 'opening'
  ) {
    rectHeight = 10;
  }
  const rectX = -rectWidth / 2;
  const rectY = -rectHeight / 2;

  const rect = new Konva.Rect({
    x: rectX,
    y: rectY,
    width: rectWidth,
    height: rectHeight,
    stroke: '#000000',
    strokeWidth: 1,
    listening: true,
    name: 'main_rect',
  });
  group.add(rect);

  if (imagePath) {
    const attachImage = (url: string, svgData?: any) => {
      // HANDLE SPLIT PARTS (If available)
      // HANDLE SPLIT PARTS (If available)
      if (svgData?.parts) {
        handleSplitParts(group, svgData, rectX, rectY, rectWidth, rectHeight, callback);
        return;
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        let imageX = rectX;
        let imageY = rectY;
        let imageW = rectWidth;
        let imageH = rectHeight;

        if (svgData) {
          const imageData = calculateImageFromRectDataTopAligned(
            { x: rectX, y: rectY, width: rectWidth, height: rectHeight },
            svgData
          );
          imageX = imageData.x;
          imageY = imageData.y;
          imageW = imageData.width;
          imageH = imageData.height;
        }

        const imageNode = new Konva.Image({
          image: img,
          x: imageX, // Use Top-Left coordinates directly
          y: imageY,
          width: imageW,
          height: imageH,
          // offsetX: imageW / 2, // REMOVED to keep consistent Top-Left origin
          // offsetY: imageH / 2, // REMOVED to keep consistent Top-Left origin
          name: 'fitting-image',
          fixedHeight: svgData?.fixedHeight, // Pass fixedHeight flag to image node for Handler use
        });

        group.add(imageNode);
        imageNode.moveToBottom();
        group.getLayer()?.batchDraw();

        console.log('[FITTING] addFittingGroup: Image loaded and attached', {
          url,
          svgData: !!svgData,
        });

        if (callback) callback();
      };
      img.onerror = (err) => {
        console.warn('[FITTING] Failed to load image object', url, err);
      };
      img.src = url;
    };

    const tryLoad = (url: string, isFallback: boolean) => {
      if (url.endsWith('.svg')) {
        fetch(url, { mode: 'cors', credentials: 'omit' })
          .then((res) => {
            if (!res.ok) throw new Error(`Status ${res.status}`);
            return res.text();
          })
          .then((svgText) => {
            const svgData = parseSVGText(svgText, url);
            attachImage(url, svgData);
          })
          .catch((err) => {
            console.warn(`[FITTING] Failed to fetch SVG text: ${url}`, err);
            if (!isFallback) {
              const localUrl = getLocalImageUrl(id || '', category, imagePath);
              if (localUrl && localUrl !== url) {
                console.log('[FITTING] Trying fallback local URL', localUrl);
                tryLoad(localUrl, true);
              }
            } else {
              console.log(
                '[FITTING] Fallback failed or no fallback. Trying to load as plain image fit to rect.',
                url
              );
              attachImage(url);
            }
          });
      } else {
        attachImage(url);
      }
    };

    tryLoad(imagePath, false);
  }

  return group;
}

export function createPillarGroup(
  group: Konva.Group,
  options: PillarGroupOptions
): Konva.Group {
  // Fixed size to match wall node dimensions (radius 5 * 2)
  const size = 10;

  // Visual hint for movement (larger square with X)
  // "to hơn" -> size * 2.5
  const hintSize = size * 3;
  const hintGroup = new Konva.Group({
    name: 'pillar-move-hint',
    visible: false, // Hidden by default
    listening: false
  });

  const hintRect = new Konva.Rect({
    x: -hintSize / 2,
    y: -hintSize / 2,
    width: hintSize,
    height: hintSize,
    fill: '#d1d5db', // Light gray (Tailwind gray-300 approx)
    opacity: 0.4,
    stroke: '#000000',
    strokeWidth: 1,
  });

  const hintLine1 = new Konva.Line({
    points: [-hintSize / 2, -hintSize / 2, hintSize / 2, hintSize / 2],
    stroke: '#000000',
    strokeWidth: 1,
    opacity: 0.4
  });

  const hintLine2 = new Konva.Line({
    points: [hintSize / 2, -hintSize / 2, -hintSize / 2, hintSize / 2],
    stroke: '#000000',
    strokeWidth: 1,
    opacity: 0.4
  });

  hintGroup.add(hintRect);
  hintGroup.add(hintLine1);
  hintGroup.add(hintLine2);
  group.add(hintGroup);

  // Create rectangle (square) with black stroke and white opaque background
  const rect = new Konva.Rect({
    x: -size / 2, // Offset from center to top-left
    y: -size / 2, // Offset from center to top-left
    width: size,
    height: size,
    fill: 'rgba(255, 255, 255, 1)', // Trắng đặc (Premium feel)
    stroke: '#434343', // Xám đậm tinh tế (thay vì đen thuần)
    strokeWidth: 1,
    shadowColor: 'black',
    shadowBlur: 3,
    shadowOpacity: 0.15,
    shadowOffset: { x: 0, y: 1 },
    listening: true,
    name: 'pillar-rect',
  });
  group.add(rect);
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
  const centerX = width / 2;
  const centerY = height / 2;
  const rect = new Konva.Rect({
    x: -centerX,
    y: -centerY,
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
    points: [-centerX, linePadding - centerY, centerX, linePadding - centerY],
    stroke: '#9ca3af',
    strokeWidth: lineStrokeWidth,
    listening: true,
    name: 'bim-line-top',
  });
  const bottomLine = new Konva.Line({
    points: [
      -centerX,
      height - linePadding - centerY,
      centerX,
      height - linePadding - centerY,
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

  const defaultWidth = 200;
  const defaultHeight = 300;
  const baseWidth = width !== undefined && width > 0 ? width : defaultWidth;
  const baseHeight =
    height !== undefined && height > 0 ? height : defaultHeight;

  if (imagePath) {
    Konva.Image.fromURL(options.imagePath, (imageNode) => {
      group.add(imageNode);
      console.log('[DOOR] createDoorGroup: imageNode', imageNode);
      imageNode.setAttrs({
        x: -baseWidth / 2,
        y: -baseHeight / 2,
        width: baseWidth,
        height: baseHeight,
      });
    });
  }

  return group;
}

export function addFacilityGroup(
  group: Konva.Group,
  options: FacilityGroupOptions
): Konva.Group {
  const { category, width, height, imagePath, id } = options;
  console.log(
    '[FACILITY] addFacilityGroup:',
    category,
    width,
    height,
    imagePath
  );
  if (imagePath) {
    const localUrl = getLocalImageUrl(id, category, imagePath);

    const isDefaultPath =
      imagePath.includes('default.svg') ||
      (category === Category.WINDOW && imagePath.includes('fittings/')) ||
      (category === Category.FITTING && imagePath.includes('windows/'));

    const urlToTry =
      localUrl && (isDefaultPath || localUrl !== imagePath)
        ? localUrl
        : imagePath;

    if (isDefaultPath && localUrl) {
      console.log(
        `[FACILITY] Replacing default imagePath with menu imagePath for ${category} ${id}:`,
        {
          oldPath: imagePath,
          newPath: localUrl,
        }
      );
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const imageNode = new Konva.Image({
        image: img,
        x: -width / 2,
        y: -height / 2,
        width: width,
        height: height,
        name: 'facility-image',
        listening: true,
      });
      group.add(imageNode);

      // Create Axis-Aligned Bounding Box (AABB) - không xoay, luôn song song với trục X-Y
      // Sẽ được cập nhật khi group xoay để luôn bao quanh facility
      const aabb = new Konva.Rect({
        x: -width / 2,
        y: -height / 2,
        width: width,
        height: height,
        stroke: '#3b82f6', // Blue color for visibility
        strokeWidth: 1,
        // dash: [5, 5],
        listening: false,
        name: 'facility-aabb',
        visible: true, // Hidden by default, can be toggled for debugging
      });
      group.add(aabb);

      console.log(
        '[FACILITY] addFacilityGroup: Image loaded successfully',
        urlToTry
      );
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }
    };
    img.onerror = (error) => {
      if (urlToTry === localUrl && imagePath !== localUrl) {
        console.log(
          '[FACILITY] addFacilityGroup: Local URL failed, trying remote URL',
          imagePath
        );
        const fallbackImg = new Image();
        fallbackImg.crossOrigin = 'anonymous';
        fallbackImg.onload = () => {
          const imageNode = new Konva.Image({
            image: fallbackImg,
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
            name: 'facility-image',
            listening: true,
          });

          group.add(imageNode);

          // Create AABB for fallback image too
          const aabb = new Konva.Rect({
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
            stroke: '#3b82f6',
            strokeWidth: 1,
            // dash: [5, 5],
            listening: false,
            name: 'facility-aabb',
            visible: false,
          });
          group.add(aabb);

          console.log(
            '[FACILITY] addFacilityGroup: Remote image loaded successfully',
            imagePath
          );
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.onerror = () => {
          console.warn(
            '[FACILITY] addFacilityGroup: Both local and remote URLs failed, showing placeholder',
            { localUrl, remoteUrl: imagePath }
          );
          const placeholder = new Konva.Rect({
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
            stroke: '#dc2626',
            strokeWidth: 2,
            fill: '#fee2e2',
            opacity: 0.5,
          });
          group.add(placeholder);
          const errorText = new Konva.Text({
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
            text: 'Image\nFailed',
            fontSize: 12,
            fontFamily: 'Arial',
            fill: '#dc2626',
            align: 'center',
            verticalAlign: 'middle',
          });
          group.add(errorText);

          // Create AABB for placeholder too
          const aabb = new Konva.Rect({
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
            stroke: '#3b82f6',
            strokeWidth: 1,
            // dash: [5, 5],
            listening: false,
            name: 'facility-aabb',
            visible: false,
          });
          group.add(aabb);

          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.src = imagePath;
      } else {
        console.warn(
          '[FACILITY] addFacilityGroup: Failed to load image, showing placeholder',
          urlToTry
        );
        const placeholder = new Konva.Rect({
          x: -width / 2,
          y: -height / 2,
          width: width,
          height: height,
          stroke: '#dc2626',
          strokeWidth: 2,
          fill: '#fee2e2',
          opacity: 0.5,
        });
        group.add(placeholder);
        const errorText = new Konva.Text({
          x: -width / 2,
          y: -height / 2,
          width: width,
          height: height,
          text: 'Image\nFailed',
          fontSize: 12,
          fontFamily: 'Arial',
          fill: '#dc2626',
          align: 'center',
          verticalAlign: 'middle',
        });
        group.add(errorText);

        // Create AABB for placeholder too
        const aabb = new Konva.Rect({
          x: -width / 2,
          y: -height / 2,
          width: width,
          height: height,
          stroke: '#3b82f6',
          strokeWidth: 1,
          // dash: [5, 5],
          listening: false,
          name: 'facility-aabb',
          visible: false,
        });
        group.add(aabb);

        const layer = group.getLayer();
        if (layer) {
          layer.batchDraw();
        }
      }
    };
    img.src = urlToTry;
  }
  return group;
}

/**
 * Update the Axis-Aligned Bounding Box (AABB) of a facility group
 * AABB is a rectangle that doesn't rotate but expands/shrinks to contain the rotated facility
 * @param group - The facility group containing the AABB
 */
export function updateFacilityAABB(group: Konva.Group): void {
  const aabb = group.findOne('.facility-aabb') as Konva.Rect;
  if (!aabb) {
    console.warn('[DEBUG FACILITY AABB] AABB not found in group');
    return;
  }

  // Get the facility image or rect
  const facilityImage = group.findOne('.facility-image') as Konva.Image | Konva.Rect;
  if (!facilityImage) {
    console.warn('[DEBUG FACILITY AABB] Facility image not found in group');
    return;
  }

  // Use getClientRect to get the axis-aligned bounding box of the image
  // This automatically handles rotation and gives us the AABB in parent coordinates
  const clientRect = facilityImage.getClientRect({ relativeTo: group });

  console.log('[DEBUG FACILITY AABB] ClientRect:', {
    imageRotation: facilityImage.rotation(),
    groupRotation: group.rotation(),
    clientRect,
    imageSize: { width: facilityImage.width(), height: facilityImage.height() },
    imagePos: { x: facilityImage.x(), y: facilityImage.y() }
  });

  // Update AABB to match the client rect
  aabb.x(clientRect.x);
  aabb.y(clientRect.y);
  aabb.width(clientRect.width);
  aabb.height(clientRect.height);
  aabb.rotation(0); // Always keep AABB axis-aligned

  console.log('[DEBUG FACILITY AABB] Updated:', {
    imageRotation: facilityImage.rotation(),
    groupRotation: group.rotation(),
    aabbBounds: {
      x: clientRect.x,
      y: clientRect.y,
      width: clientRect.width,
      height: clientRect.height
    }
  });
}

/**
 * Toggle visibility of all AABBs in a layer (for debugging)
 * @param layer - The Konva layer containing facility groups
 * @param visible - Whether to show or hide AABBs
 */
export function toggleFacilityAABBs(layer: Konva.Layer, visible: boolean): void {
  const aabbs = layer.find('.facility-aabb') as Konva.Rect[];
  aabbs.forEach(aabb => {
    aabb.visible(visible);
  });
  layer.batchDraw();
  console.log(`[FACILITY AABB] Toggled visibility to ${visible} for ${aabbs.length} AABBs`);
}

/**
 * Show AABB for a specific facility group (for debugging)
 * @param group - The facility group
 * @param visible - Whether to show or hide the AABB
 */
export function showFacilityAABB(group: Konva.Group, visible: boolean = true): void {
  const aabb = group.findOne('.facility-aabb') as Konva.Rect;
  if (aabb) {
    aabb.visible(visible);
    // Update AABB to ensure it's current
    updateFacilityAABB(group);
    group.getLayer()?.batchDraw();
    console.log(`[FACILITY AABB] Set visibility to ${visible} for group ${group.id()}`);
  } else {
    console.warn(`[FACILITY AABB] AABB not found for group ${group.id()}`);
  }
}



export function createWallGroup(
  group: Konva.Group,
  options: WallGroupOptions
): Konva.Group {
  const { x, y, width, scale, attachNodeHandlers = true } = options;
  const thickness = 10;
  const startPoint: Point2D = { x: -width / 2, y: 0 };
  const endPoint: Point2D = { x: width / 2, y: 0 };
  const wallLine = new Konva.Line({
    points: [startPoint.x, startPoint.y, endPoint.x, endPoint.y],
    stroke: '#4a5568',
    strokeWidth: thickness,
    lineCap: 'round',
    lineJoin: 'round',
    listening: true,
    name: 'room-wall',
  });
  group.add(wallLine);

  const nodeRadius = 5;
  const startNode = new Konva.Circle({
    x: startPoint.x,
    y: startPoint.y,
    radius: nodeRadius,
    fill: '#ef4444',
    stroke: '#ffffff',
    strokeWidth: 1,
    listening: true,
    name: 'wall-node-start',
    draggable: true,
  });
  const endNode = new Konva.Circle({
    x: endPoint.x,
    y: endPoint.y,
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
  if (attachNodeHandlers) {
    addWallNodeHandlers(startNode, group, true);
    addWallNodeHandlers(endNode, group, false);
  }
  return group;
}

export function addWallNodeHandlers(
  node: Konva.Circle,
  group: Konva.Group,
  isStart: boolean
): void {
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

export function createGroup(
  options: {
    id: number;
    category: Category;
    x: number;
    y: number;
    width: number;
    height: number;
    scale?: number;
    imagePath?: string;
    identifier: string;
    listening?: boolean;
    draggable?: boolean;
    attachNodeHandlers?: boolean;
    rotate?: number;
  },
  callback?: () => void
): Konva.Group {
  const {
    id,
    category,
    x,
    y,
    width,
    height,
    scale,
    imagePath,
    identifier,
    listening,
    draggable,
    rotate,
    attachNodeHandlers = true,
  } = options;
  console.log('[GROUP] createGroup: options', {
    id: options.id,
    category: options.category,
    x: options.x,
    y: options.y,
    width: options.width,
    height: options.height,
    rotate: options.rotate ?? 0,
    scale: options.scale,
    imagePath: options.imagePath,
    identifier: options.identifier,
    hasWidth:
      options.width !== undefined &&
      options.width !== null &&
      options.width > 0,
    hasHeight:
      options.height !== undefined &&
      options.height !== null &&
      options.height > 0,
  });

  const scaledX = scale ? x / scale : x;
  const scaledY = scale ? -y / scale : -y;
  const group = new Konva.Group({
    x: scaledX,
    y: scaledY,
    scaleX: scale ? 1 / scale : 1,
    scaleY: scale ? -1 / scale : 1,
    listening: listening,
    draggable: draggable,
    name: `${category}-group`,
    id: identifier,
    rotation: rotate ? -rotate : 0,
  });
  const categoryStr = String(category);
  let mappedCategory: Category = category as Category;
  if (categoryStr === 'opening' || categoryStr === 'door') {
    mappedCategory = Category.FITTING;
  }

  if (category === Category.WINDOW || isWindowKey(id)) {
    console.log('[FACILITY] createGroup: WINDOW', {
      category,
      id,
      isWindowKey: isWindowKey(id),
      imagePath: options.imagePath,
    });

    if (!options.imagePath && id) {
      const menuImagePath = getLocalImageUrl(
        id,
        Category.WINDOW,
        options.imagePath
      );
      if (menuImagePath) {
        options.imagePath = menuImagePath;
        console.log(
          `[FACILITY] Using imagePath from menu for window ${id}:`,
          menuImagePath
        );
      } else {
        console.warn(`[FACILITY] No imagePath found in menu for window ${id}`);
      }
    }

    group.setAttr('name', 'window-group');
    return addFittingGroup(group, options, callback);
  }
  if (mappedCategory === Category.FITTING || isFittingKey(id)) {
    console.log('[FACILITY] createGroup: FITTING', {
      category,
      mappedCategory,
      id,
      isFittingKey: isFittingKey(id),
    });
    return addFittingGroup(group, options, callback);
  }
  else if (
    id === StructureKey.WALL ||
    String(id) === String(StructureKey.WALL)
  ) {
    console.log('[FACILITY] createGroup: STRUCTURE', { id });
    group.setAttr('name', 'wall-group');
    const wallOptions: WallGroupOptions = {
      x: x,
      y: y,
      width: width,
      thickness: 10,
      scale: scale,
      attachNodeHandlers: attachNodeHandlers
    }
    return createWallGroup(group, wallOptions);
  } else if (
    id === StructureKey.PILLAR ||
    String(id) === String(StructureKey.PILLAR) ||
    category === Category.PILLAR
  ) {
    console.log('[FACILITY] createGroup: PILLAR', { id });
    group.setAttr('name', 'pillar-group');
    const pillarOptions: PillarGroupOptions = {
      x: x,
      y: y,
      size: width, // Default pillar logic uses width as size (square)
    };
    return createPillarGroup(group, pillarOptions);
  }
  else if (category === Category.SHAPE || isShapeType(id)) {
    group.setAttr('name', 'shape-group');
    return addFacilityGroup(group, options);
  }
  else if (
    category === Category.VENTILATION_EQUIPMENT ||
    isVentilationEquipmentKey(id)
  ) {
    group.setAttr('name', 'ventilation-equipment-group');
    return addFacilityGroup(group, options);
  }
  else if (category === Category.STAIR || isStairKey(id)) {
    group.setAttr('name', 'stair-group');
    return addFacilityGroup(group, options);
  }
  else if (category === Category.EQUIPMENT || isEquipmentKey(id)) {
    group.setAttr('name', 'equipment-group');
    return addFacilityGroup(group, options);
  }
  else if (category === Category.ELECTRICAL || isElectricalKey(id)) {
    group.setAttr('name', 'electrical-group');
    return addFacilityGroup(group, options);
  }
  else if (category === Category.ROOM || isRoomKey(id)) {
    group.setAttr('name', 'room-group');
    return addFacilityGroup(group, options);
  }
  else if (category === Category.OBJECT || isObjectType(id)) {
    group.setAttr('name', 'object-group');
    return addFacilityGroup(group, options);
  }
  else {
    console.log('[FACILITY] createGroup: DEFAULT FACILITY', { category, id });
    return addFacilityGroup(group, options);
  }
}

export interface IDimensionEntity {
  start: Point2D;
  end: Point2D;
  label: string;
}

export function drawDimensions(
  container: Konva.Group,
  dimensions: IDimensionEntity[],
  options: {
    scaleFactor?: number;
    unitLabel?: string;
  } = {}
) {
  const { scaleFactor = 0.01, unitLabel = '' } = options;

  const oldGroup = container.find('.auto-dimensions');
  oldGroup.forEach((node) => node.destroy());

  if (!dimensions || dimensions.length === 0) return;

  const group = new Konva.Group({ name: 'auto-dimensions' });

  dimensions.forEach((dim) => {
    const start = dim.start;
    const end = dim.end;

    const line = new Konva.Line({
      points: [start.x, start.y, end.x, end.y],
      stroke: '#000000',
      strokeWidth: 0.01,
    });

    const tickLen = 0.05;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const tickAngle = angle + Math.PI / 2;

    const dx = Math.cos(tickAngle) * tickLen;
    const dy = Math.sin(tickAngle) * tickLen;

    const startTick = new Konva.Line({
      points: [start.x - dx, start.y - dy, start.x + dx, start.y + dy],
      stroke: '#000000',
      strokeWidth: 0.01,
    });
    const endTick = new Konva.Line({
      points: [end.x - dx, end.y - dy, end.x + dx, end.y + dy],
      stroke: '#000000',
      strokeWidth: 0.01,
    });

    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;

    const angleDeg =
      (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
    let textRotation = angleDeg;
    if (textRotation > 90 || textRotation <= -90) textRotation += 180;

    const dimLength = Math.hypot(end.x - start.x, end.y - start.y);
    // const worldFontSize = ViewerConfig.DIMENSION.FONT_SIZE * scaleFactor;
    // const maxLabelWidth = worldFontSize * 3.5;

    // const isVertical = dimLength < maxLabelWidth;
    // if (isVertical) {
    //   textRotation -= 90;
    // }

    const text = new Konva.Text({
      x: midX,
      y: midY,
      text: dim.label, // Remove unitLabel completely
      fontSize: ViewerConfig.DIMENSION.FONT_SIZE,
      fill: '#000000',
      fontFamily: ViewerConfig.DIMENSION.FONT_FAMILY,
      rotation: textRotation,
      scaleX: scaleFactor,
      scaleY: -scaleFactor,
      align: 'center',
      verticalAlign: 'bottom',
    });

    // Calculate padding to ensure text is above the line
    // Use text height + padding to push text completely above the line
    const textHeight = text.height();
    const padding = textHeight + ViewerConfig.DIMENSION.TEXT_PADDING;

    // Luôn căn giữa theo chiều ngang và cách một khoảng padding theo chiều dọc
    text.offsetX(text.width() / 2);
    text.offsetY(padding);

    group.add(line);
    group.add(startTick);
    group.add(endTick);
    group.add(text);
  });

  container.add(group);
}


