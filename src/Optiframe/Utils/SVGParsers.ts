/**
 * SVGParsers.ts
 * Pure utility functions for parsing SVG data and calculating dimensions.
 * These functions should NOT depend on Services or complex app logic.
 */

import Konva from 'konva';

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
    fixedHeight?: boolean;
    parts?: {
        mainSvg: string;
        rectSvg: string;
    };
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

        // Check for fixed_height flag on main_rect or root svg
        const fixedHeight = mainRect.getAttribute('fixed_height') === 'true' || svgEl.getAttribute('fixed_height') === 'true';

        // --- SPLIT PARTS LOGIC ---
        // If fixedHeight is true, we generally want to treat the SVG as a single unit (no splitting)
        const parts = !fixedHeight ? splitSVGParts(svgDoc, viewBoxStr, svgEl) : undefined;

        return {
            viewBox: viewBoxData,
            mainRect: mainRectData,
            fixedHeight,
            parts
        };
    } catch (parseError) {
        console.error('[SVG] parseSVGText: SVG parse error', parseError);
        return null;
    }
}

/**
 * Extract distinct parts (main-group, rect-group) from the SVG if available
 */
function splitSVGParts(svgDoc: Document, viewBoxStr: string | null, svgEl: Element): SVGData['parts'] | undefined {
    const mainGroup = svgDoc.getElementById('main-group');
    const rectGroup = svgDoc.getElementById('rect-group');

    if (mainGroup && rectGroup) {
        const serializer = new XMLSerializer();
        // Use Original ViewBox for BOTH parts to maintain coordinate system
        const originalViewBox = viewBoxStr || `0 0 ${svgEl.getAttribute("width") || 0} ${svgEl.getAttribute("height") || 0}`;

        // EXTRACT STYLES & DEFS
        // Many SVGs define styles in a <style> tag or gradients/patterns in <defs>
        // We must copy these to the split parts so they render correctly.
        let defsAndStyles = '';
        const defs = svgDoc.querySelector('defs');
        const styles = svgDoc.querySelectorAll('style');

        if (defs) {
            defsAndStyles += serializer.serializeToString(defs);
        }
        styles.forEach(style => {
            defsAndStyles += serializer.serializeToString(style);
        });

        // COPY ATTRIBUTES FROM ROOT SVG (excluding dimensions)
        // This captures crucial properties like stroke-width, fill-rule, or custom data attributes
        let rootAttributes = '';
        Array.from(svgEl.attributes).forEach(attr => {
            if (!['viewBox', 'width', 'height', 'xmlns', 'id'].includes(attr.name)) {
                rootAttributes += ` ${attr.name}="${attr.value}"`;
            }
        });

        // FORCE FILL="NONE" if not present
        // Many CAD SVGs rely on 'fill="none"' at the root to prevent paths from being black.
        // We append it if it's not explicitly set in the root attributes.
        if (!rootAttributes.includes('fill=')) {
            rootAttributes += ' fill="none"';
        }

        const mainSvg = `<svg viewBox="${originalViewBox}" xmlns="http://www.w3.org/2000/svg"${rootAttributes}>
            ${defsAndStyles}
            ${serializer.serializeToString(mainGroup)}
        </svg>`;

        const rectSvg = `<svg viewBox="${originalViewBox}" xmlns="http://www.w3.org/2000/svg"${rootAttributes}>
            ${defsAndStyles}
            ${serializer.serializeToString(rectGroup)}
        </svg>`;

        console.log('[SVG] splitSVGParts: Split Successful with Styles preserved');
        return {
            mainSvg,
            rectSvg
        };
    }
    return undefined;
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
            stroke: 'black',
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
            stroke: 'black',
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
    // FORCE ASPECT RATIO: Use Width as the master scale
    const sX = targetRect.width / mainRect.width;
    const sY = sX; // Keep aspect ratio

    // Calculate Image Dimensions
    const imageWidth = viewBox.width * sX;
    const imageHeight = viewBox.height * sY;

    // Calculate Image Position
    // Goal: Center the Scaled MainRect of SVG within the TargetRect
    // 1. Calculate the center of the TargetRect
    const targetCenterY = targetRect.y + targetRect.height / 2;

    // 2. Calculate the height of the Scaled MainRect
    const scaledMainRectHeight = mainRect.height * sY;

    // 3. Calculate the Top Y of the Scaled MainRect so it is centered
    //    TopY = CenterY - Height/2
    const scaledMainRectY = targetCenterY - scaledMainRectHeight / 2;

    // 4. Calculate Image X
    // Formula: rectX = (mainRect.x - viewBox.x) * sX + imageX
    // => imageX = rectX - (mainRect.x - viewBox.x) * sX
    const imageX = targetRect.x - (mainRect.x - viewBox.x) * sX;

    // 5. Calculate Image Y
    //    The image position is relative to the Scaled MainRect position.
    //    Offset = (mainRect.y - viewBox.y) * sY
    //    ImageY = ScaledMainRectY - Offset
    const imageY = scaledMainRectY - (mainRect.y - viewBox.y) * sY;

    return {
        x: imageX,
        y: imageY,
        width: imageWidth,
        height: imageHeight
    };
}

/**
 * Calculate image position and dimensions based on target rect and SVG data,
 * but aligning the top edge of the main_rect with the top edge of the target rect.
 */
export function calculateImageFromRectDataTopAligned(
    targetRect: SVGRectData,
    svgData: SVGData
): SVGRectData {
    const { viewBox, mainRect } = svgData;

    // Calculate scale factors (Target / Source)
    // FORCE ASPECT RATIO: Use Width as the master scale
    // Calculate scale factors (Target / Source)
    // FORCE ASPECT RATIO: Use Width as the master scale
    const sX = targetRect.width / mainRect.width;

    // If fixedHeight is true, sY is independent (matches target height)
    // Else, sY = sX (Keep aspect ratio)
    const sY = svgData.fixedHeight ? (targetRect.height / mainRect.height) : sX;

    // Calculate Image Dimensions
    const imageWidth = viewBox.width * sX;
    const imageHeight = viewBox.height * sY;

    // Calculate Image Position
    // Goal: Align the Top of the Scaled MainRect of SVG with the Top of the TargetRect

    // 1. Set the Top Y of the Scaled MainRect directly to the Target Top Y
    const scaledMainRectY = targetRect.y;

    // 2. Calculate Image X
    // Formula: rectX = (mainRect.x - viewBox.x) * sX + imageX
    // => imageX = rectX - (mainRect.x - viewBox.x) * sX
    const imageX = targetRect.x - (mainRect.x - viewBox.x) * sX;

    // 3. Calculate Image Y
    //    The image position is relative to the Scaled MainRect position.
    //    Offset = (mainRect.y - viewBox.y) * sY
    //    ImageY = ScaledMainRectY - Offset
    const imageY = scaledMainRectY - (mainRect.y - viewBox.y) * sY;

    return {
        x: imageX,
        y: imageY,
        width: imageWidth,
        height: imageHeight
    };
}
