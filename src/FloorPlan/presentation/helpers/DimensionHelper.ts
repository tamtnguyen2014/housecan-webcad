import Konva from 'konva';

import { DataManager } from '../../store/DataManager';
import { MathUtils } from '../../utils/MathUtils';
import { ViewerConfig } from '../../constants/ViewerConfig';

export interface Point {
  x: number;
  y: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Corner {
  x: number;
  y: number;
}

export interface DimensionConfig {
  lineColor: string;
  textColor: string;
  lineWidth: number;
  fontSize: number;
  offsetDistance: number;
  globalOffsetDistance: number;
  globalSubOffsetDistance: number;
  arrowSize: number;
  textPadding: number;
  minDimensionLength: number;
}

export interface WallNode {
  id: string;
  x: number;
  y: number;
}

export interface WallEdge {
  startNode: string;
  endNode: string;
}

export interface OuterWalls {
  maxX: any[];
  minX: any[];
  maxY: any[];
  minY: any[];
}

export interface AxisConfig {
  type: 'maxX' | 'minX' | 'maxY' | 'minY';
  walls: any[];
  referenceX?: number;
  referenceY?: number;
  sortAxis: 'x' | 'y';
  distanceAxis: 'x' | 'y';
  offsetX: number;
  offsetY: number;
  extensionDirection: 'horizontal' | 'vertical';
}

export interface DimensionData {
  node: WallNode;
  x: number;
  y: number;
}

export interface GlobalDimensionConfig {
  type: 'maxX' | 'minX' | 'maxY' | 'minY';
  startPoint: Point;
  endPoint: Point;
  length: number;
  textRotation: number;
  extensionDirection: 'horizontal' | 'vertical';
}

export interface LineOptions {
  stroke?: string;
  strokeWidth?: number;
  dash?: number[];
  [key: string]: any;
}

type EdgeName = 'top' | 'right' | 'bottom' | 'left';

export class DimensionHelper {
  private dataManager: DataManager;
  private stage: Konva.Stage;
  private dimensionGroup: Konva.Group;
  public wallGroup: Konva.Group | null = null;
  public furnitureGroup: Konva.Group | null = null;
  public floorPlanGroup: Konva.Group | null = null;
  public roomGroup: Konva.Group | null = null;
  private isVisible: boolean = false;
  private dimensionLines: Konva.Group[] = [];
  private dimensionTexts: Konva.Group[] = [];
  private globalDimensions: Konva.Group[] = [];
  private wallRenderer: any = null;
  private scale = 1;
  private selectedWallDimensions: Konva.Group[] = [];
  private config: DimensionConfig;

  constructor(stage: Konva.Stage, dimensionGroup: Konva.Group) {
    this.dataManager = DataManager.getInstance()!;
    this.stage = stage;
    this.dimensionGroup = dimensionGroup;

    this.config = {
      lineColor: '#ff6b35',
      textColor: '#1f2937',
      lineWidth: 1,
      fontSize: 9,
      offsetDistance: 20,
      globalOffsetDistance: 100,
      globalSubOffsetDistance: 40,
      arrowSize: 6,
      textPadding: 8,
      minDimensionLength: 30,
    };

    this.init();
  }

  public setScale(scale: number): void {
    this.scale = scale;
  }

  private init(): void {
    this.findGroups();
    this.setupEventListeners();
  }

  private findGroups(): void {
    const mainLayer = this.stage.children[0] as Konva.Layer;
    if (mainLayer) {
      this.floorPlanGroup = mainLayer.findOne('.floorPlanGroup') as Konva.Group;
      if (this.floorPlanGroup) {
        this.wallGroup = this.floorPlanGroup.findOne(
          '.wallsGroup'
        ) as Konva.Group;
        this.furnitureGroup = this.floorPlanGroup.findOne(
          '.furnitureGroup'
        ) as Konva.Group;
        this.roomGroup = this.floorPlanGroup.findOne(
          '.roomGroup'
        ) as Konva.Group;       
      }
    }
  }

  private setupEventListeners(): void {
    this.stage.on('wheel', () => {
      if (this.isVisible) {
        this.updateDimensionScale();
      }
    });

    this.stage.on('dragmove', () => {
      if (this.isVisible) {
        this.updateDimensionScale();
      }
    });
  }

  public toggle(): void {
    this.isVisible = !this.isVisible;
    if (this.isVisible) {
      this.renderDimensions();
    } else {
      this.hideDimensions();
    }
  }

  public show(): void {
    this.isVisible = true;
    this.renderDimensions();
  }

  public hide(): void {
    this.isVisible = false;
    this.hideDimensions();
  }

  public renderDimensions(): void {
    this.clearDimensions();

    if (this.wallGroup) {
      this.renderWallDimensions();
    }

    this.dimensionGroup.moveToTop();
    this.stage.batchDraw();
    this.renderOuterWallDimensions();
  }

