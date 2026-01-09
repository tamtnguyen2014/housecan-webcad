/**
 * DrawingUtils.ts
 * Utility functions for drawing operations
 * Moved from DrawingHelper.ts
 */

import Konva from 'konva';
import { Point } from '../../FloorPlan/types';
import { Category, getLocalImageUrl, StructureKey, FittingKey, ShapeKey, WindowKey, VentilationEquipmentKey, StairKey, EquipmentKey, ElectricalKey, RoomKey, ObjectKey } from '../../Services';
import { Point2D } from './MathUtils';
import * as THREE from 'three';
import { IMetaData } from '../Properties/IMetaData';

// ========= SVG PARSING TYPES =========

// Common interface for rectangular dimensions
export interface IRectDimensions {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SVGViewBoxData extends IRectDimensions { }

export interface SVGRectData extends IRectDimensions { }

export interface SVGData {
  viewBox: SVGViewBoxData;
  mainRect: SVGRectData;
}

export interface ImageNodeDimensions extends IRectDimensions { }

// ========= SVG PARSING FUNCTIONS =========

/**
 * Parse SVG text and extract viewBox and main_rect data
 */
export function parseSVGText(svgText: string, svgUrl?: string): SVGData | null {
  if (!svgText) return null;

  console.log('[SVG] parseSVGText: SVG length', svgText.length);
  console.log('[SVG] parseSVGText: SVG preview', svgText.substring(0, 500));

  try {
    const parser = new DOMParser();
    const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
    console.log('[SVG] parseSVGText: SVG doc', svgDoc, svgUrl);

    const svgEl = svgDoc.documentElement;
    console.log('[SVG] parseSVGText: Parsed SVG', {
      svgEl: svgEl,
      tagName: svgEl.tagName,
      viewBox: svgEl.getAttribute('viewBox'),
      width: svgEl.getAttribute('width'),
      height: svgEl.getAttribute('height'),
      childCount: svgEl.childNodes.length,
    });

    // Parse viewBox để lấy x, y, width và height
    const viewBoxStr = svgEl.getAttribute('viewBox');
    let viewBoxData: SVGViewBoxData | null = null;

    if (viewBoxStr) {
      const viewBoxParts = viewBoxStr.split(/\s+/).map(Number);
      if (viewBoxParts.length >= 4) {
        // viewBox format: "x y width height"
        viewBoxData = {
          x: viewBoxParts[0],
          y: viewBoxParts[1],
          width: viewBoxParts[2],
          height: viewBoxParts[3],
        };
      }
    }

    if (!viewBoxData) {
      console.warn('[SVG] parseSVGText: No viewBox found in SVG');
      return null;
    }

    // Tìm và lấy thông tin của tag <rect> với id là main_rect
    const mainRect = svgDoc.getElementById('main_rect');
    if (!mainRect) {
      console.warn('[SVG] parseSVGText: main_rect element not found in SVG');
      console.log('[SVG] parseSVGText: ViewBox only', {
        viewBox: {
          raw: viewBoxStr,
          ...viewBoxData,
        },
      });
      return null;
    }

    const rectX = mainRect.getAttribute('x');
    const rectY = mainRect.getAttribute('y');
    const rectWidth = mainRect.getAttribute('width');
    const rectHeight = mainRect.getAttribute('height');

    const mainRectData: SVGRectData = {
      x: rectX ? parseFloat(rectX) : 0,
      y: rectY ? parseFloat(rectY) : 0,
      width: rectWidth ? parseFloat(rectWidth) : 0,
      height: rectHeight ? parseFloat(rectHeight) : 0,
    };

    console.log('[SVG] parseSVGText: SVG Dimensions', {
      viewBox: {
        raw: viewBoxStr,
        ...viewBoxData,
      },
      main_rect: {
        ...mainRectData,
      },
    });

    return {
      viewBox: viewBoxData,
      mainRect: mainRectData,
    };
  } catch (parseError) {
    console.error('[SVG] parseSVGText: SVG parse error', parseError);
    return null;
  }
}

/**
 * Update rect position in Konva group based on SVG data
 */
export function updateRectFromSVGData(
  group: Konva.Group,
  svgData: SVGData,
  imageNodeDimensions: ImageNodeDimensions
): boolean {
  const { viewBox, mainRect } = svgData;
  const {
    x: imageNodeX,
    y: imageNodeY,
    width: imageNodeWidth,
    height: imageNodeHeight,
  } = imageNodeDimensions;

  console.log('[SVG] updateRectFromSVGData: svgViewBoxData', viewBox);
  console.log('[SVG] updateRectFromSVGData: svgMainRectData', mainRect);

  // Tính tỷ lệ scale từ SVG viewBox sang Konva imageNode
  const scaleX = imageNodeWidth / viewBox.width;
  const scaleY = imageNodeHeight / viewBox.height;

  // Tính vị trí rect trong hệ tọa độ Konva
  // Công thức: (rect.x - viewBox.x) * scale + imageNode.x
  const rectX = (mainRect.x - viewBox.x) * scaleX + imageNodeX;
  const rectY = (mainRect.y - viewBox.y) * scaleY + imageNodeY;
  const rectWidth = mainRect.width * scaleX;
  const rectHeight = mainRect.height * scaleY;

  console.log('[SVG] updateRectFromSVGData: Calculated rect position', {
    scale: { x: scaleX, y: scaleY },
    rect: {
      x: rectX,
      y: rectY,
      width: rectWidth,
      height: rectHeight,
    },
  });

  // Tạo hoặc cập nhật rect với vị trí đã tính
  let rect = group.findOne('.main_rect') as Konva.Rect | null;
  console.log('[SVG] updateRectFromSVGData: rect', rect);

  if (!rect) {
    rect = new Konva.Rect({
      x: rectX,
      y: rectY,
      width: rectWidth,
      height: rectHeight,
      stroke: '#9ca3af',
      strokeWidth: 2,
      listening: true,
      name: 'main_rect',
    });
    group.add(rect);
  } else {
    rect.setAttrs({
      x: rectX,
      y: rectY,
      width: rectWidth,
      height: rectHeight,
    });
  }

  return true;
}

/**
 * Calculate image position and dimensions based on target rect and SVG data
 * (Reverse of updateRectFromSVGData)
 */
export function calculateImageFromRectData(
  targetRect: SVGRectData,
  svgData: SVGData
): SVGRectData {
  const { viewBox, mainRect } = svgData;

  // Calculate scale factors (Target / Source)
  const sX = targetRect.width / mainRect.width;
  const sY = targetRect.height / mainRect.height;

  // Calculate Image Dimensions
  const imageWidth = viewBox.width * sX;
  const imageHeight = viewBox.height * sY;

  // Calculate Image Position
  // Formula: rectX = (mainRect.x - viewBox.x) * sX + imageX
  // => imageX = rectX - (mainRect.x - viewBox.x) * sX
  const imageX = targetRect.x - (mainRect.x - viewBox.x) * sX;
  const imageY = targetRect.y - (mainRect.y - viewBox.y) * sY;

  return {
    x: imageX,
    y: imageY,
    width: imageWidth,
    height: imageHeight
  };
}

/**
 * Load and parse SVG from URL, then update rect in group
 */
export function loadAndParseSVG(
  svgUrl: string,
  group: Konva.Group,
  imageNodeDimensions: ImageNodeDimensions,
  options: {
    id: string;
    category: Category;
  },
  callback?: () => void
): void {
  if (!svgUrl || !svgUrl.endsWith('.svg')) {
    return;
  }

  console.log('[SVG] loadAndParseSVG: Fetching SVG', svgUrl);

  fetch(svgUrl, {
    mode: 'cors',
    credentials: 'omit',
  })
    .then((response) => {
      if (!response.ok) {
        console.warn(
          '[SVG] loadAndParseSVG: Failed to fetch SVG (CORS?), trying local URL:',
          response.status,
          response.statusText,
          svgUrl
        );
        // Try local URL
        const localUrl = getLocalImageUrl(options.id, options.category);
        if (localUrl && localUrl !== svgUrl && localUrl.endsWith('.svg')) {
          console.log('[SVG] loadAndParseSVG: Trying local URL', localUrl);
          return fetch(localUrl, {
            mode: 'cors',
            credentials: 'omit',
          });
        }
        return null;
      }
      return response;
    })
    .then((response) => {
      if (!response) return null;
      return response.text();
    })
    .then((svgText) => {
      if (svgText) {
        const svgData = parseSVGText(svgText, svgUrl);
        if (svgData) {
          const rectAdded = updateRectFromSVGData(
            group,
            svgData,
            imageNodeDimensions
          );
          console.log('[SVG] loadAndParseSVG: rectAdded', rectAdded);
          if (rectAdded) {
            const layer = group.getLayer();
            if (layer) {
              layer.batchDraw();
            }
          }
        }
      } else {
        // If still no response, try local URL directly
        const localUrl = getLocalImageUrl(options.id, options.category);
        if (localUrl && localUrl !== svgUrl && localUrl.endsWith('.svg')) {
          console.log('[SVG] loadAndParseSVG: Fetching local SVG', localUrl);
          fetch(localUrl, {
            mode: 'cors',
            credentials: 'omit',
          })
            .then((localResponse) => {
              if (localResponse.ok) {
                return localResponse.text();
              }
              return null;
            })
            .then((localSvgText) => {
              if (localSvgText) {
                const svgData = parseSVGText(localSvgText, localUrl);
                if (svgData) {
                  const rectAdded = updateRectFromSVGData(
                    group,
                    svgData,
                    imageNodeDimensions
                  );
                  console.log('[SVG] loadAndParseSVG: rectAdded', rectAdded);
                  if (rectAdded) {
                    const layer = group.getLayer();
                    if (layer) {
                      layer.batchDraw();
                    }
                  }
                }
              }
            })
            .catch((localErr) => {
              console.error(
                '[SVG] loadAndParseSVG: Failed to fetch local SVG',
                localUrl,
                localErr
              );
            });
        }
      }
    })
    .then(() => {
      if (callback) {
        callback();
      }
    })
    .catch((err) => {
      console.warn(
        '[SVG] loadAndParseSVG: SVG fetch error (CORS?), trying local URL',
        svgUrl,
        err
      );

      // Try local URL as fallback
      const localUrl = getLocalImageUrl(options.id, options.category);
      if (localUrl && localUrl !== svgUrl && localUrl.endsWith('.svg')) {
        console.log(
          '[SVG] loadAndParseSVG: Fetching local SVG as fallback',
          localUrl
        );
        fetch(localUrl, {
          mode: 'cors',
          credentials: 'omit',
        })
          .then((localResponse) => {
            if (localResponse.ok) {
              return localResponse.text();
            }
            return null;
          })
          .then((localSvgText) => {
            if (localSvgText) {
              const svgData = parseSVGText(localSvgText, localUrl);
              if (svgData) {
                const rectAdded = updateRectFromSVGData(
                  group,
                  svgData,
                  imageNodeDimensions
                );
                console.log('[SVG] loadAndParseSVG: rectAdded', rectAdded);
                if (rectAdded) {
                  const layer = group.getLayer();
                  if (layer) {
                    layer.batchDraw();
                  }
                }
              }
            }
          })
          .catch((localErr) => {
            console.error(
              '[SVG] loadAndParseSVG: Failed to fetch local SVG',
              localUrl,
              localErr
            );
          });
      }
    });
}

// ========= WALL HANDLER FUNCTIONS =========

/**
 * Handle node drag event for wall nodes
 */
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
export function updateWallGeometry(group: Konva.Group): void {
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
 * Convert two points to pillar data (square/rectangle)
 */
export function convertToPillarData(
  startPos: Point,
  endPos: Point,
  structureType?: any
): any {
  // Calculate rectangle dimensions from 2 points
  const width = Math.abs(endPos.x - startPos.x);
  const height = Math.abs(endPos.y - startPos.y);

  // Use the larger dimension for square, or use provided width/height
  const size =
    Math.max(width, height) ||
    structureType?.width ||
    structureType?.height ||
    100;
  const finalSize = size > 0 ? size : 100;

  // Calculate center (midpoint of the two points)
  const centerX = (startPos.x + endPos.x) / 2;
  const centerY = (startPos.y + endPos.y) / 2;

  // Create pillar transform (no rotation, just position)
  const pillarTransform = new THREE.Matrix4();
  pillarTransform.setPosition(centerX, 0, -centerY);

  const pillarTransformArray = new Array(16);
  pillarTransform.toArray(pillarTransformArray);

  // Get pillar dimensions from structureType or use defaults
  const pillarHeight = structureType?.height || 3000;

  return {
    identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    id: structureType?.id?.toString() || '',
    name: structureType?.name || 'Pillar',
    category: { structure: {} },
    story: 'default',
    parentIdentifier: null,
    transform: pillarTransformArray,
    dimensions: [finalSize, pillarHeight, finalSize], // [width, height, depth] - square pillar
    x: centerX,
    y: centerY,
    width: finalSize,
    height: finalSize,
    size: finalSize,
    imagePath: structureType?.imagePath,
    rotate: 0, // Góc quay ban đầu, mặc định = 0
  };
}

/**
 * Shape drawing utilities based on ShapeRenderer implementation
 */
import { RectangleData, CircleData, OvalData, TriangleData, LineData, ArrowData, TextData, FreeDrawData } from '../Types';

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
 * Convert single point to pillar data (square at point location)
 */
export function convertToPillarDataFromPoint(
  centerPos: Point,
  structureType?: any
): any {
  // Use provided width/height or default size
  const size = structureType?.width || structureType?.height || 100;

  // Create pillar transform (no rotation, just position)
  const pillarTransform = new THREE.Matrix4();
  pillarTransform.setPosition(centerPos.x, 0, -centerPos.y);

  const pillarTransformArray = new Array(16);
  pillarTransform.toArray(pillarTransformArray);

  // Get pillar dimensions from structureType or use defaults
  const pillarHeight = structureType?.height || 3000;

  return {
    identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    id: structureType?.id?.toString() || '',
    name: structureType?.name || 'Pillar',
    category: { structure: {} },
    story: 'default',
    parentIdentifier: null,
    transform: pillarTransformArray,
    dimensions: [size, pillarHeight, size], // [width, height, depth] - square pillar
    x: centerPos.x,
    y: centerPos.y,
    width: size,
    height: size,
    size: size,
    imagePath: structureType?.imagePath,
    rotate: 0, // Góc quay ban đầu, mặc định = 0
  };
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
export function isFittingKey(id: string | number): boolean {
  return isKeyInEnum(id, FittingKey);
}

/**
 * Kiểm tra xem id có phải là ShapeKey không
 */
export function isShapeType(id: string | number): boolean {
  return isKeyInEnum(id, ShapeKey);
}

/**
 * Kiểm tra xem id có phải là WindowKey không
 */
export function isWindowKey(id: string | number): boolean {
  return isKeyInEnum(id, WindowKey);
}

/**
 * Kiểm tra xem id có phải là VentilationEquipmentKey không
 */
export function isVentilationEquipmentKey(id: string | number): boolean {
  return isKeyInEnum(id, VentilationEquipmentKey);
}

/**
 * Kiểm tra xem id có phải là StairKey không
 */
export function isStairKey(id: string | number): boolean {
  return isKeyInEnum(id, StairKey);
}

/**
 * Kiểm tra xem id có phải là EquipmentKey không
 */
export function isEquipmentKey(id: string | number): boolean {
  return isKeyInEnum(id, EquipmentKey);
}

/**
 * Kiểm tra xem id có phải là ElectricalKey không
 */
export function isElectricalKey(id: string | number): boolean {
  return isKeyInEnum(id, ElectricalKey);
}

/**
 * Kiểm tra xem id có phải là RoomKey không
 */
export function isRoomKey(id: string | number): boolean {
  return isKeyInEnum(id, RoomKey);
}

/**
 * Kiểm tra xem id có phải là ObjectKey không
 */
export function isObjectType(id: string | number): boolean {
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

