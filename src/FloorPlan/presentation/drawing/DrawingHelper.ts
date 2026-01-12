/**
 * DrawingHelper.ts
 * Group factory and config factories for door, BIM, pillar
 */

import Konva from 'konva';
import { Point, EquipmentType, FittingType } from '../../types';
import * as THREE from 'three';
import { RoofEntity } from '../../../Optiframe/Utils/3DGeometryUtils';
import {
  Category,
  getLocalImageUrl,
  StructureKey,
  FittingKey,
  ShapeKey,
  WindowKey,
  VentilationEquipmentKey,
  StairKey,
  EquipmentKey,
  ElectricalKey,
  RoomKey,
  ObjectKey,
  FacilityItem,
  FittingItem,
  StairItem,
  EquipmentItem,
  ElectricalItem,
  VentilationItem,
  WindowItem,
} from '../../../Services';
import { FacilityType } from '../../types/FacilityType';
import {
  Point2D,
  loadAndParseSVG,
  calculateImageFromRectData,
  parseSVGText,
  handleNodeDrag,
  handleNodeDragEnd,
  isFittingKey,
  isShapeType,
  isWindowKey,
  isVentilationEquipmentKey,
  isStairKey,
  isEquipmentKey,
  isElectricalKey,
  isRoomKey,
  isObjectType,
  initMetaData,
  ImageNodeDimensions,
} from '../../../Optiframe/Utils';
import { ViewerConfig } from '../../../FloorPlan/constants/ViewerConfig';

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

  // 1. Draw main_rect immediately based on JSON data
  // Assuming width/height from JSON are the target dimensions for the rect
  const rectWidth = width && width > 0 ? width : 100;

  // Use a smaller default height (thickness) if not provided.
  // CRITICAL: For FITTINGS/DOORS, force height to 10 (wall thickness) because JSON data often has large values
  // that represent physical depth/height rather than 2D plan thickness.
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
    stroke: '#9ca3af',
    strokeWidth: 2,
    listening: true,
    name: 'main_rect',
  });
  group.add(rect);

  // 2. Load Image/SVG and attach to rect
  if (imagePath) {
    const attachImage = (url: string, svgData?: any) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        let imageX = rectX;
        let imageY = rectY;
        let imageW = rectWidth;
        let imageH = rectHeight;

        if (svgData) {
          const imageData = calculateImageFromRectData(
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
          x: imageX + imageW / 2,
          y: imageY + imageH / 2,
          width: imageW,
          height: imageH,
          offsetX: imageW / 2,
          offsetY: imageH / 2,
          name: 'fitting-image',
        });

        // Add image BEHIND the rect
        group.add(imageNode);
        imageNode.moveToBottom();

        // Re-draw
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
      // If SVG, fetch text first to parse coordinates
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
              // Try fallback
              const localUrl = getLocalImageUrl(id || '', category, imagePath);
              if (localUrl && localUrl !== url) {
                console.log('[FITTING] Trying fallback local URL', localUrl);
                tryLoad(localUrl, true);
              }
            } else {
              // Last resort: try to load as plain image purely (maybe fetch failed but img tag works? unlikely for local)
              // Or just give up on SVG parsing and fit to rect
              console.log(
                '[FITTING] Fallback failed or no fallback. Trying to load as plain image fit to rect.',
                url
              );
              attachImage(url);
            }
          });
      } else {
        // Not SVG, just load and fit
        attachImage(url);
      }
    };

    tryLoad(imagePath, false);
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
  const centerX = size / 2;
  const centerY = size / 2;
  const rect = new Konva.Rect({
    x: -centerX,
    y: -centerY,
    width: size,
    height: size,
    fill: 'rgba(200,200,200,0.3)',
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
    name: 'pillar-rect',
  });
  group.add(rect);
  const crossLength = size * 0.6,
    crossThickness = size * 0.1;
  const horizontalLine = new Konva.Line({
    points: [
      -crossLength / 2,
      -crossThickness / 2,
      crossLength / 2,
      -crossThickness / 2,
      crossLength / 2,
      crossThickness / 2,
      -crossLength / 2,
      crossThickness / 2,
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
      -crossThickness / 2,
      -crossLength / 2,
      crossThickness / 2,
      -crossLength / 2,
      crossThickness / 2,
      crossLength / 2,
      -crossThickness / 2,
      crossLength / 2,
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

  // Use provided width/height or default size for temporary rect
  const defaultWidth = 200;
  const defaultHeight = 300;
  const baseWidth = width !== undefined && width > 0 ? width : defaultWidth;
  const baseHeight =
    height !== undefined && height > 0 ? height : defaultHeight;
  // const tempRect = new Konva.Rect({
  //   x: -baseWidth / 2,
  //   y: -baseHeight / 2,
  //   width: baseWidth,
  //   height: baseHeight,
  //   fill: undefined, // Transparent
  //   stroke: '#dc2626', // Red border
  //   strokeWidth: 2,
  //   listening: true,
  //   name: 'stair-rect-temp',
  //   id: identifier ? `stair-rect-temp-${identifier}` : undefined,
  // });
  // group.add(tempRect);

  // Load image to get dimensions
  // if (imagePath) {
  //   const img = new Image();
  //   img.onload = () => {
  //     const backgroundRect = new Konva.Rect({
  //       x: -baseWidth / 2,
  //       y: -baseHeight / 2,
  //       width: baseWidth,
  //       height: baseHeight,
  //       fill: undefined, // Transparent background
  //       stroke: '#dc2626', // Red border
  //       strokeWidth: 2,
  //       listening: true, // Enable listening so group can be dragged
  //       name: 'stair-background-rect',
  //       id: identifier ? `stair-rect-${identifier}` : undefined,
  //     });

  //     // Create image with actual dimensions
  //     const stairImage = new Konva.Image({
  //       x: -baseWidth / 2,
  //       y: -baseHeight / 2,
  //       width: baseWidth,
  //       height: baseHeight,
  //       image: img,
  //       listening: true, // Enable listening so group can be dragged
  //       name: 'stair-image',
  //     });

  //     // Remove temporary rect and add actual rect and image
  //     const tempRect = group.findOne(
  //       (node: Konva.Node) => node.name() === 'stair-rect-temp'
  //     );
  //     if (tempRect) {
  //       tempRect.destroy();
  //     }

  //     group.add(backgroundRect);
  //     group.add(stairImage);

  //     // Update group y position to account for baseHeight
  //     // group.y(scaledY - baseHeight)

  //     // Emit event to notify that image has loaded so transformer can be updated
  //     const stage = group.getStage();
  //     if (stage) {
  //       const customEvent = new CustomEvent('stair-image-loaded', {
  //         detail: { identifier, group },
  //       });
  //       stage.content?.dispatchEvent(customEvent);
  //     }

  //     group.getLayer()?.batchDraw();
  //   };
  //   img.onerror = () => {
  //     console.warn('[IMAGE] Failed to load stair image:', imagePath);

  //     // Remove temporary rect if exists
  //     const tempRect = group.findOne(
  //       (node: Konva.Node) => node.name() === 'stair-rect-temp'
  //     );
  //     if (tempRect) {
  //       tempRect.destroy();
  //     }

  //     // Use provided width/height or default size
  //     const textWidth = width !== undefined && width > 0 ? width : defaultWidth;
  //     const textHeight =
  //       height !== undefined && height > 0 ? height : defaultHeight;

  //     // Add text as fallback
  //     const stairText = new Konva.Text({
  //       x: 0,
  //       y: 0,
  //       width: textWidth,
  //       height: textHeight,
  //       text: '🪜',
  //       fontSize: Math.min(textWidth, textHeight) * 0.5,
  //       fontFamily: 'Arial',
  //       align: 'center',
  //       verticalAlign: 'middle',
  //       listening: true, // Enable listening so group can be dragged
  //       name: 'stair-text',
  //     });
  //     group.add(stairText);
  //     group.getLayer()?.batchDraw();
  //   };
  //   img.src = imagePath;
  // }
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
    // Ưu tiên thử local URL trước nếu có (tránh CORS issues), fallback về imagePath (cloud URL) nếu không có
    const localUrl = getLocalImageUrl(id, category, imagePath);

    // Nếu imagePath là default.svg hoặc không đúng category, ưu tiên dùng localUrl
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
        name: 'facility-image', // Thêm class name để có thể tìm và resize
        listening: true, // Cho phép click vào hình ảnh để trigger transformer
      });
      group.add(imageNode);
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
      // Nếu đã thử local URL và fail, thử remote URL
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
            name: 'facility-image', // Thêm class name để có thể tìm và resize
            listening: true, // Cho phép click vào hình ảnh để trigger transformer
          });

          group.add(imageNode);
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
          // Cả hai đều fail, hiển thị placeholder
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
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.src = imagePath;
      } else {
        // Không có local URL hoặc đã thử cả hai, hiển thị placeholder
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
        const layer = group.getLayer();
        if (layer) {
          layer.batchDraw();
        }
      }
    };
    img.src = urlToTry;
    // Konva.Image.fromURL(imagePath, (imageNode) => {
    //   group.add(imageNode);
    //   console.log('[DOOR] createDoorGroup: imageNode', imageNode);
    //   imageNode.setAttrs({
    //     x: -width / 2 ,
    //     y: -height / 2,
    //     width: width,
    //     height: height,
    //   });
    // });
  }
  return group;
}

