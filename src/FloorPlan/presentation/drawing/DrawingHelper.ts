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
export interface StairType {
  name: string;
  imagePath?: string;
  width?: number;
  height?: number;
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

function create_door_western_single_hinged_group(
  group: Konva.Group,
  width: number,
  height: number,
  strokeWidth: number
): void {
  // Create rect
  const rect = new Konva.Rect({
    x: -width / 2,
    y: -height / 2,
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
    x: width - width / 2,
    y: -height / 2,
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
    x: -width / 2,
    y: -height / 2,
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
    x: width - width / 2,
    y: -height / 2,
    innerRadius: 0,
    outerRadius: width / 2,
    angle: 90,
    rotation: 180,
    stroke: '#9ca3af',
    strokeWidth,
    listening: true,
  });
  const doorArc2 = new Konva.Arc({
    x: -width / 2,
    y: -height / 2,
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
export interface FittingGroupOptions {
  id: string;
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
  id: string;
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
  id: string;
  category: Category;
  x: number;
  y: number;
  width: number;
  height: number;
  scale?: number;
  imagePath?: string;
  identifier?: string;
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

export function addFittingGroup(group: Konva.Group, options: FittingGroupOptions): Konva.Group { 
  const { category, width, height, imagePath } = options;
  // Kiểm tra imagePath trước khi vào switch
  if (imagePath) {
    // Biến để lưu SVG data để dùng trong Konva.Image.fromURL callback
    let svgViewBoxData: {
      x: number;
      y: number;
      width: number;
      height: number;
    } | null = null;
    let svgMainRectData: {
      x: number;
      y: number;
      width: number;
      height: number;
    } | null = null;

    // Kích thước imageNode trong Konva (có thể thay đổi)
    const imageNodeWidth = 200;
    const imageNodeHeight = 100;
    const imageNodeX = -imageNodeWidth / 2;
    const imageNodeY = -imageNodeHeight / 2;

    // Helper function để tính toán và cập nhật rect
    const updateRectPosition = () => {
      if (svgViewBoxData && svgMainRectData) {
        console.log('[DOOR] createDoorGroup: svgViewBoxData', svgViewBoxData);
        console.log('[DOOR] createDoorGroup: svgMainRectData', svgMainRectData);
        // Tính tỷ lệ scale từ SVG viewBox sang Konva imageNode
        const scaleX = imageNodeWidth / svgViewBoxData.width;
        const scaleY = imageNodeHeight / svgViewBoxData.height;

        // Tính vị trí rect trong hệ tọa độ Konva
        // Công thức: (rect.x - viewBox.x) * scale + imageNode.x
        const rectX =
          (svgMainRectData.x - svgViewBoxData.x) * scaleX + imageNodeX;
        const rectY =
          (svgMainRectData.y - svgViewBoxData.y) * scaleY + imageNodeY;
        const rectWidth = svgMainRectData.width * scaleX;
        const rectHeight = svgMainRectData.height * scaleY;

        console.log('[DOOR] createDoorGroup: Calculated rect position', {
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
      return false;
    };

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const imageNode = new Konva.Image({
        image: img,
        x: imageNodeX,
        y: imageNodeY,
        width: imageNodeWidth,
        height: imageNodeHeight,
      });
      group.add(imageNode);
      console.log('[FITTING] addFittingGroup: Image loaded successfully', imagePath);
      // updateRectPosition();
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }

      // Fetch and parse SVG after image is loaded (for calculating rect position)
      if (imagePath.endsWith('.svg')) {
        console.log('[FITTING] addFittingGroup: Fetching SVG after image load', imagePath);
        
        // Helper function to parse SVG
        const parseSVG = (svgText: string) => {
          if (!svgText) return;
          console.log('[FITTING] addFittingGroup: SVG length', svgText.length);
          console.log(
            '[FITTING] addFittingGroup: SVG preview',
            svgText.substring(0, 500)
          );

          try {
            const parser = new DOMParser();
            const svgDoc = parser.parseFromString(svgText, 'image/svg+xml');
            console.log(
              '[FITTING] addFittingGroup: SVG doc',
              svgDoc,
              imagePath
            );
            const svgEl = svgDoc.documentElement;
            console.log('[FITTING] addFittingGroup: Parsed SVG', {
              svgEl: svgEl,
              tagName: svgEl.tagName,
              viewBox: svgEl.getAttribute('viewBox'),
              width: svgEl.getAttribute('width'),
              height: svgEl.getAttribute('height'),
              childCount: svgEl.childNodes.length,
            });

            // Parse viewBox để lấy x, y, width và height
            const viewBoxStr = svgEl.getAttribute('viewBox');
            if (viewBoxStr) {
              const viewBoxParts = viewBoxStr.split(/\s+/).map(Number);
              if (viewBoxParts.length >= 4) {
                // viewBox format: "x y width height"
                svgViewBoxData = {
                  x: viewBoxParts[0],
                  y: viewBoxParts[1],
                  width: viewBoxParts[2],
                  height: viewBoxParts[3],
                };
              }
            }

            // Tìm và lấy thông tin của tag <rect> với id là main_rect
            const mainRect = svgDoc.getElementById('main_rect');
            if (mainRect) {
              console.log(
                '[FITTING] addFittingGroup: mainRect',
                imagePath
              );
              const rectX = mainRect.getAttribute('x');
              const rectY = mainRect.getAttribute('y');
              const rectWidth = mainRect.getAttribute('width');
              const rectHeight = mainRect.getAttribute('height');

              svgMainRectData = {
                x: rectX ? parseFloat(rectX) : 0,
                y: rectY ? parseFloat(rectY) : 0,
                width: rectWidth ? parseFloat(rectWidth) : 0,
                height: rectHeight ? parseFloat(rectHeight) : 0,
              };

              console.log('[FITTING] addFittingGroup: SVG Dimensions', {
                viewBox: {
                  raw: viewBoxStr,
                  ...svgViewBoxData,
                },
                main_rect: {
                  ...svgMainRectData,
                },
              });

              // Cập nhật rect nếu imageNode đã load
              updateRectPosition();
            } else {
              console.warn(
                '[FITTING] addFittingGroup: main_rect element not found in SVG'
              );
              console.log('[FITTING] addFittingGroup: ViewBox only', {
                viewBox: {
                  raw: viewBoxStr,
                  ...svgViewBoxData,
                },
              });
            }
          } catch (parseError) {
            console.error(
              '[FITTING] addFittingGroup: SVG parse error',
              parseError
            );
          }
        };

        // Try to fetch SVG
        fetch(imagePath, {
          mode: 'cors',
          credentials: 'omit',
        })
          .then((response) => {
            if (!response.ok) {
              console.warn(
                '[FITTING] addFittingGroup: Failed to fetch SVG (CORS?), trying local URL:',
                response.status,
                response.statusText
              );
              // Try local URL
              const localUrl = getLocalImageUrl(options.id, options.category);
              if (localUrl && localUrl !== imagePath && localUrl.endsWith('.svg')) {
                console.log('[FITTING] addFittingGroup: Trying local URL', localUrl);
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
              parseSVG(svgText);
            } else {
              // If still no response, try local URL directly
              const localUrl = getLocalImageUrl(options.id, options.category);
              if (localUrl && localUrl !== imagePath && localUrl.endsWith('.svg')) {
                console.log('[FITTING] addFittingGroup: Fetching local SVG', localUrl);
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
                      parseSVG(localSvgText);
                    }
                  })
                  .catch((localErr) => {
                    console.error('[FITTING] addFittingGroup: Failed to fetch local SVG', localUrl, localErr);
                  });
              }
            }
          })
          .catch((err) => {
            console.warn('[FITTING] addFittingGroup: SVG fetch error (CORS?), trying local URL', imagePath, err);
            
            // Try local URL as fallback
            const localUrl = getLocalImageUrl(options.id, options.category);
            if (localUrl && localUrl !== imagePath && localUrl.endsWith('.svg')) {
              console.log('[FITTING] addFittingGroup: Fetching local SVG as fallback', localUrl);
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
                    parseSVG(localSvgText);
                  }
                })
                .catch((localErr) => {
                  console.error('[FITTING] addFittingGroup: Failed to fetch local SVG', localUrl, localErr);
                });
            }
          });
      }
    };
    img.onerror = (error) => {
      console.warn('[FITTING] addFittingGroup: Failed to load image (CORS?), trying local URL', imagePath, error);
      
      // Thử lấy local URL từ LeftSidebarData
      const localUrl = getLocalImageUrl(options.id, options.category);
      if (localUrl && localUrl !== imagePath) {
        console.log('[FITTING] addFittingGroup: Trying local URL', localUrl);
        const fallbackImg = new Image();
        fallbackImg.crossOrigin = 'anonymous';
        fallbackImg.onload = () => {
          const imageNode = new Konva.Image({
            image: fallbackImg,
            x: imageNodeX,
            y: imageNodeY,
            width: imageNodeWidth,
            height: imageNodeHeight,
          });
          group.add(imageNode);
          console.log('[FITTING] addFittingGroup: Local image loaded successfully', localUrl);
          updateRectPosition();
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.onerror = (fallbackError) => {
          console.error('[FITTING] addFittingGroup: Failed to load local image', localUrl, fallbackError);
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
          updateRectPosition();
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.src = localUrl;
      } else {
        console.error('[FITTING] addFittingGroup: No local URL found or same as original', imagePath);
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
        updateRectPosition();
        const layer = group.getLayer();
        if (layer) {
          layer.batchDraw();
        }
      }
    };
    img.src = imagePath;
    updateRectPosition();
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

export function addFacilityGroup(group: Konva.Group, options: FacilityGroupOptions): Konva.Group {
  const {category, width, height, imagePath, id } = options;
  console.log('[FACILITY] addFacilityGroup:', category, width, height, imagePath);
  if (imagePath) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const imageNode = new Konva.Image({
        image: img,
        x: -width / 2 ,
        y: -height / 2,
        width: width,
        height: height,
      });
      group.add(imageNode);
      console.log('[FACILITY] addFacilityGroup: Image loaded successfully', imagePath);
      const layer = group.getLayer();
      if (layer) {
        layer.batchDraw();
      }
    };
    img.onerror = (error) => {
      console.warn('[FACILITY] addFacilityGroup: Failed to load image (CORS?), trying local URL', imagePath, error);
      
      // Thử lấy local URL từ LeftSidebarData
      const localUrl = getLocalImageUrl(id, category);
      if (localUrl && localUrl !== imagePath) {
        console.log('[FACILITY] addFacilityGroup: Trying local URL', localUrl);
        const fallbackImg = new Image();
        fallbackImg.crossOrigin = 'anonymous';
        fallbackImg.onload = () => {
          const imageNode = new Konva.Image({
            image: fallbackImg,
            x: -width / 2,
            y: -height / 2,
            width: width,
            height: height,
          });
          group.add(imageNode);
          console.log('[FACILITY] addFacilityGroup: Local image loaded successfully', localUrl);
          const layer = group.getLayer();
          if (layer) {
            layer.batchDraw();
          }
        };
        fallbackImg.onerror = (fallbackError) => {
          console.error('[FACILITY] addFacilityGroup: Failed to load local image', localUrl, fallbackError);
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
        fallbackImg.src = localUrl;
      } else {
        console.error('[FACILITY] addFacilityGroup: No local URL found or same as original', imagePath);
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
    img.src = imagePath;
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

export function createWallGroup(options: WallGroupOptions): Konva.Group {
  const { x, y, width, thickness, scale, attachNodeHandlers = true } = options;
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

export function createFacilityConfig(facilityType: FacilityType) {
  // Use default dimensions if width/height not provided
  const defaultWidth = 200;
  const defaultHeight = 300;
  return {
    id: facilityType.id,
    category: facilityType.category,
    name: facilityType.name,
    imagePath: facilityType.imagePath,
    width: facilityType.width || defaultWidth,
    height: facilityType.height || defaultHeight,
    createDataCallback: (pos: Point) => ({
      identifier: `${facilityType.id}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: facilityType.name,
      id: facilityType.id,
      category: facilityType.category,
      x: pos.x,
      y: pos.y,
      width: facilityType.width || defaultWidth,
      height: facilityType.height || defaultHeight,
      imagePath: facilityType.imagePath,
      transform: new (THREE as any).Matrix4()
        .setPosition(pos.x, 0, pos.y)
        .toArray(),
    }),
  };
}

// export function createStairConfig(stairType: StairType) {
//   // Use default dimensions if width/height not provided
//   const defaultWidth = 200;
//   const defaultHeight = 300;
  
//   return {
//     type: 'stair' as const,
//     name: stairType.name,
//     imagePath: stairType.imagePath,
//     width: stairType.width || defaultWidth,
//     height: stairType.height || defaultHeight,
//     createDataCallback: (pos: Point) => ({
//       identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       name: stairType.name,
//       type: 'stair',
//       x: pos.x,
//       y: pos.y,
//       width: stairType.width || defaultWidth,
//       height: stairType.height || defaultHeight,
//       imagePath: stairType.imagePath,
//       transform: new (THREE as any).Matrix4()
//         .setPosition(pos.x, 0, pos.y)
//         .toArray(),
//     }),
//   };
// }

// export function createDoorConfig(doorType: FittingType) {
//   // Use provided width/height if available, otherwise use default dimensions
//   const width = doorType.width || getDoorDimensions(doorType).width;
//   const height = doorType.height || getDoorDimensions(doorType).height;
//   const thickness = doorType.thickness || 10;
//   return {
//     type: 'door' as const,
//     name: doorType.name,
//     width,
//     height,
//     thickness,
//     imagePath: doorType.imagePath,
//     createDataCallback: (pos: Point) => ({
//       identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       name: doorType.name,
//       type: 'door', // Changed from 'opening' to 'door' for consistency
//       dimensions: [width, thickness, height],
//       imagePath: doorType.imagePath,
//       transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
//       x: pos.x,
//       y: pos.y,
//       category: { opening: { isOpen: false, swingAngle: 0 } },
//       story: '0',
//       parentIdentifier: null,
//     }),
//   };
// }

// export function createBimConfig(bimType: EquipmentType) {
//   const width = bimType.width || 200;
//   const height = bimType.height || 40;
//   return {
//     type: 'bim' as const,
//     name: bimType.key,
//     width,
//     height,
//     createDataCallback: (pos: Point) => ({
//       identifier: `bim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       name: bimType.key,
//       type: 'bim',
//       width,
//       height,
//       x: pos.x,
//       y: pos.y,
//       transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
//     }),
//   };
// }

// export function createPillarConfig(pillarType: EquipmentType) {
//   const size = pillarType.size || 50;
//   return {
//     type: 'pillar' as const,
//     name: pillarType.key,
//     size,
//     width: size,
//     height: size,
//     createDataCallback: (pos: Point) => ({
//       identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       name: pillarType.key,
//       type: 'pillar',
//       size,
//       x: pos.x,
//       y: pos.y,
//       transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
//     }),
//   };
// }

// export function createWallConfig(wallType: EquipmentType): any {
//   const width = wallType.width || 400;
//   const thickness = wallType.thickness || 10;
//   return {
//     type: 'wall' as const,
//     name: wallType.key,
//     width: width,
//     height: thickness, // For PlaceableConfig compatibility
//     createDataCallback: (pos: Point) => ({
//       identifier: `wall_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
//       name: wallType.key,
//       type: 'wall',
//       dimensions: [width, thickness, 3000],
//       x: pos.x,
//       y: pos.y,
//       transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
//     }),
//   };
// }

// ========= UNIFIED GROUP CREATOR =========

export function createGroup(options: {
  id: string;
  category: Category;
  x: number;
  y: number;
  width: number;
  height: number;
  scale?: number;
  imagePath?: string;
  identifier?: string;
  listening?: boolean;
  draggable?: boolean;
  attachNodeHandlers?: boolean;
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
    attachNodeHandlers = true,
  } = options;
  console.log('[GROUP] createGroup: options', options);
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
  if (category === Category.FITTING){
    console.log('[FACILITY] createGroup: FITTING');
    return addFittingGroup(group, options);
  }
  else {
    console.log('[FACILITY] createGroup: NOT FITTING');
    return addFacilityGroup(group, options);
  }
}
