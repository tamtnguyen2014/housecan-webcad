/**
 * DrawingHelper.ts
 * Group factory and config factories for door, BIM, pillar
 */

import Konva from 'konva'
import { Point } from './BaseDrawingHelper'
import * as THREE from 'three'

export interface DoorType {
  name: string
  width?: number
  height?: number
  thickness?: number
}

export interface StairType {
  name: string
  imagePath?: string
  width?: number
  height?: number
}

export const DOOR_DIMENSIONS = {
  'single': { width: 50, height: 10 },
  'double': { width: 100, height: 10 },
  'default': { width: 50, height: 10 }
}

export function getDoorDimensions(doorType: DoorType): { width: number; height: number } {
  const name = doorType.name?.toLowerCase() || ''
  if (name.includes('double')) return DOOR_DIMENSIONS.double
  if (name.includes('single')) return DOOR_DIMENSIONS.single
  return { width: doorType.width || DOOR_DIMENSIONS.default.width, height: doorType.height || DOOR_DIMENSIONS.default.height }
}

export interface DoorGroupOptions { x: number; y: number; width: number; height: number; type?: 'single'|'double'; scale?: number }
export interface PillarGroupOptions { x: number; y: number; size: number; scale?: number }
export interface BimGroupOptions { x: number; y: number; width: number; height: number; scale?: number }
export interface StairGroupOptions { x: number; y: number; imagePath: string; scale?: number; identifier?: string; listening?: boolean; draggable?: boolean }

export function createDoorGroup(options: DoorGroupOptions): Konva.Group {
  const { x, y, width, height, type = 'single', scale } = options
  console.log('🚪 createDoorGroup:', { type, width, height, scale })
  const scaledX = scale ? x / scale : x
  const scaledY = scale ? -y / scale : -y
  const group = new Konva.Group({ 
    x: scaledX, 
    y: scaledY,
    scaleX: scale ? 1/scale : 1,
    scaleY: scale ? -1/scale : 1,
    // width: width,
    // height: height,
    name: type === 'single' ? 'door-single-group' : 'door-double-group', 
    listening: true })
  const strokeWidth = 2
  const rect = new Konva.Rect({ 
    x: 0, 
    y: 0, 
    width: width, 
    height: height, 
    fill: 'rgba(255,0,0,0.2)', 
    stroke: '#9ca3af', 
    strokeWidth, 
    listening: true, 
    name: 'opening-rect' })
  group.add(rect)
  if (type === 'single') {
    const doorArc = new Konva.Arc({ 
      x: width, 
      y: 0, 
      innerRadius: 0, 
      outerRadius: width, 
      angle: 90,
      rotation: 180,
      stroke: '#9ca3af', 
      strokeWidth, 
      listening: true })
    group.add(doorArc)
  } else {
    const doorArc1 = new Konva.Arc({ 
      x: width, 
      y: 0, 
      innerRadius: 0, 
      outerRadius: width / 2, 
      angle: 90,
      rotation: 180,
      stroke: '#9ca3af', 
      strokeWidth, 
      listening: true })
    const doorArc2 = new Konva.Arc({ 
      x: 0, 
      y: 0, 
      innerRadius: 0, 
      outerRadius: width / 2, 
      angle: 270,
      clockwise: true,
      // rotation: 180,
      stroke: '#9ca3af', 
      strokeWidth, 
      listening: true })
    group.add(doorArc1)
    group.add(doorArc2)
  }
  return group
}

export function createPillarGroup(options: PillarGroupOptions): Konva.Group {
  const { x, y, size, scale } = options
  const scaledX = scale ? x / scale : x
  const scaledY = scale ? -y / scale : -y
  const group = new Konva.Group({ 
    x: scaledX, 
    y: scaledY,
    scaleX: scale ? 1/scale : 1,
    scaleY: scale ? -1/scale : 1,
    name: 'pillar-group', 
    listening: true })
  const strokeWidth = 2
  const rect = new Konva.Rect({ x: 0, y: 0, width: size, height: size, fill: 'rgba(200,200,200,0.3)', stroke: '#9ca3af', strokeWidth, listening: true, name: 'pillar-rect' })
  group.add(rect)
  const centerX = size / 2, centerY = size / 2
  const crossLength = size * 0.6, crossThickness = size * 0.1
  const horizontalLine = new Konva.Line({ points: [ centerX - crossLength / 2, centerY - crossThickness / 2, centerX + crossLength / 2, centerY - crossThickness / 2, centerX + crossLength / 2, centerY + crossThickness / 2, centerX - crossLength / 2, centerY + crossThickness / 2 ], closed: true, fill: '#9ca3af', stroke: '#9ca3af', strokeWidth, listening: true, name: 'pillar-cross-horizontal' })
  const verticalLine = new Konva.Line({ points: [ centerX - crossThickness / 2, centerY - crossLength / 2, centerX + crossThickness / 2, centerY - crossLength / 2, centerX + crossThickness / 2, centerY + crossLength / 2, centerX - crossThickness / 2, centerY + crossLength / 2 ], closed: true, fill: '#9ca3af', stroke: '#9ca3af', strokeWidth, listening: true, name: 'pillar-cross-vertical' })
  group.add(horizontalLine)
  group.add(verticalLine)
  return group
}