  public renderGlobalDimensions(): void {
    if (!this.floorPlanGroup) return;

    const stageScale = this.stage.scaleX();
    const bbox = this.floorPlanGroup.getClientRect();
    const toLocal = this.floorPlanGroup.getAbsoluteTransform().copy().invert();

    const topLeft = toLocal.point({ x: bbox.x, y: bbox.y });
    const topRight = toLocal.point({ x: bbox.x + bbox.width, y: bbox.y });
    const bottomLeft = toLocal.point({ x: bbox.x, y: bbox.y + bbox.height });
    const bottomRight = toLocal.point({
      x: bbox.x + bbox.width,
      y: bbox.y + bbox.height,
    });

    const realWidth = bbox.width / stageScale;
    const realHeight = bbox.height / stageScale;

    this._createGlobalDimensionEdge('top', topLeft, topRight, realWidth);
    this._createGlobalDimensionEdge('right', topRight, bottomRight, realHeight);
    this._createGlobalDimensionEdge(
      'bottom',
      bottomLeft,
      bottomRight,
      realWidth
    );
    this._createGlobalDimensionEdge('left', topLeft, bottomLeft, realHeight);
  }

  private _createGlobalDimensionEdge(
    edgeName: EdgeName,
    startPoint: Point,
    endPoint: Point,
    realLength: number
  ): void {
    let offsetX = 0,
      offsetY = 0;
    let extOffsetX = 0,
      extOffsetY = 0;
    const offset = this.config.globalOffsetDistance;
    const extLength = this.config.globalSubOffsetDistance;

    switch (edgeName) {
      case 'top':
        offsetY = offset;
        extOffsetY = offsetY - extLength;
        break;
      case 'right':
        offsetX = offset;
        extOffsetX = offsetX - extLength;
        break;
      case 'bottom':
        offsetY = -offset;
        extOffsetY = offsetY + extLength;
        break;
      case 'left':
        offsetX = -offset;
        extOffsetX = offsetX + extLength;
        break;
    }

    const dimStart = { x: startPoint.x + offsetX, y: startPoint.y + offsetY };
    const dimEnd = { x: endPoint.x + offsetX, y: endPoint.y + offsetY };
    const extStart = {
      x: startPoint.x + extOffsetX,
      y: startPoint.y + extOffsetY,
    };
    const extEnd = { x: endPoint.x + extOffsetX, y: endPoint.y + extOffsetY };

    this._createGlobalDimensionLine(
      dimStart,
      dimEnd,
      extStart,
      extEnd,
      realLength,
      edgeName
    );
  }

  private _createGlobalDimensionLine(
    dimStart: Point,
    dimEnd: Point,
    extStart: Point,
    extEnd: Point,
    realLength: number,
    edgeName: EdgeName
  ): Konva.Group {
    const dimensionGroup = new Konva.Group({
      name: `globalDimension-${edgeName}`,
      scaleY: -1,
    });

    const dx = dimEnd.x - dimStart.x;
    const dy = dimEnd.y - dimStart.y;
    const centerX = (dimStart.x + dimEnd.x) / 2;
    const centerY = (dimStart.y + dimEnd.y) / 2;
    const lengthInM = (realLength / ViewerConfig.COMMON.SCALE).toFixed(2);

    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    };

    const mainLine = new Konva.Line({
      points: [dimStart.x, dimStart.y, dimEnd.x, dimEnd.y],
      ...lineConfig,
    });

    const extStartLine = new Konva.Line({
      points: [extStart.x, extStart.y, dimStart.x, dimStart.y],
      ...lineConfig,
    });