export function createWallGroup(
  group: Konva.Group,
  options: FacilityGroupOptions
): Konva.Group {
  const { x, y, width, scale, attachNodeHandlers = true } = options;
  const thickness = 10;
  // const scaledX = scale ? x / scale : x;
  // const scaledY = scale ? -y / scale : -y;
  // const group = new Konva.Group({
  //   x: scaledX,
  //   y: scaledY,
  //   scaleX: scale ? 1 / scale : 1,
  //   scaleY: scale ? -1 / scale : 1,
  //   name: 'wall-group',
  //   listening: true,
  // });
  const startPoint: Point2D = { x: -width / 2, y: 0 };
  const endPoint: Point2D = { x: width / 2, y: 0 };
  // Create wall line (horizontal by default)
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

  // Add 2 nodes at ends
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

// ========= CONFIG FACTORIES =========

// ========= UNIFIED GROUP CREATOR =========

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
    rotate?: number; // Góc quay ban đầu, mặc định = 0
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
    rotate: options.rotate ?? 0, // Góc quay ban đầu, mặc định = 0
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
  // Map "opening" và "door" category sang FITTING
  const categoryStr = String(category);
  let mappedCategory: Category = category as Category;
  if (categoryStr === 'opening' || categoryStr === 'door') {
    mappedCategory = Category.FITTING;
  }

  // Kiểm tra WINDOW trước (vì window cũng là opening giống fitting)
  if (category === Category.WINDOW || isWindowKey(id)) {
    console.log('[FACILITY] createGroup: WINDOW', {
      category,
      id,
      isWindowKey: isWindowKey(id),
      imagePath: options.imagePath,
    });

    // Nếu không có imagePath, lấy từ menu (với fallback về cloud URL nếu có)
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
    // Window cũng là opening, dùng addFittingGroup để xử lý image đúng cách
    return addFittingGroup(group, options, callback);
  }
  // Kiểm tra FITTING bằng cả category và id (FittingKey)
  if (mappedCategory === Category.FITTING || isFittingKey(id)) {
    console.log('[FACILITY] createGroup: FITTING', {
      category,
      mappedCategory,
      id,
      isFittingKey: isFittingKey(id),
    });
    return addFittingGroup(group, options, callback);
  }
  // Kiểm tra STRUCTURE (WALL/PILLAR)
  else if (
    id === StructureKey.WALL ||
    String(id) === String(StructureKey.WALL) ||
    id === StructureKey.PILLAR ||
    String(id) === String(StructureKey.PILLAR)
  ) {
    console.log('[FACILITY] createGroup: STRUCTURE', { id });
    group.setAttr('name', 'wall-group');
    return createWallGroup(group, options);
  }
  // Kiểm tra SHAPE bằng cả category và id (ShapeKey)
  else if (category === Category.SHAPE || isShapeType(id)) {
    console.log('[FACILITY] createGroup: SHAPE', {
      category,
      id,
      isShapeType: isShapeType(id),
    });
    group.setAttr('name', 'shape-group');
    return addFacilityGroup(group, options); // Hoặc createShapeGroup nếu có
  }
  // Kiểm tra VENTILATION_EQUIPMENT bằng cả category và id (VentilationEquipmentKey)
  else if (
    category === Category.VENTILATION_EQUIPMENT ||
    isVentilationEquipmentKey(id)
  ) {
    console.log('[FACILITY] createGroup: VENTILATION_EQUIPMENT', {
      category,
      id,
      isVentilationEquipmentKey: isVentilationEquipmentKey(id),
    });
    group.setAttr('name', 'ventilation-equipment-group');
    return addFacilityGroup(group, options); // Hoặc createVentilationEquipmentGroup nếu có
  }
  // Kiểm tra STAIR bằng cả category và id (StairKey)
  else if (category === Category.STAIR || isStairKey(id)) {
    console.log('[FACILITY] createGroup: STAIR', {
      category,
      id,
      isStairKey: isStairKey(id),
    });
    group.setAttr('name', 'stair-group');
    return addFacilityGroup(group, options); // Hoặc createStairGroup nếu có
  }
  // Kiểm tra EQUIPMENT bằng cả category và id (EquipmentKey)
  else if (category === Category.EQUIPMENT || isEquipmentKey(id)) {
    console.log('[FACILITY] createGroup: EQUIPMENT', {
      category,
      id,
      isEquipmentKey: isEquipmentKey(id),
    });
    group.setAttr('name', 'equipment-group');
    return addFacilityGroup(group, options); // Hoặc createEquipmentGroup nếu có
  }
  // Kiểm tra ELECTRICAL bằng cả category và id (ElectricalKey)
  else if (category === Category.ELECTRICAL || isElectricalKey(id)) {
    console.log('[FACILITY] createGroup: ELECTRICAL', {
      category,
      id,
      isElectricalKey: isElectricalKey(id),
    });
    group.setAttr('name', 'electrical-group');
    return addFacilityGroup(group, options); // Hoặc createElectricalGroup nếu có
  }
  // Kiểm tra ROOM bằng cả category và id (RoomKey)
  else if (category === Category.ROOM || isRoomKey(id)) {
    console.log('[FACILITY] createGroup: ROOM', {
      category,
      id,
      isRoomKey: isRoomKey(id),
    });
    group.setAttr('name', 'room-group');
    return addFacilityGroup(group, options); // Hoặc createRoomGroup nếu có
  }
  // Kiểm tra OBJECT bằng cả category và id (ObjectKey)
  else if (category === Category.OBJECT || isObjectType(id)) {
    console.log('[FACILITY] createGroup: OBJECT', {
      category,
      id,
      isObjectType: isObjectType(id),
    });
    group.setAttr('name', 'object-group');
    return addFacilityGroup(group, options); // Hoặc createObjectGroup nếu có
  }
  // Default: Facility thông thường
  else {
    console.log('[FACILITY] createGroup: DEFAULT FACILITY', { category, id });
    return addFacilityGroup(group, options);
  }
}