export function createBimGroup(options: BimGroupOptions): Konva.Group {
  const { x, y, width, height, scale } = options
  const scaledX = scale ? x / scale : x
  const scaledY = scale ? -y / scale : -y
  const group = new Konva.Group({ 
    x: scaledX, 
    y: scaledY,
    scaleX: scale ? 1/scale : 1,
    scaleY: scale ? -1/scale : 1,
    name: 'bim-group', 
    listening: true })
  const strokeWidth = 2
  const rect = new Konva.Rect({ 
    x: 0, 
    y: 0, 
    width: width, 
    height: height, 
    fill: 'rgba(200,200,200,0.3)', 
    stroke: '#9ca3af', 
    strokeWidth, 
    listening: true, 
    name: 'bim-rect' })
  group.add(rect)
  const linePadding = height / 4
  const lineStrokeWidth = strokeWidth * 1.5
  const topLine = new Konva.Line({ 
    points: [0, linePadding, width, linePadding], 
    stroke: '#9ca3af', 
    strokeWidth: lineStrokeWidth, 
    listening: true, name: 'bim-line-top' })
  const bottomLine = new Konva.Line({ 
    points: [0, height - linePadding, width, height - linePadding], 
    stroke: '#9ca3af', 
    strokeWidth: 
    lineStrokeWidth, 
    listening: true, 
    name: 'bim-line-bottom' })
  group.add(topLine)
  group.add(bottomLine)
  return group
}

export function createStairGroup(options: StairGroupOptions): Konva.Group {
  const { x, y, imagePath, scale, identifier, listening = true, draggable = true } = options
  const scaledX = scale ? x / scale : x
  const scaledY = scale ? -y / scale : -y
  const group = new Konva.Group({ 
    x: scaledX, 
    y: scaledY,
    scaleX: scale? 1/scale : 1,
    scaleY: scale? -1/scale : 1, 
    listening: listening, 
    draggable: draggable, 
    name: 'stair-group',
    id: identifier
  })
  
  // Load image to get dimensions
  if (imagePath) {
    const img = new Image()
    img.onload = () => {
      const imgWidth = img.width
      const imgHeight = img.height
      
      // Convert pixels to meters using scale (like BIM/Pillar)
      const baseWidth = imgWidth / 2
      const baseHeight = imgHeight / 2
      // const rectWidth = scale ? baseWidth / scale : baseWidth
      // const rectHeight = scale ? baseHeight / scale : baseHeight
      
      
      // Create background rect with image dimensions
      // const strokeWidth = scale ? 0.02 : 2
      const backgroundRect = new Konva.Rect({
        x: 0,
        y: 0,
        width: baseWidth,
        height: baseHeight,
        fill: undefined, // Transparent background
        stroke: '#dc2626', // Red border
        strokeWidth: 2,
        listening: false,
        name: 'stair-rect',
        id: identifier ? `stair-rect-${identifier}` : undefined
      })
      
      // Create image with actual dimensions
      const stairImage = new Konva.Image({
        x: 0,
        y: 0,
        width: baseWidth,
        height: baseHeight,
        image: img,
        listening: false,
        name: 'stair-image'
      })
      
      group.add(backgroundRect)
      group.add(stairImage)
      
      // Update group y position to account for baseHeight
      group.y(scaledY - baseHeight)
      
      group.getLayer()?.batchDraw()
    }
    img.onerror = () => {
      console.warn('❌ [IMAGE] Failed to load stair image:', imagePath)
      
      // Add text as fallback
      const stairText = new Konva.Text({
        x: 0,
        y: 0,
        width: 1,
        height: 1,
        text: '🪜',
        fontSize: 0.6,
        fontFamily: 'Arial',
        align: 'center',
        verticalAlign: 'middle',
        listening: false,
        name: 'stair-text'
      })
      group.add(stairText)
      group.getLayer()?.batchDraw()
    }
    img.src = imagePath
  }
  
  return group
}

// ========= CONFIG FACTORIES =========

export function createStairConfig(stairType: StairType): {
  type: 'stair';
  name: string;
  imagePath?: string;
  width?: number;
  height?: number;
  createDataCallback: (pos: Point) => any;
} {
  return {
    type: 'stair',
    name: stairType.name,
    imagePath: stairType.imagePath,
    width: stairType.width,
    height: stairType.height,
    createDataCallback: (pos: Point) => ({
      identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: stairType.name,
      type: 'stair',
      x: pos.x,
      y: pos.y,
      imagePath: stairType.imagePath,
      transform: new (THREE as any).Matrix4().setPosition(pos.x, 0, pos.y).toArray()
    })
  }
}

