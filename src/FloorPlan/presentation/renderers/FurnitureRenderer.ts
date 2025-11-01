import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import {
  createBimGroup,
  createPillarGroup,
  createWallGroup,
  createGroup,
} from '../drawing/DrawingHelper';

interface StairData {
  id?: string;
  identifier: string;
  name: string;
  type: string;
  width?: number;
  height?: number;
  x: number;
  y: number;
  transform?: number[];
}

interface FurnitureData {
  id?: string;
  identifier: string;
  name: string;
  type: string;
  width?: number;
  height?: number;
  size?: number;
  x: number;
  y: number;
  transform?: number[];
  [key: string]: any;
}

export class FurnitureRenderer {
  private konvaGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;
  private stairs: StairData[] = [];
  private furniture: FurnitureData[] = []; // All furniture including stairs, bims, pillars
  private defaultImagePath: string | null = null;

  constructor(
    group: Konva.Group,
    eventBus: EventBus,
    scale: number,
    imagePath?: string
  ) {
    this.konvaGroup = group;
    this.eventBus = eventBus;
    this.scale = scale;
    this.defaultImagePath = imagePath || null;
  }

  /**
   * Update stair data
   */
  updateStairs(stairs: StairData[]): void {
    this.stairs = stairs;
  }

  /**
   * Update all furniture data (stairs, bims, pillars)
   */
  updateFurniture(furniture: FurnitureData[]): void {
    this.furniture = furniture;
  }

  /**
   * Render all stairs
   */
  drawStairs(): void {
    // console.log('🪜 [DRAWSTAIRS START]')
    // console.log('  konvaGroup name:', this.konvaGroup.name())
    // console.log('  konvaGroup ID:', this.konvaGroup.id())
    // console.log('  konvaGroup children BEFORE clear:', this.konvaGroup.children.length)

    // Clear existing stairs
    const existingStairs = this.konvaGroup.find('.stair-group');
    existingStairs.forEach((node) => node.destroy());

    // console.log('  konvaGroup children AFTER clear:', this.konvaGroup.children.length)

    this.stairs.forEach((stair) => {
      // Get image path from stair data or use default
      const imagePath = (stair as any).imagePath || this.defaultImagePath;

      // console.log('🪜 [STAIR RENDER] Rendering stair:', {
      //   originalX: stair.x,
      //   originalY: stair.y,
      //   id: stair.identifier,
      //   imagePath,
      //   scale: this.scale
      // })

      // Use createGroup from DrawingHelper
      const stairGroup = createGroup({
        x: stair.x || 0,
        y: stair.y || 0,
        type: 'stair',
        imagePath,
        scale: this.scale,
        identifier: stair.identifier,
        width: 0, // Not used for stair
        height: 0, // Not used for stair
      });

      // Add click handler to stairGroup
      setTimeout(() => {
        stairGroup.on('click', (e) => {
          e.evt.stopPropagation();
          // Emit selection event
          this.eventBus.emit('stair-selected', stair.identifier);
        });
      }, 100);

      // Add drag handler to group
      stairGroup.on('dragend', () => {
        const newX = stairGroup.x();
        const newY = stairGroup.y();

        // Emit drag end event
        this.eventBus.emit('stair-dragged', {
          id: stair.identifier,
          x: newX,
          y: newY,
        });
      });

      this.konvaGroup.add(stairGroup);

      // console.log('🪜 [AFTER ADD STAIR GROUP]')
      // console.log('  konvaGroup:', this.konvaGroup)
      // console.log('  konvaGroup children:', this.konvaGroup.children)
      // console.log('  konvaGroup after add:', this.konvaGroup.children.length, 'children')
      // console.log('  konvaGroup._children (internal):', (this.konvaGroup as any)._children?.length)
      //   console.log('🪜 konvaGroup layer:', this.konvaGroup.getLayer())
      //   console.log('🪜 konvaGroup visible:', this.konvaGroup.visible())
      //   console.log('🪜 stairGroup visible:', stairGroup.visible())
      //   console.log('🪜 stairGroup x:', stairGroup.x(), 'y:', stairGroup.y())
      //   console.log('🪜 backgroundRect width:', backgroundRect.width(), 'height:', backgroundRect.height())
      //   console.log('🪜 backgroundRect visible:', backgroundRect.visible())
    });

    // Batch draw for performance (only once at the end)
    this.konvaGroup.getLayer()?.batchDraw();

    // Log Stage and Group AFTER rendering stairs
    // console.log('🪜 [DRAWSTAIRS END]')
    // console.log('  konvaGroup children:', this.konvaGroup.children)
    // console.log('  konvaGroup.find(".stair-group"):', this.konvaGroup.find('.stair-group').length)
  }