    const extEndLine = new Konva.Line({
      points: [extEnd.x, extEnd.y, dimEnd.x, dimEnd.y],
      ...lineConfig,
    });

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInM}m`,
      Math.atan2(dy, dx)
    );

    dimensionGroup.add(mainLine, extStartLine, extEndLine, dimensionText);
    this.dimensionGroup.add(dimensionGroup);
    this.globalDimensions.push(dimensionGroup);

    return dimensionGroup;
  }

  public renderWallDimensions(): void {
    if (!this.wallGroup) return;

    const walls = this.wallGroup.children;
    const processedWalls = new Set<Konva.Node>();

    walls.forEach((wall) => {
      if (wall.className === 'Line' && !processedWalls.has(wall)) {
        const points = (wall as Konva.Line).points();
        if (points.length >= 4) {
          const startX = points[0];
          const startY = points[1];
          const endX = points[2];
          const endY = points[3];

          const length = MathUtils.calculateDistance(
            startX,
            startY,
            endX,
            endY
          );

          if (length > this.config.minDimensionLength) {
            this.createWallDimension(startX, startY, endX, endY, length);
          }

          processedWalls.add(wall);
        }
      }
    });
  }

  public renderFurnitureDimensions(): void {
    if (!this.furnitureGroup) return;

    const furnitureItems = this.furnitureGroup.children;

    furnitureItems.forEach((item) => {
      if (item.className === 'Rect' || item.className === 'Group') {
        this.createFurnitureDimension(item);
      }
    });
  }

  public createWallDimension(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    length: number
  ): void {
    const dx = endX - startX;
    const dy = endY - startY;
    const wallLength = Math.sqrt(dx * dx + dy * dy);

    const normalX = -dy / wallLength;
    const normalY = dx / wallLength;

    const offsetDistance = this.config.offsetDistance;
    const dimStartX = startX + normalX * offsetDistance;
    const dimStartY = startY + normalY * offsetDistance;
    const dimEndX = endX + normalX * offsetDistance;
    const dimEndY = endY + normalY * offsetDistance;

    const dimensionGroup = new Konva.Group({
      name: 'wallDimension',
      scaleY: -1,
    });

    const mainLine = new Konva.Line({
      points: [dimStartX, dimStartY, dimEndX, dimEndY],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const extLength = 8;
    const extStartLine = new Konva.Line({
      points: [
        startX - normalX * 5,
        startY - normalY * 5,
        dimStartX + normalX * extLength,
        dimStartY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const extEndLine = new Konva.Line({
      points: [
        endX - normalX * 5,
        endY - normalY * 5,
        dimEndX + normalX * extLength,
        dimEndY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const startArrow = this.createArrow(dimStartX, dimStartY, dx, dy, true);
    const endArrow = this.createArrow(dimEndX, dimEndY, dx, dy, false);

    const centerX = (dimStartX + dimEndX) / 2;
    const centerY = (dimStartY + dimEndY) / 2;
    const lengthInMeters = (length / ViewerConfig.COMMON.SCALE).toFixed(2);

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx)
    );

    dimensionGroup.add(
      mainLine,
      extStartLine,
      extEndLine,
      startArrow,
      endArrow,
      dimensionText
    );
    this.dimensionGroup.add(dimensionGroup);
    this.dimensionLines.push(dimensionGroup);
  }

  public createFurnitureDimension(furnitureItem: Konva.Node): void {
    let bbox: BoundingBox;
    let rotation = 0;

    if (furnitureItem.className === 'Group') {
      bbox = (furnitureItem as Konva.Group).getClientRect();
      rotation = (furnitureItem as Konva.Group).rotation();
    } else {
      const item = furnitureItem as any;
      bbox = {
        x: item.x(),
        y: item.y(),
        width: item.width(),
        height: item.height(),
      };
      rotation = item.rotation();
    }

    if (
      bbox.width < this.config.minDimensionLength &&
      bbox.height < this.config.minDimensionLength
    ) {
      return;
    }

    const centerX = bbox.x + bbox.width / 2;
    const centerY = bbox.y + bbox.height / 2;
    const radians = (rotation * Math.PI) / 180;
    const halfWidth = bbox.width / 2;
    const halfHeight = bbox.height / 2;

    const corners: Corner[] = [
      { x: -halfWidth, y: -halfHeight },
      { x: halfWidth, y: -halfHeight },
      { x: halfWidth, y: halfHeight },
      { x: -halfWidth, y: halfHeight },
    ];

    const rotatedCorners = corners.map((corner) => ({
      x: centerX + corner.x * Math.cos(radians) - corner.y * Math.sin(radians),
      y: centerY + corner.x * Math.sin(radians) + corner.y * Math.cos(radians),
    }));

    if (bbox.width >= this.config.minDimensionLength) {
      this.createFurnitureWidthDimension(rotatedCorners, bbox.width);
    }

    if (bbox.height >= this.config.minDimensionLength) {
      this.createFurnitureHeightDimension(rotatedCorners, bbox.height);
    }
  }

  public createFurnitureWidthDimension(corners: Corner[], width: number): void {
    const startX = corners[0].x;
    const startY = corners[0].y;
    const endX = corners[1].x;
    const endY = corners[1].y;

    const dx = endX - startX;
    const dy = endY - startY;
    const length = Math.sqrt(dx * dx + dy * dy);

    const normalX = -dy / length;
    const normalY = dx / length;

    const offset = this.config.offsetDistance;
    const dimStartX = startX + normalX * offset;
    const dimStartY = startY + normalY * offset;
    const dimEndX = endX + normalX * offset;
    const dimEndY = endY + normalY * offset;

    this.createSimpleDimension(
      dimStartX,
      dimStartY,
      dimEndX,
      dimEndY,
      startX,
      startY,
      endX,
      endY,
      width,
      'furniture'
    );
  }

  public createFurnitureHeightDimension(
    corners: Corner[],
    height: number
  ): void {
    const startX = corners[1].x;
    const startY = corners[1].y;
    const endX = corners[2].x;
    const endY = corners[2].y;

    const dx = endX - startX;
    const dy = endY - startY;
    const length = Math.sqrt(dx * dx + dy * dy);

    const normalX = -dy / length;
    const normalY = dx / length;

    const offset = this.config.offsetDistance;
    const dimStartX = startX + normalX * offset;
    const dimStartY = startY + normalY * offset;
    const dimEndX = endX + normalX * offset;
    const dimEndY = endY + normalY * offset;

    this.createSimpleDimension(
      dimStartX,
      dimStartY,
      dimEndX,
      dimEndY,
      startX,
      startY,
      endX,
      endY,
      height,
      'furniture'
    );
  }

  public createSimpleDimension(
    dimStartX: number,
    dimStartY: number,
    dimEndX: number,
    dimEndY: number,
    objStartX: number,
    objStartY: number,
    objEndX: number,
    objEndY: number,
    realLength: number,
    type: string
  ): void {
    const dimensionGroup = new Konva.Group({
      name: `${type}Dimension`,
    });

    const mainLine = new Konva.Line({
      points: [dimStartX, dimStartY, dimEndX, dimEndY],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const extLength = 6;
    const dx = dimEndX - dimStartX;
    const dy = dimEndY - dimStartY;
    const length = Math.sqrt(dx * dx + dy * dy);
    const normalX = -dy / length;
    const normalY = dx / length;

    const extStartLine = new Konva.Line({
      points: [
        objStartX,
        objStartY,
        dimStartX + normalX * extLength,
        dimStartY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const extEndLine = new Konva.Line({
      points: [
        objEndX,
        objEndY,
        dimEndX + normalX * extLength,
        dimEndY + normalY * extLength,
      ],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    });

    const startArrow = this.createArrow(dimStartX, dimStartY, dx, dy, true);
    const endArrow = this.createArrow(dimEndX, dimEndY, dx, dy, false);

    const centerX = (dimStartX + dimEndX) / 2;
    const centerY = (dimStartY + dimEndY) / 2;
    const lengthInMeters = (realLength / ViewerConfig.COMMON.SCALE).toFixed(2);

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx)
    );

    dimensionGroup.add(
      mainLine,
      extStartLine,
      extEndLine,
      startArrow,
      endArrow,
      dimensionText
    );
    this.dimensionGroup.add(dimensionGroup);
    this.dimensionLines.push(dimensionGroup);
  }

  public createArrow(
    x: number,
    y: number,
    dirX: number,
    dirY: number,
    isStart: boolean
  ): Konva.Line {
    const length = Math.sqrt(dirX * dirX + dirY * dirY);
    const unitX = dirX / length;
    const unitY = dirY / length;

    const arrowLength = this.config.arrowSize;
    const arrowWidth = this.config.arrowSize / 2;

    const arrowDirX = isStart ? unitX : -unitX;
    const arrowDirY = isStart ? unitY : -unitY;

    const arrowX1 = x + arrowDirX * arrowLength + arrowDirY * arrowWidth;
    const arrowY1 = y + arrowDirY * arrowLength - arrowDirX * arrowWidth;
    const arrowX2 = x + arrowDirX * arrowLength - arrowDirY * arrowWidth;
    const arrowY2 = y + arrowDirY * arrowLength + arrowDirX * arrowWidth;

    return new Konva.Line({
      points: [arrowX1, arrowY1, x, y, arrowX2, arrowY2],
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
      fill: this.config.lineColor,
      closed: true,
    });
  }

  public createDimensionText(
    x: number,
    y: number,
    text: string,
    rotation: number,
    color?: string
  ): Konva.Group {
    const textNode = new Konva.Text({
      x: 0,
      y: 0,
      text: text,
      fontSize: this.config.fontSize,
      fontFamily: 'Arial',
      fill: color || this.config.textColor,
      align: 'center',
      verticalAlign: 'middle',
      scaleY: -1,
    });

    const textWidth = textNode.width();
    const textHeight = textNode.height();

    const background = new Konva.Rect({
      x: -textWidth / 2 - this.config.textPadding / 2,
      y: -textHeight / 2 - this.config.textPadding / 2,
      width: textWidth + this.config.textPadding,
      height: textHeight + this.config.textPadding,
      fill: 'white',
      stroke: color || this.config.lineColor,
      strokeWidth: 1,
      cornerRadius: 3,
    });

    textNode.x(-textWidth / 2);
    textNode.y(textHeight / 2);

    const textGroup = new Konva.Group({
      x: x,
      y: y,
      rotation: (rotation * 180) / Math.PI,
    });

    textGroup.add(background, textNode);
    return textGroup;
  }

  public updateDimensionScale(scale: number = 1): void {
    const scaleInverse = 1 / scale;

    this.dimensionLines.forEach((dimensionGroup) => {
      dimensionGroup.children.forEach((child) => {
        if (child.className === 'Line') {
          (child as Konva.Line).strokeWidth(
            this.config.lineWidth * scaleInverse
          );
        } else if (child.className === 'Group') {
          (child as Konva.Group).scale({ x: scaleInverse, y: scaleInverse });
        }
      });
    });

    this.globalDimensions.forEach((dimensionGroup) => {
      dimensionGroup.children.forEach((child) => {
        if (child.className === 'Line') {
          (child as Konva.Line).strokeWidth(
            this.config.lineWidth * scaleInverse
          );
        } else if (child.className === 'Group') {
          (child as Konva.Group).scale({ x: scaleInverse, y: scaleInverse });
        }
      });
    });

    this.stage.batchDraw();
  }

  public clearDimensions(): void {
    this.dimensionGroup.destroyChildren();
    this.dimensionLines = [];
    this.dimensionTexts = [];
    this.globalDimensions = [];
    this.selectedWallDimensions = [];
  }

  public hideDimensions(): void {
    this.dimensionGroup.visible(false);
    this.stage.batchDraw();
  }

  public updateDimensions(): void {
    if (this.isVisible) {
      this.renderDimensions();
    }
  }

  public renderDimension(): void {
    this.toggle();
  }

  public getVisibility(): boolean {
    return this.isVisible;
  }

  public setColors(lineColor: string, textColor: string): void {
    this.config.lineColor = lineColor;
    this.config.textColor = textColor;

    if (this.isVisible) {
      this.renderDimensions();
    }
  }

  public setFontSize(fontSize: number): void {
    this.config.fontSize = fontSize;

    if (this.isVisible) {
      this.renderDimensions();
    }
  }

  public setOffsetDistance(distance: number): void {
    this.config.offsetDistance = distance;

    if (this.isVisible) {
      this.renderDimensions();
    }
  }

  public setGlobalOffsetDistance(distance: number): void {
    this.config.globalOffsetDistance = distance;

    if (this.isVisible) {
      this.renderDimensions();
    }
  }

  public setWallRenderer(wallRenderer: any): void {
    this.wallRenderer = wallRenderer;
  }

  public createSelectedWallDimensions(wallId: string): void {
    if (!this.wallRenderer || !this.floorPlanGroup) return;

    this.clearSelectedWallDimensions();

    const edge = this.wallRenderer.edges.get(wallId) as WallEdge;
    if (!edge) {
      console.warn(`Wall với ID ${wallId} không tồn tại`);
      return;
    }

    const startNode = this.wallRenderer.nodes.get(edge.startNode) as WallNode;
    const endNode = this.wallRenderer.nodes.get(edge.endNode) as WallNode;

    if (!startNode || !endNode) {
      console.warn('Không tìm thấy nodes cho wall');
      return;
    }

    const bbox = this.floorPlanGroup.getClientRect();
    const transform = this.floorPlanGroup
      .getAbsoluteTransform()
      .copy()
      .invert();

    const topLeft = transform.point({ x: bbox.x, y: bbox.y });
    const topRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y });
    const bottomLeft = transform.point({ x: bbox.x, y: bbox.y + bbox.height });
    const bottomRight = transform.point({
      x: bbox.x + bbox.width,
      y: bbox.y + bbox.height,
    });

    this.createWallNodeDimensions(
      startNode,
      topLeft,
      topRight,
      bottomLeft,
      bottomRight,
      'start'
    );
  }

  public createWallNodeDimensions(
    node: WallNode,
    topLeft: Point,
    topRight: Point,
    bottomLeft: Point,
    bottomRight: Point,
    nodeType: string
  ): void {
    const distances = {
      top: Math.abs(node.y - topLeft.y),
      right: Math.abs(node.x - topRight.x),
      bottom: Math.abs(node.y - bottomLeft.y),
      left: Math.abs(node.x - topLeft.x),
    };

    this.createWallNodeTopDimension(
      node,
      topLeft,
      topRight,
      distances.top,
      nodeType
    );
    this.createWallNodeRightDimension(
      node,
      topRight,
      bottomRight,
      distances.right,
      nodeType
    );
    this.createWallNodeBottomDimension(
      node,
      bottomLeft,
      bottomRight,
      distances.bottom,
      nodeType
    );
    this.createWallNodeLeftDimension(
      node,
      topLeft,
      bottomLeft,
      distances.left,
      nodeType
    );
  }

  public createWallNodeTopDimension(
    node: WallNode,
    topLeft: Point,
    topRight: Point,
    distance: number,
    nodeType: string
  ): void {
    const offsetY = this.config.globalOffsetDistance;
    const markerX = node.x;
    const markerY = topLeft.y + offsetY;

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-top`,
      nodeType.toUpperCase()
    );
  }

  public createWallNodeRightDimension(
    node: WallNode,
    topRight: Point,
    bottomRight: Point,
    distance: number,
    nodeType: string
  ): void {
    const offsetX = this.config.globalOffsetDistance;
    const markerX = topRight.x + offsetX;
    const markerY = node.y;

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-right`,
      nodeType.toUpperCase()
    );
  }

  public createWallNodeBottomDimension(
    node: WallNode,
    bottomLeft: Point,
    bottomRight: Point,
    distance: number,
    nodeType: string
  ): void {
    const offsetY = -this.config.globalOffsetDistance;
    const markerX = node.x;
    const markerY = bottomLeft.y + offsetY;

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-bottom`,
      nodeType.toUpperCase()
    );
  }

  public createWallNodeLeftDimension(
    node: WallNode,
    topLeft: Point,
    bottomLeft: Point,
    distance: number,
    nodeType: string
  ): void {
    const offsetX = -this.config.globalOffsetDistance;
    const markerX = topLeft.x + offsetX;
    const markerY = node.y;

    this.createWallDimensionLine(
      markerX,
      markerY,
      node.x,
      node.y,
      distance,
      `wall-${nodeType}-left`,
      nodeType.toUpperCase()
    );
  }

  public createWallDimensionLine(
    markerX: number,
    markerY: number,
    nodeX: number,
    nodeY: number,
    realLength: number,
    type: string,
    nodeLabel: string
  ): void {
    const dimensionGroup = new Konva.Group({
      name: type,
      scaleY: -1,
    });

    const extLine = new Konva.Line({
      points: [nodeX, nodeY, markerX, markerY],
      stroke: '#dc2626',
      strokeWidth: this.config.lineWidth + 1,
      dash: [5, 5],
    });

    const markerCircle = new Konva.Circle({
      x: markerX,
      y: markerY,
      radius: 4,
      fill: '#dc2626',
      stroke: '#ffffff',
      strokeWidth: 2,
    });

    const lengthInMM = (
      (realLength / ViewerConfig.COMMON.SCALE) *
      1000
    ).toFixed(0);
    const textOffset = 20;

    const dimensionText = this.createDimensionText(
      markerX + textOffset,
      markerY - textOffset,
      `${nodeLabel}: ${lengthInMM}mm`,
      0,
      '#dc2626'
    );

    dimensionGroup.add(extLine, markerCircle, dimensionText);
    this.dimensionGroup.add(dimensionGroup);
    this.selectedWallDimensions.push(dimensionGroup);
  }

  public clearSelectedWallDimensions(): void {
    this.selectedWallDimensions.forEach((dimension) => {
      dimension.destroy();
    });
    this.selectedWallDimensions = [];
  }

  public createRotatedLine(
    x: number,
    y: number,
    length: number,
    rotation: number,
    options: LineOptions = {}
  ): Konva.Line {
    const endX = x + length * Math.cos(rotation);
    const endY = y + length * Math.sin(rotation);

    return new Konva.Line({
      points: [x, y, endX, endY],
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      ...options,
    });
  }

  public createLineWithTransform(
    x: number,
    y: number,
    length: number,
    rotation: number,
    options: LineOptions = {}
  ): Konva.Group {
    const line = new Konva.Line({
      points: [0, 0, length, 0],
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      ...options,
    });

    const group = new Konva.Group({
      x: x,
      y: y,
      rotation: rotation,
    });

    group.add(line);
    return group;
  }

  public createLineWithRotationCenter(
    x: number,
    y: number,
    length: number,
    rotation: number,
    options: LineOptions = {}
  ): Konva.Line {
    return new Konva.Line({
      points: [0, 0, length, 0],
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      x: x,
      y: y,
      rotation: rotation,
      offsetX: 0,
      offsetY: 0,
      ...options,
    });
  }

  public createLineFromPointsWithRotation(
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    rotation: number = 0,
    options: LineOptions = {}
  ): Konva.Line {
    const dx = endX - startX;
    const dy = endY - startY;
    const length = Math.sqrt(dx * dx + dy * dy);
    const currentRotation = (Math.atan2(dy, dx) * 180) / Math.PI;

    return new Konva.Line({
      points: [0, 0, length, 0],
      stroke: options.stroke || this.config.lineColor,
      strokeWidth: options.strokeWidth || this.config.lineWidth,
      dash: options.dash || [],
      x: startX,
      y: startY,
      rotation: currentRotation + rotation,
      offsetX: 0,
      offsetY: 0,
      ...options,
    });
  }

  public renderOuterWallDimensions(): void {
    const outerWalls = this.dataManager.getState('outerWalls') as OuterWalls;

    if (!this.wallGroup) return;

    const bbox = this.wallGroup.getClientRect();
    const transform = this.wallGroup.getAbsoluteTransform().copy().invert();

    const topLeft = transform.point({ x: bbox.x, y: bbox.y });
    const topRight = transform.point({ x: bbox.x + bbox.width, y: bbox.y });
    const bottomLeft = transform.point({ x: bbox.x, y: bbox.y + bbox.height });
    const bottomRight = transform.point({
      x: bbox.x + bbox.width,
      y: bbox.y + bbox.height,
    });

    const axisConfigs: AxisConfig[] = [
      {
        type: 'maxX',
        walls: outerWalls.maxX,
        referenceX: bottomRight.x,
        sortAxis: 'y',
        distanceAxis: 'y',
        offsetX:
          this.config.globalOffsetDistance -
          this.config.globalSubOffsetDistance,
        offsetY: 0,
        extensionDirection: 'horizontal',
      },
      {
        type: 'minX',
        walls: outerWalls.minX,
        referenceX: bottomLeft.x,
        sortAxis: 'y',
        distanceAxis: 'y',
        offsetX: -(
          this.config.globalOffsetDistance - this.config.globalSubOffsetDistance
        ),
        offsetY: 0,
        extensionDirection: 'horizontal',
      },
      {
        type: 'maxY',
        walls: outerWalls.maxY,
        referenceY: topRight.y,
        sortAxis: 'x',
        distanceAxis: 'x',
        offsetX: 0,
        offsetY:
          this.config.globalOffsetDistance -
          this.config.globalSubOffsetDistance,
        extensionDirection: 'vertical',
      },
      {
        type: 'minY',
        walls: outerWalls.minY,
        referenceY: bottomRight.y,
        sortAxis: 'x',
        distanceAxis: 'x',
        offsetX: 0,
        offsetY: -(
          this.config.globalOffsetDistance - this.config.globalSubOffsetDistance
        ),
        extensionDirection: 'vertical',
      },
    ];

    axisConfigs.forEach((config) => {
      this.renderAxisDimensions(
        config,
        topLeft,
        topRight,
        bottomLeft,
        bottomRight
      );
    });
  }

  public renderAxisDimensions(
    config: AxisConfig,
    topLeft: Point,
    topRight: Point,
    bottomLeft: Point,
    bottomRight: Point
  ): void {
    const subDimensionList: DimensionData[] = [];

    config.walls.forEach((wall) => {
      const { startNode, endNode } = this.getWallNodes(wall?.wallId);
      if (!startNode || !endNode) return;

      const dimensionData = this.createDimensionData(
        startNode,
        endNode,
        config
      );
      subDimensionList.push(...dimensionData);
    });

    subDimensionList.sort((a, b) => a[config.sortAxis] - b[config.sortAxis]);
    this.createDimensionLinesForAxis(subDimensionList, config);
    this.createGlobalDimensionLine();
  }

  public createDimensionData(
    startNode: WallNode,
    endNode: WallNode,
    config: AxisConfig
  ): DimensionData[] {
    const getReferencePoint = (node: WallNode): DimensionData => {
      if (config.type === 'maxX' || config.type === 'minX') {
        return {
          node: node,
          x: config.referenceX!,
          y: node.y,
        };
      } else {
        return {
          node: node,
          x: node.x,
          y: config.referenceY!,
        };
      }
    };

    return [getReferencePoint(startNode), getReferencePoint(endNode)];
  }

  public createDimensionLinesForAxis(
    subDimensionList: DimensionData[],
    config: AxisConfig
  ): void {
    for (let i = 0; i < subDimensionList.length - 1; i++) {
      const current = subDimensionList[i];
      const next = subDimensionList[i + 1];

      const distance = Math.abs(
        current[config.distanceAxis] - next[config.distanceAxis]
      );

      if (distance < 10) {
        continue;
      }

      const dimensionGroup = this.createDimensionGroup(
        current,
        next,
        config,
        distance
      );
      this.dimensionGroup.add(dimensionGroup);
    }
  }

  public createDimensionGroup(
    current: DimensionData,
    next: DimensionData,
    config: AxisConfig,
    distance: number
  ): Konva.Group {
    const dimensionGroup = new Konva.Group({
      name: `globalDimension-${config.type}-${current.node?.id || 'unknown'}-${next.node?.id || 'unknown'}`,
      scaleY: -1,
    });

    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    };

    const lineStart = {
      x: current.x + config.offsetX,
      y: current.y + config.offsetY,
    };
    const lineEnd = {
      x: next.x + config.offsetX,
      y: next.y + config.offsetY,
    };

    const centerX = (lineStart.x + lineEnd.x) / 2;
    const centerY = (lineStart.y + lineEnd.y) / 2;
    const dx = lineEnd.x - lineStart.x;
    const dy = lineEnd.y - lineStart.y;

    const mainLine = new Konva.Line({
      points: [lineStart.x, lineStart.y, lineEnd.x, lineEnd.y],
      ...lineConfig,
    });

    const extStartLine = this.createExtensionLine(
      lineStart,
      current,
      config,
      'start',
      lineConfig
    );
    const extEndLine = this.createExtensionLine(
      lineEnd,
      next,
      config,
      'end',
      lineConfig
    );

    const lengthInMeters = (distance / ViewerConfig.COMMON.SCALE).toFixed(2);

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      Math.atan2(dy, dx)
    );

    dimensionGroup.add(mainLine, dimensionText, extStartLine, extEndLine);
    return dimensionGroup;
  }

  public createExtensionLine(
    linePoint: Point,
    wallPoint: DimensionData,
    config: AxisConfig,
    position: string,
    lineConfig: any
  ): Konva.Line {
    if (config.extensionDirection === 'horizontal') {
      const offset = config.type === 'maxX' ? -10 : 10;
      return new Konva.Line({
        points: [
          linePoint.x + offset,
          wallPoint.y,
          linePoint.x - offset,
          linePoint.y,
        ],
        ...lineConfig,
      });
    } else {
      const offset = config.type === 'maxY' ? 10 : -10;
      return new Konva.Line({
        points: [
          wallPoint.x,
          linePoint.y + offset,
          linePoint.x,
          linePoint.y - offset,
        ],
        ...lineConfig,
      });
    }
  }

  public createGlobalDimensionLine(): void {
    const maxX = this.getMinMaxXY('maxX');
    const minX = this.getMinMaxXY('minX');
    const maxY = this.getMinMaxXY('maxY');
    const minY = this.getMinMaxXY('minY');

    if (maxX === null || minX === null || maxY === null || minY === null)
      return;

    const dimensionGlobalGroup = new Konva.Group({
      name: 'dimensionGlobalGroup',
      scaleY: -1,
    });

    const globalConfigs: GlobalDimensionConfig[] = [
      {
        type: 'maxX',
        startPoint: { x: maxX + this.config.globalOffsetDistance, y: maxY },
        endPoint: { x: maxX + this.config.globalOffsetDistance, y: minY },
        length: Math.abs(maxX - minX),
        textRotation: Math.PI / 2,
        extensionDirection: 'horizontal',
      },
      {
        type: 'minX',
        startPoint: { x: minX - this.config.globalOffsetDistance, y: minY },
        endPoint: { x: minX - this.config.globalOffsetDistance, y: maxY },
        length: Math.abs(minX - maxX),
        textRotation: Math.PI / 2,
        extensionDirection: 'horizontal',
      },
      {
        type: 'maxY',
        startPoint: { x: maxX, y: maxY + this.config.globalOffsetDistance },
        endPoint: { x: minX, y: maxY + this.config.globalOffsetDistance },
        length: Math.abs(maxY - minY),
        textRotation: 0,
        extensionDirection: 'vertical',
      },
      {
        type: 'minY',
        startPoint: { x: maxX, y: minY - this.config.globalOffsetDistance },
        endPoint: { x: minX, y: minY - this.config.globalOffsetDistance },
        length: Math.abs(minY - maxY),
        textRotation: 0,
        extensionDirection: 'vertical',
      },
    ];

    globalConfigs.forEach((config) => {
      const dimensionLine = this.createGlobalDimensionLineForSide(config);
      dimensionGlobalGroup.add(dimensionLine);
    });

    this.dimensionGroup.add(dimensionGlobalGroup);
  }

  public createGlobalDimensionLineForSide(
    config: GlobalDimensionConfig
  ): Konva.Group {
    const sideGroup = new Konva.Group({
      name: `globalDimension-${config.type}`,
    });

    const lineConfig = {
      stroke: this.config.lineColor,
      strokeWidth: this.config.lineWidth,
    };

    const centerX = (config.startPoint.x + config.endPoint.x) / 2;
    const centerY = (config.startPoint.y + config.endPoint.y) / 2;

    const mainLine = new Konva.Line({
      points: [
        config.startPoint.x,
        config.startPoint.y,
        config.endPoint.x,
        config.endPoint.y,
      ],
      ...lineConfig,
    });

    const extStartLine = this.createExtensionLine(
      config.startPoint,
      {
        node: { id: '', x: config.startPoint.x, y: config.startPoint.y },
        x: config.startPoint.x,
        y: config.startPoint.y,
      },
      {
        type: config.type,
        extensionDirection: config.extensionDirection,
      } as AxisConfig,
      'start',
      lineConfig
    );

    const extEndLine = this.createExtensionLine(
      config.endPoint,
      {
        node: { id: '', x: config.endPoint.x, y: config.endPoint.y },
        x: config.endPoint.x,
        y: config.endPoint.y,
      },
      {
        type: config.type,
        extensionDirection: config.extensionDirection,
      } as AxisConfig,
      'end',
      lineConfig
    );

    const lengthInMeters = (config.length / ViewerConfig.COMMON.SCALE).toFixed(
      2
    );

    const dimensionText = this.createDimensionText(
      centerX,
      centerY,
      `${lengthInMeters}m`,
      config.textRotation
    );

    sideGroup.add(mainLine, dimensionText, extStartLine, extEndLine);
    return sideGroup;
  }

  public getMinMaxXY(type: 'maxX' | 'minX' | 'maxY' | 'minY'): number | null {
    const outerWalls = this.dataManager.getState('outerWalls') as OuterWalls;
    if (
      !outerWalls ||
      !Array.isArray(outerWalls[type]) ||
      outerWalls[type].length === 0
    ) {
      return null;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const wall of outerWalls[type]) {
      const [x, y] = wall.points();
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }

    switch (type) {
      case 'maxX':
        return maxX === -Infinity ? null : maxX;
      case 'minX':
        return minX === Infinity ? null : minX;
      case 'maxY':
        return maxY === -Infinity ? null : maxY;
      case 'minY':
        return minY === Infinity ? null : minY;
      default:
        return null;
    }
  }

  public getWallNodes(wallId: string): {
    startNode: WallNode | null;
    endNode: WallNode | null;
  } {
    const edge = this.wallRenderer.edges.get(wallId) as WallEdge;
    if (!edge) {
      console.warn(`Wall với ID ${wallId} không tồn tại`);
      return { startNode: null, endNode: null };
    }

    const startNode = this.wallRenderer.nodes.get(edge.startNode) as WallNode;
    const endNode = this.wallRenderer.nodes.get(edge.endNode) as WallNode;
    return { startNode, endNode };
  }
  public getDebugInfo(): object {
    return {
      isVisible: this.isVisible,
      dimensionGroupVisible: this.dimensionGroup.visible(),
      dimensionLinesCount: this.dimensionLines.length,
      globalDimensionsCount: this.globalDimensions.length,
      selectedWallDimensionsCount: this.selectedWallDimensions.length,
      dimensionGroupChildrenCount: this.dimensionGroup.children.length,
    };
  }
  public reset(): void {
    this.isVisible = false;
    this.clearDimensions();
    this.dimensionGroup.visible(false);
    this.stage.batchDraw();
  }
}