/**
 * Create preview group for stair with border and image fit/center
 * Note: image load is async; returns group immediately and adjusts onload
 */
export function createStairPreviewGroup(options: { imagePath?: string; x?: number; y?: number; defaultSize?: number; scale?: number }): Konva.Group {
  const { imagePath, x = 0, y = 0, defaultSize = 1, scale } = options
  const group = new Konva.Group({ x, y, listening: false, name: 'stair-preview-group' })
  const border = new Konva.Rect({ x: 0, y: 0, width: defaultSize, height: defaultSize, stroke: '#9ca3af', strokeWidth: 2, listening: false, name: 'stair-preview-border' })
  group.add(border)

  if (imagePath) {
    const img = new Image()
    img.onload = () => {
      // Base conversion from px to meters for preview
      const baseWidth = img.width / 2
      const baseHeight = img.height / 2
      const rectWidth = scale ? baseWidth / scale : baseWidth / 20
      const rectHeight = scale ? baseHeight / scale : baseHeight / 20
      // Clamp kích thước tối thiểu để nhìn rõ
      const minSize = 0.4
      const w = Math.max(rectWidth, minSize)
      const h = Math.max(rectHeight, minSize)
      
      console.log('🪜 [CREATE STAIR PREVIEW GROUP] Image dimensions:', {
        imgWidth: img.width,
        imgHeight: img.height,
        baseWidth,
        baseHeight,
        rectWidth,
        rectHeight,
        w,
        h,
        minSize,
        scale
      })
      
      border.size({ width: w, height: h })

      const stairImage = new Konva.Image({ image: img, x: 0, y: 0, listening: false, name: 'stair-preview-image' })
      const scaleX = w / img.width
      const scaleY = h / img.height
      const imgScale = Math.min(scaleX, scaleY)
      stairImage.scale({ x: imgScale, y: imgScale })
      const offsetX = (w - img.width * imgScale) / 2
      const offsetY = (h - img.height * imgScale) / 2
      stairImage.x(offsetX)
      stairImage.y(offsetY)
      group.add(stairImage)
      group.getLayer()?.batchDraw()
    }
    img.src = imagePath
  }

  return group
}

export function createDoorConfig(doorType: DoorType) {
  const nameLower = doorType.name?.toLowerCase() || ''
  const doorTypeValue: 'single' | 'double' = nameLower.includes('double') ? 'double' : 'single'
  // Use provided width/height if available, otherwise use default dimensions
  const width = doorType.width || getDoorDimensions(doorType).width
  const height = doorType.height || getDoorDimensions(doorType).height
  const thickness = doorType.thickness || 10
  return {
    type: 'door' as const,
    name: doorType.name,
    width,
    height,
    thickness,
    doorType: doorTypeValue,
    createDataCallback: (pos: Point) => ({
      identifier: `door_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: doorType.name,
      type: 'opening',
      dimensions: [width, thickness, height],
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray(),
      x: pos.x,
      y: pos.y,
      category: { opening: { isOpen: false, swingAngle: 0 } },
      story: '0',
      parentIdentifier: null,
      doorType: doorTypeValue
    })
  }
}

export function createBimConfig(bimType: { name: string; width?: number; height?: number }) {
  const width = bimType.width || 200
  const height = bimType.height || 40
  return {
    type: 'bim' as const,
    name: bimType.name,
    width,
    height,
    createDataCallback: (pos: Point) => ({
      identifier: `bim_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: bimType.name,
      type: 'bim',
      width,
      height,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray()
    })
  }
}

export function createPillarConfig(pillarType: { name: string; size?: number }) {
  const size = pillarType.size || 50
  return {
    type: 'pillar' as const,
    name: pillarType.name,
    size,
    width: size,
    height: size,
    createDataCallback: (pos: Point) => ({
      identifier: `pillar_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      name: pillarType.name,
      type: 'pillar',
      size,
      x: pos.x,
      y: pos.y,
      transform: new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray()
    })
  }
}

// ========= UNIFIED GROUP CREATOR =========

export function createGroup(options: { x: number; y: number; width: number; height: number; size?: number; type: 'door'|'bim'|'pillar'|'stair'; doorType?: 'single'|'double'; scale?: number; imagePath?: string; identifier?: string; listening?: boolean; draggable?: boolean }): Konva.Group {
  const { x, y, width, height, size, type, doorType, scale, imagePath, identifier, listening, draggable } = options
  if (type === 'door') return createDoorGroup({ x, y, width, height, type: doorType || 'single', scale })
  if (type === 'bim') return createBimGroup({ x, y, width, height, scale })
  if (type === 'pillar') return createPillarGroup({ x, y, size: size || width, scale })
  if (type === 'stair') return createStairGroup({ x, y, imagePath: imagePath || '', scale, identifier, listening, draggable })
  throw new Error(`Unknown group type: ${type}`)
}
 