// Interfaces for Dimension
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
  const { scaleFactor = 0.01, unitLabel = 'm' } = options;

  // Clear old dimensions
  const oldGroup = container.find('.auto-dimensions');
  oldGroup.forEach((node) => node.destroy());

  if (!dimensions || dimensions.length === 0) return;

  const group = new Konva.Group({ name: 'auto-dimensions' });

  dimensions.forEach((dim) => {
    const start = dim.start;
    const end = dim.end;

    // Main Line
    const line = new Konva.Line({
      points: [start.x, start.y, end.x, end.y],
      stroke: '#000000',
      strokeWidth: 0.01, //ViewerConfig.DIMENSION.LINE_WIDTH * scaleFactor,
    });

    // Ticks (Slash)
    const tickLen = 0.05;
    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const tickAngle = angle + Math.PI / 2; // 90 degrees (perpendicular)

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

    // Text
    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;

    const angleDeg =
      (Math.atan2(end.y - start.y, end.x - start.x) * 180) / Math.PI;
    let textRotation = angleDeg;
    if (textRotation > 90 || textRotation <= -90) textRotation += 180;

    // Check overlap logic: if dim length < label length (approx "99.99"), rotate 90 deg
    const dimLength = Math.hypot(end.x - start.x, end.y - start.y);
    const fontSize = ViewerConfig.DIMENSION.FONT_SIZE * scaleFactor;
    // Estimate width of "99.99" (approx 4 chars + dot). Use factor 3.5 relative to font size
    const maxLabelWidth = fontSize * 3.5;

    const isVertical = dimLength < maxLabelWidth;
    if (isVertical) {
      textRotation -= 90; // Rotate to perpendicular (corrected direction)
    }

    const text = new Konva.Text({
      x: midX,
      y: midY,
      text: dim.label + ' ' + unitLabel,
      fontSize: ViewerConfig.DIMENSION.FONT_SIZE * scaleFactor,
      fill: '#000000',
      fontFamily: ViewerConfig.DIMENSION.FONT_FAMILY,
      rotation: textRotation,
      scaleY: -1,
      align: 'center',
      verticalAlign: isVertical ? 'middle' : 'bottom',
    });

    const padding = ViewerConfig.DIMENSION.TEXT_PADDING * 2 * scaleFactor;

    if (isVertical) {
      text.offsetX(-padding);
      text.offsetY(text.height() / 2);
    } else {
      text.offsetX(text.width() / 2);
      text.offsetY(padding);
    }

    group.add(line);
    group.add(startTick);
    group.add(endTick);
    group.add(text);
  });

  container.add(group);
}

/**
 * Draw 3D Roof entities on 2D canvas (Projection XZ)
 */
export function drawRoof(
  group: Konva.Group,
  roofEntities: RoofEntity[],
  scaleFactor: number = 1
) {
  if (!group) return;
  group.destroyChildren();

  if (!roofEntities || roofEntities.length === 0) return;

  roofEntities.forEach((roof) => {
    // Map 3D points (x, y, z) to 2D (x, z) for Top-Down view
    const points = roof.polygon.flatMap((p) => [p.x, p.z]);

    const poly = new Konva.Line({
      points: points,
      closed: true,
      stroke: '#ff0000', // Red outline for visibility
      strokeWidth: 2 * scaleFactor, // Scale line width
      fill: 'rgba(255, 0, 0, 0.2)', // Semi-transparent fill
      listening: false,
    });
    group.add(poly);
  });
}