  /**
   * Draw all furniture (stairs, bims, pillars)
   */
  drawAll(): void {
    console.log(
      '🛋️ [DRAWALL] furniture count:',
      this.furniture.length,
      'items:',
      this.furniture.map((f) => ({ type: f.type, id: f.identifier }))
    );

    // Clear existing furniture
    const existingBims = this.konvaGroup.find('.bim-group');
    const existingPillars = this.konvaGroup.find('.pillar-group');
    const existingWalls = this.konvaGroup.find('.wall-group');
    existingBims.forEach((node) => node.destroy());
    existingPillars.forEach((node) => node.destroy());
    existingWalls.forEach((node) => node.destroy());

    // Separate stairs from other furniture for drawStairs()
    const stairs = this.furniture.filter(
      (item) => item.type === 'stair'
    ) as StairData[];
    // console.log('🪜 [DRAWALL] stairs filtered:', stairs.length)
    this.stairs = stairs;
    this.drawStairs();

    // Draw BIMs, Pillars, and Walls
    this.furniture.forEach((item) => {
      if (item.type === 'bim') {
        this.drawBim(item);
      } else if (item.type === 'pillar') {
        this.drawPillar(item);
      } else if (item.type === 'wall') {
        console.log('🧱 [WALL RENDER] Calling drawWall for item:', item);
        this.drawWall(item);
      }
    });

    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Draw a single BIM
   */
  private drawBim(bim: FurnitureData): void {
    const bimGroup = createBimGroup({
      x: bim.x || 0,
      y: bim.y || 0,
      width: bim.width || 200,
      height: bim.height || 40,
      scale: this.scale,
    });

    bimGroup.setAttrs({
      id: bim.identifier || bim.id,
      listening: true,
      draggable: true,
    });

    // Add event handlers
    bimGroup.on('click', (e) => {
      e.evt.stopPropagation();
      this.eventBus.emit('bim-selected', bim.identifier || bim.id);
    });

    bimGroup.on('dragend', () => {
      const newX = bimGroup.x() * 100;
      const newY = -bimGroup.y() * 100;
      this.eventBus.emit('bim-dragged', {
        id: bim.identifier || bim.id,
        x: newX,
        y: newY,
      });
    });

    this.konvaGroup.add(bimGroup);
  }

  /**
   * Draw a single Pillar
   */
  private drawPillar(pillar: FurnitureData): void {
    const pillarGroup = createPillarGroup({
      x: pillar.x || 0,
      y: pillar.y || 0,
      size: pillar.size || 50,
      scale: this.scale,
    });

    pillarGroup.setAttrs({
      id: pillar.identifier || pillar.id,
      listening: true,
      draggable: true,
    });

    // Add event handlers
    pillarGroup.on('click', (e) => {
      e.evt.stopPropagation();
      this.eventBus.emit('pillar-selected', pillar.identifier || pillar.id);
    });

    pillarGroup.on('dragend', () => {
      const newX = pillarGroup.x() * 100;
      const newY = -pillarGroup.y() * 100;
      this.eventBus.emit('pillar-dragged', {
        id: pillar.identifier || pillar.id,
        x: newX,
        y: newY,
      });
    });

    this.konvaGroup.add(pillarGroup);
  }

  /**
   * Draw a single Wall
   */
  private drawWall(wall: FurnitureData): void {
    console.log('🧱 [WALL RENDER] drawWall called with wall data:', wall);

    // Extract width and thickness from dimensions or use defaults
    const width = wall.width || 400;
    const thickness = wall.height || 10; // Using height as thickness

    console.log('🧱 [WALL RENDER] Creating wall group with:', {
      x: wall.x || 0,
      y: wall.y || 0,
      width,
      thickness,
      scale: this.scale,
    });

    const wallGroup = createWallGroup({
      x: wall.x || 0,
      y: wall.y || 0,
      width,
      thickness,
      scale: this.scale,
    });

    console.log(
      '🧱 [WALL RENDER] Wall group created:',
      wallGroup.getClassName(),
      wallGroup.id()
    );

    wallGroup.setAttrs({
      id: wall.identifier || wall.id,
      listening: true,
      draggable: true,
    });

    // Add event handlers
    wallGroup.on('click', (e) => {
      e.evt.stopPropagation();
      this.eventBus.emit('wall-selected', wall.identifier || wall.id);
    });

    wallGroup.on('dragend', () => {
      const newX = wallGroup.x() * 100;
      const newY = -wallGroup.y() * 100;
      this.eventBus.emit('wall-dragged', {
        id: wall.identifier || wall.id,
        x: newX,
        y: newY,
      });
    });

    this.konvaGroup.add(wallGroup);
    console.log(
      '🧱 [WALL RENDER] Wall group added to konvaGroup. Children count:',
      this.konvaGroup.children.length
    );
  }

  /**
   * Get stair group
   */
  getGroup(): Konva.Group {
    return this.konvaGroup;
  }

  /**
   * Set image path for stairs
   */
  public setImagePath(path: string): void {
    this.defaultImagePath = path;
  }

  /**
   * Get image path
   */
  public getImagePath(): string | null {
    return this.defaultImagePath;
  }
}
