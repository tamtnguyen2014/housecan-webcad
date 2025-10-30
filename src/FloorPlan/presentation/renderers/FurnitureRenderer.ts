import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';

interface StairData {
  id?: string;
  identifier: string;
  name: string;
  type: string;
  width: number;
  height: number;
  x: number;
  y: number;
  transform?: number[];
}

export class FurnitureRenderer {
  private konvaGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;
  private stairs: StairData[] = [];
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
      // Create group for stair (contains both image and rect)
      // Convert position like OpeningRenderer
      const stairX = (stair.x || 0) / 100;
      const stairY = -(stair.y || 0) / 100;

      console.log('🪜 [STAIR RENDER] Converting stair position:', {
        originalX: stair.x,
        originalY: stair.y,
        convertedX: stairX,
        convertedY: stairY,
        id: stair.identifier,
      });

      const stairGroup = new Konva.Group({
        x: stairX,
        y: stairY,
        listening: true,
        draggable: true,
        name: 'stair-group',
        id: stair.identifier,
      });

      //   console.log('🪜 FurnitureRenderer: Created stairGroup at position:', stair.x, stair.y)

      // Get image path from stair data or use default
      const imagePath = (stair as any).imagePath || this.defaultImagePath;

      // Load image first to get actual dimensions
      if (imagePath) {
        const img = new Image();
        img.onload = () => {
          // Get actual image dimensions in pixels
          const imgWidth = img.width;
          const imgHeight = img.height;

          // Convert pixels to meters (floorPlanGroup scale is 100)
          const rectWidth = imgWidth / 200;
          const rectHeight = imgHeight / 200;

          console.log('🪜 Image dimensions:', {
            imgWidth,
            imgHeight,
            rectWidth,
            rectHeight,
          });

          // Create background rect with image dimensions
          const backgroundRect = new Konva.Rect({
            x: 0,
            y: 0,
            width: rectWidth,
            height: rectHeight,
            fill: undefined, // Transparent background
            stroke: '#dc2626', // Red border
            strokeWidth: 0.1, // Border width
            listening: false,
            name: 'stair-rect',
            id: `stair-rect-${stair.identifier}`,
          });

          // Create image with actual dimensions
          const stairImage = new Konva.Image({
            x: 0,
            y: 0,
            width: rectWidth,
            height: rectHeight,
            image: img,
          });

          stairGroup.add(backgroundRect);
          stairGroup.add(stairImage);

          this.konvaGroup.getLayer()?.batchDraw();
        };
        img.onerror = () => {
          console.warn('❌ [IMAGE] Failed to load stair image:', imagePath);
        };
        img.src = imagePath;
      } else {
        // Add text as fallback when no image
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
          name: 'stair-text',
        });
        stairGroup.add(stairText);
      }

      // Add click handler to stairGroup only after elements are added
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

      // Background rect and image are already added in the onload callback

      // console.log('🪜 [BEFORE ADD STAIR GROUP TO KONVAGROUP]')
      // console.log('  konvaGroup before add:', this.konvaGroup.children.length, 'children')
      // console.log('  stairGroup children:', stairGroup.children.length)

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
