/**
 * DrawingHelper.ts
 * Group factory and config factories for door, BIM, pillar
 */

import Konva from 'konva';
import { Point, EquipmentType, FittingType } from '../../types';
import * as THREE from 'three';
import { WallData } from '../../domain/models/RoomElements';
import { Category } from '../../../Services';
import { FacilityType } from '../../types/FacilityType';
import { getLocalImageUrl } from '../../../Services/ImageUrlMapper';
import {
  StructureKey,
  FittingKey,
  ShapeType,
  WindowKey,
  VentilationEquipmentKey,
  StairKey,
  EquipmentKey,
  ElectricalKey,
  RoomKey,
  ObjectType,
} from '../../../Services/DataTypes/Category';
import { Point2D } from '../../utils/MathUtils';
import { DragConfig } from './DragDrawingHelper';
import { PointConfig } from './PointDrawingHelper';
import { DrawMode } from '../helpers/RoomDrawHelper';
import { EntityHandler } from '../../../Optiframe/Handler/EntityHandler';
import { FacilityItem } from '../../../Services';
import { MetaData } from '../../types/Data';
// SVG parsing types
export interface SVGViewBoxData {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SVGRectData {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SVGData {
  viewBox: SVGViewBoxData;
  mainRect: SVGRectData;
}

export interface ImageNodeDimensions {
  x: number;
  y: number;
  width: number;
  height: number;
}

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
  let rect = group.findOne('.opening-rect') as Konva.Rect | null;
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
      name: 'opening-rect',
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
 * Load and parse SVG from URL, then update rect in group
 */
export function loadAndParseSVG(
  svgUrl: string,
  group: Konva.Group,
  imageNodeDimensions: ImageNodeDimensions,
  options: {
    id: string;
    category: Category;
  }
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

export function addFittingGroup(
  group: Konva.Group,
  options: FittingGroupOptions
): Konva.Group {
  const { category, width, height, imagePath, id } = options;
  // Kiểm tra imagePath trước khi vào switch
  if (imagePath) {
    // Kích thước imageNode trong Konva (có thể thay đổi)
    // Nếu width hoặc height là 0 hoặc undefined, sẽ sử dụng kích thước gốc của image khi load
    // Nhưng nếu width và height > 0, sử dụng chúng (đã được resize)
    let imageNodeWidth = width;
    let imageNodeHeight = height;
    let useImageNaturalSize = false;

    // Nếu width hoặc height là 0 hoặc undefined, sẽ sử dụng kích thước tự nhiên của image
    if (!width || width <= 0 || !height || height <= 0) {
      useImageNaturalSize = true;
    }

    const imageNodeX = useImageNaturalSize ? 0 : -imageNodeWidth / 2;
    const imageNodeY = useImageNaturalSize ? 0 : -imageNodeHeight / 2;

    // Tạo imageNodeDimensions với giá trị ban đầu (có thể thay đổi sau khi image load)
    const imageNodeDimensions: ImageNodeDimensions = {
      x: imageNodeX,
      y: imageNodeY,
      width: imageNodeWidth,
      height: imageNodeHeight,
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Nếu cần sử dụng kích thước tự nhiên của image, lấy từ img.naturalWidth và img.naturalHeight
      if (useImageNaturalSize) {
        imageNodeWidth = img.naturalWidth;
        imageNodeHeight = img.naturalHeight;
        // Cập nhật lại imageNodeDimensions với kích thước thực tế
        imageNodeDimensions.width = imageNodeWidth;
        imageNodeDimensions.height = imageNodeHeight;
        imageNodeDimensions.x = -imageNodeWidth / 2;
        imageNodeDimensions.y = -imageNodeHeight / 2;
      }

      console.log(
        '[FITTING] addFittingGroup: Creating imageNode with dimensions',
        {
          width: imageNodeDimensions.width,
          height: imageNodeDimensions.height,
          x: imageNodeDimensions.x,
          y: imageNodeDimensions.y,
          useImageNaturalSize,
          optionsWidth: width,
          optionsHeight: height,
        }
      );
      const halfWidth = imageNodeDimensions.width / 2;
      const halfHeight = imageNodeDimensions.height / 2;
      const imageNode = new Konva.Image({
        image: img,
        x: imageNodeDimensions.x + halfWidth, 
        y: imageNodeDimensions.y + halfHeight,
        offsetX: halfWidth,
        offsetY: halfHeight,
        width: imageNodeDimensions.width,
        height: imageNodeDimensions.height,
      });
      group.add(imageNode);
      console.log(
        '[FITTING] addFittingGroup: Image loaded successfully',
        imagePath,
        {
          width: imageNodeDimensions.width,
          height: imageNodeDimensions.height,
          useImageNaturalSize,
          optionsWidth: width,
          optionsHeight: height,
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        }
      );
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }

      // Fetch and parse SVG after image is loaded (for calculating rect position)
      loadAndParseSVG(imagePath, group, imageNodeDimensions, {
        id: id.toString() || '',
        category,
      });
    };
    img.onerror = (error) => {
      console.warn(
        '[FITTING] addFittingGroup: Failed to load image (CORS?), trying local URL',
        imagePath,
        error
      );

      // Thử lấy local URL từ LeftSidebarData
      const localUrl = getLocalImageUrl(id || '', category);
      if (localUrl && localUrl !== imagePath) {
        console.log('[FITTING] addFittingGroup: Trying local URL', localUrl);
        const fallbackImg = new Image();
        fallbackImg.crossOrigin = 'anonymous';
        fallbackImg.onload = () => {
          // Nếu cần sử dụng kích thước tự nhiên của image, lấy từ fallbackImg.naturalWidth và fallbackImg.naturalHeight
          if (useImageNaturalSize) {
            imageNodeWidth = fallbackImg.naturalWidth;
            imageNodeHeight = fallbackImg.naturalHeight;
            // Cập nhật lại imageNodeDimensions với kích thước thực tế
            imageNodeDimensions.width = imageNodeWidth;
            imageNodeDimensions.height = imageNodeHeight;
            imageNodeDimensions.x = -imageNodeWidth / 2;
            imageNodeDimensions.y = -imageNodeHeight / 2;
          }
          const halfWidth = imageNodeDimensions.width / 2;
          const halfHeight = imageNodeDimensions.height / 2;
          const imageNode = new Konva.Image({
            image: fallbackImg,
            x: imageNodeDimensions.x + halfWidth, 
            y: imageNodeDimensions.y + halfHeight,
            offsetX: halfWidth,
            offsetY: halfHeight,
            width: imageNodeDimensions.width,
            height: imageNodeDimensions.height,
          });
          group.add(imageNode);
          console.log(
            '[FITTING] addFittingGroup: Local image loaded successfully',
            localUrl,
            {
              width: imageNodeDimensions.width,
              height: imageNodeDimensions.height,
              useImageNaturalSize,
            }
          );
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }

          // Fetch and parse SVG after fallback image is loaded (for calculating rect position)
          loadAndParseSVG(localUrl, group, imageNodeDimensions, {
            id: id.toString() || '',
            category,
          });
        };
        fallbackImg.onerror = (fallbackError) => {
          console.error(
            '[FITTING] addFittingGroup: Failed to load local image',
            localUrl,
            fallbackError
          );
          const placeholder = new Konva.Rect({
            x: imageNodeX,
            y: imageNodeY,
            width: imageNodeWidth,
            height: imageNodeHeight,
            stroke: '#dc2626',
            strokeWidth: 2,
            fill: '#fee2e2',
            opacity: 0.5,
          });
          group.add(placeholder);
          const errorText = new Konva.Text({
            x: imageNodeX,
            y: imageNodeY,
            width: imageNodeWidth,
            height: imageNodeHeight,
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
        fallbackImg.src = localUrl;
      } else {
        console.error(
          '[FITTING] addFittingGroup: No local URL found or same as original',
          imagePath
        );
        const placeholder = new Konva.Rect({
          x: imageNodeX,
          y: imageNodeY,
          width: imageNodeWidth,
          height: imageNodeHeight,
          stroke: '#dc2626',
          strokeWidth: 2,
          fill: '#fee2e2',
          opacity: 0.5,
        });
        group.add(placeholder);
        const errorText = new Konva.Text({
          x: imageNodeX,
          y: imageNodeY,
          width: imageNodeWidth,
          height: imageNodeHeight,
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
    img.src = imagePath;
    // updateRectPosition() will be called after SVG is parsed (line 360)
    // Konva.Image.fromURL(imagePath, (imageNode) => {
    //   group.add(imageNode);
    //   console.log('[DOOR] createDoorGroup: imageNode', imageNode);
    //   imageNode.setAttrs({
    //     x: imageNodeX,
    //     y: imageNodeY,
    //     width: imageNodeWidth,
    //     height: imageNodeHeight,
    //   });

    //   // Thử tính toán rect nếu đã có SVG data
    //   const rectUpdated = updateRectPosition();
    // });
  }
  console.log('[FITTING] addFittingGroup: group', group);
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
    // Ưu tiên thử local URL trước nếu có (tránh CORS issues)
    const localUrl = getLocalImageUrl(id, category);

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

      // Thêm click handler để trigger selection khi click vào hình ảnh
      imageNode.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
        // Chỉ xử lý left click
        if (e.evt.button !== 0 && e.evt.button !== undefined) {
          return;
        }
        e.cancelBubble = true;
        console.log('[FACILITY] Image clicked, finding parent group...');

        // Tìm group cha (furniture group) có id (identifier)
        const parentGroup = imageNode.findAncestor((node: Konva.Node) => {
          return node instanceof Konva.Group && !!node.id();
        }) as Konva.Group;

        if (parentGroup && parentGroup.id()) {
          console.log(
            '[FACILITY] Found parent group with id:',
            parentGroup.id()
          );

          // Lấy furnitureData từ group (đã được lưu trong drawFurnitureItem)
          const furnitureData = (parentGroup as any).furnitureData;

          if (furnitureData) {
            // Tìm FurnitureRenderer instance từ konvaGroup (furniture group)
            const stage = imageNode.getStage();
            if (stage) {
              // Tìm furniture group (konvaGroup của FurnitureRenderer) - name là 'furnitureGroup'
              const furnitureGroup = stage.findOne((node: Konva.Node) => {
                return (
                  node instanceof Konva.Group &&
                  node.name() === 'furnitureGroup'
                );
              }) as Konva.Group;
              if (furnitureGroup) {
                // Lấy FurnitureRenderer từ furnitureGroup
                const furnitureRenderer = (furnitureGroup as any)
                  .furnitureRenderer;

                if (furnitureRenderer) {
                  // Gọi trực tiếp handleClick với furnitureData
                  const syntheticEvent = {
                    evt: e.evt,
                    target: parentGroup,
                    currentTarget: parentGroup,
                    type: 'click',
                    cancelBubble: false,
                    pointerId: e.pointerId || 0,
                  } as unknown as Konva.KonvaEventObject<MouseEvent>;

                  furnitureRenderer.handleClick(syntheticEvent, furnitureData);
                  console.log(
                    '[FACILITY] Called handleClick directly with furnitureData'
                  );
                  return;
                }
              }
            }
          }

          // Fallback: Fire click event trên group (group đã có click handler với furnitureData)
          const syntheticEvent = {
            evt: e.evt,
            target: parentGroup,
            currentTarget: parentGroup,
            type: 'click',
            cancelBubble: false,
          };

          parentGroup.fire('click', syntheticEvent);
          console.log('[FACILITY] Fired click event on group (fallback)');
        } else {
          console.warn('[FACILITY] Parent group not found or has no id');
        }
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

          // Thêm click handler để trigger selection khi click vào hình ảnh
          imageNode.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
            // Chỉ xử lý left click
            if (e.evt.button !== 0 && e.evt.button !== undefined) {
              return;
            }
            e.cancelBubble = true;
            console.log(
              '[FACILITY] Image clicked (fallback), finding parent group...'
            );

            // Tìm group cha (furniture group) có id (identifier)
            const parentGroup = imageNode.findAncestor((node: Konva.Node) => {
              return node instanceof Konva.Group && !!node.id();
            }) as Konva.Group;

            if (parentGroup && parentGroup.id()) {
              console.log(
                '[FACILITY] Found parent group with id (fallback):',
                parentGroup.id()
              );

              // Lấy furnitureData từ group (đã được lưu trong drawFurnitureItem)
              const furnitureData = (parentGroup as any).furnitureData;

              if (furnitureData) {
                // Tìm FurnitureRenderer instance từ konvaGroup (furniture group)
                const stage = imageNode.getStage();
                if (stage) {
                  // Tìm furniture group (konvaGroup của FurnitureRenderer) - name là 'furnitureGroup'
                  const furnitureGroup = stage.findOne((node: Konva.Node) => {
                    return (
                      node instanceof Konva.Group &&
                      node.name() === 'furnitureGroup'
                    );
                  }) as Konva.Group;
                  if (furnitureGroup) {
                    // Lấy FurnitureRenderer từ furnitureGroup
                    const furnitureRenderer = (furnitureGroup as any)
                      .furnitureRenderer;

                    if (furnitureRenderer) {
                      // Gọi trực tiếp handleClick với furnitureData
                      const syntheticEvent = {
                        evt: e.evt,
                        target: parentGroup,
                        currentTarget: parentGroup,
                        type: 'click',
                        cancelBubble: false,
                        pointerId: e.pointerId || 0,
                      } as unknown as Konva.KonvaEventObject<MouseEvent>;

                      furnitureRenderer.handleClick(
                        syntheticEvent,
                        furnitureData
                      );
                      console.log(
                        '[FACILITY] Called handleClick directly with furnitureData (fallback)'
                      );
                      return;
                    }
                  }
                }
              }

              // Fallback: Fire click event trên group (group đã có click handler với furnitureData)
              const syntheticEvent = {
                evt: e.evt,
                target: parentGroup,
                currentTarget: parentGroup,
                type: 'click',
                cancelBubble: false,
              };

              parentGroup.fire('click', syntheticEvent);
              console.log('[FACILITY] Fired click event on group (fallback)');
            } else {
              console.warn(
                '[FACILITY] Parent group not found or has no id (fallback)'
              );
            }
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
          console.error(
            '[FACILITY] addFacilityGroup: Both local and remote URLs failed',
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
        console.error(
          '[FACILITY] addFacilityGroup: Failed to load image',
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
// ========= CONFIG FACTORIES =========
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

export function initMetaData(id: number): MetaData {
  const currentTime = getCurrentTimestampWithOffset();

  return {
    id: id,
    created_at: currentTime,
    updated_at: currentTime,
    created_by: null,
    updated_by: null,
    deleted_at: null,
    client_id: 2,
    project_room_id: 40,
    project_drawing2ds_id: null,
    type: 'existing',
    category_spec_master_id: null,
    element_master_id: null,
    specs_id: null,
    room_specs_id: null,
    object_type: null,
    project: 8,
    location: 64,
  } as MetaData;
}

export function createFacilityConfig(facilityItem: FacilityItem) {
  // Use default dimensions if width/height not provided
  const defaultWidth = 200;
  const defaultHeight = 300;

  return {
    id: facilityItem.id,
    category: facilityItem.category,
    name: facilityItem.name_en || facilityItem.name_ja || '', // Dùng name_en hoặc name_ja
    imagePath: facilityItem.file_url, // Dùng file_url thay vì imagePath
    width: facilityItem.width || defaultWidth,
    height: facilityItem.height || defaultHeight,
    createDataCallback: (pos: Point) => {
      // ⚠️ LƯU Ý: pos chỉ có được SAU KHI user click vào canvas
      // Preview shape chỉ di chuyển theo mouse, chưa tạo entity
      // Tạo entity từ position (tự động add vào collection)
      const position2D: Point2D = { x: pos.x, y: pos.y };
      const entity = EntityHandler.createFromPosition(position2D, facilityItem);

      console.log('[✅ FLOW MỚI] Entity created and added to handler:', {
        identifier: entity.identifier,
        name: entity.name,
        position: entity.center,
        category: entity.category,
      });
      // ⚠️ Flow cũ: Tạo rawFacilityData (backward compatibility)
      const rawFacilityData = {
        identifier: `${facilityItem.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: facilityItem.name_en || facilityItem.name_ja || '', // Dùng name_en hoặc name_ja
        id: facilityItem.id,
        key: facilityItem.key, // Thêm key từ menu JSON
        category: facilityItem.category,
        x: pos.x,
        y: pos.y,
        width: facilityItem.width || defaultWidth,
        height: facilityItem.height || defaultHeight,
        imagePath: facilityItem.file_url, // Dùng file_url thay vì imagePath
        transform: new (THREE as any).Matrix4()
          .setPosition(pos.x, 0, pos.y)
          .toArray(),
      };

      // Return payload với cả hai
      return {
        entity, // ✅ Flow mới (có position từ click)
        rawFacilityData, // ⚠️ Flow cũ
        element: entity || rawFacilityData,
      };
    },
  };
}

/**
 * Create drag config for structure (wall/pillar) drawing
 * Used by DragDrawingHelper
 */
export function createDragStructureConfig(structureType?: any): DragConfig {
  return {
    eventName: 'structure-drawn',
    createDataCallback: ({ startPos, endPos }) => {
      // Check structure type to determine if it's wall or pillar
      const structureId =
        structureType?.id?.toString() || structureType?.type?.toString() || '';
      const isWall =
        structureId === StructureKey.WALL || structureId === '10023';
      const isPillar =
        structureId === StructureKey.PILLAR || structureId === '10022';

      let structureData;
      if (isWall) {
        // For wall, create a line between 2 points
        structureData = convertToWallData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW] Wall - startPos:',
          startPos,
          'endPos:',
          endPos,
          'wallData:',
          structureData
        );
      } else if (isPillar) {
        // For pillar, create a square/rectangle from 2 points
        structureData = convertToPillarData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW] Pillar - startPos:',
          startPos,
          'endPos:',
          endPos,
          'pillarData:',
          structureData
        );
      } else {
        // Default to wall if type is unknown
        console.warn(
          '[STRUCTURE] Unknown structure type, defaulting to wall. structureType:',
          structureType
        );
        structureData = convertToWallData(startPos, endPos, structureType);
      }

      return {
        mode: DrawMode.DRAG,
        structureData: structureData,
        element: structureData,
      };
    },
  };
}

/**
 * Create point config for structure (wall/pillar) drawing
 * Used by PointDrawingHelper
 */
export function createPointStructureConfig(structureType?: any): PointConfig {
  // Check structure type to determine minPoints
  const structureId =
    structureType?.id?.toString() || structureType?.type?.toString() || '';
  const isWall = structureId === StructureKey.WALL || structureId === '10023';
  const isPillar =
    structureId === StructureKey.PILLAR || structureId === '10022';

  // Wall needs 2 points, pillar can use 1 or 2 points
  const minPoints = isPillar ? 1 : 2;

  return {
    minPoints,
    eventName: 'structure-drawn',
    createDataCallback: (points: Point[]) => {
      if (points.length < minPoints) {
        console.warn(
          `[STRUCTURE] Need at least ${minPoints} point(s) for ${isPillar ? 'pillar' : 'wall'}`
        );
        return null;
      }

      let structureData;
      if (isWall) {
        // For wall, use first 2 points
        const startPos = points[0];
        const endPos = points[1];
        structureData = convertToWallData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW POINT] Wall - points:',
          points,
          'wallData:',
          structureData
        );
      } else if (isPillar) {
        // For pillar, if 1 point use it as center, if 2 points create rectangle
        if (points.length === 1) {
          structureData = convertToPillarDataFromPoint(
            points[0],
            structureType
          );
        } else {
          structureData = convertToPillarData(
            points[0],
            points[1],
            structureType
          );
        }
        console.log(
          '[STRUCTURE PREVIEW POINT] Pillar - points:',
          points,
          'pillarData:',
          structureData
        );
      } else {
        // Default to wall if type is unknown
        console.warn(
          '[STRUCTURE] Unknown structure type, defaulting to wall. structureType:',
          structureType
        );
        const startPos = points[0];
        const endPos = points[1] || points[0]; // Fallback to same point if only 1 point
        structureData = convertToWallData(startPos, endPos, structureType);
      }

      return {
        mode: DrawMode.POINT,
        structureData: structureData,
        element: structureData,
      };
    },
  };
}

/**
 * Convert two points to wall data
 */
function convertToWallData(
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
function convertToPillarData(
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
 * Convert single point to pillar data (square at point location)
 */
function convertToPillarDataFromPoint(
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
 * Kiểm tra xem id có phải là ShapeType không
 */
export function isShapeType(id: string | number): boolean {
  return isKeyInEnum(id, ShapeType);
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
 * Kiểm tra xem id có phải là ObjectType không
 */
export function isObjectType(id: string | number): boolean {
  return isKeyInEnum(id, ObjectType);
}

// ========= UNIFIED GROUP CREATOR =========

export function createGroup(options: {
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
}): Konva.Group {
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
  });
  // Map "opening" và "door" category sang FITTING
  const categoryStr = String(category);
  let mappedCategory: Category = category as Category;
  if (categoryStr === 'opening' || categoryStr === 'door') {
    mappedCategory = Category.FITTING;
  }

  // Kiểm tra FITTING bằng cả category và id (FittingKey)
  if (mappedCategory === Category.FITTING || isFittingKey(id)) {
    console.log('[FACILITY] createGroup: FITTING', {
      category,
      mappedCategory,
      id,
      isFittingKey: isFittingKey(id),
    });
    return addFittingGroup(group, options);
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
  // Kiểm tra SHAPE bằng cả category và id (ShapeType)
  else if (category === Category.SHAPE || isShapeType(id)) {
    console.log('[FACILITY] createGroup: SHAPE', {
      category,
      id,
      isShapeType: isShapeType(id),
    });
    group.setAttr('name', 'shape-group');
    return addFacilityGroup(group, options); // Hoặc createShapeGroup nếu có
  }
  // Kiểm tra WINDOW bằng cả category và id (WindowKey)
  else if (category === Category.WINDOW || isWindowKey(id)) {
    console.log('[FACILITY] createGroup: WINDOW', {
      category,
      id,
      isWindowKey: isWindowKey(id),
      imagePath: options.imagePath,
    });

    // Nếu không có imagePath, lấy từ menu
    if (!options.imagePath && id) {
      const menuImagePath = getLocalImageUrl(id, Category.WINDOW);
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
    return addFacilityGroup(group, options); // Hoặc createWindowGroup nếu có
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
  // Kiểm tra OBJECT bằng cả category và id (ObjectType)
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
