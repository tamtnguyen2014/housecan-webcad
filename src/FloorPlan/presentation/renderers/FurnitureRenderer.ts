import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { EventBus } from '../../core/EventBus';
import { createGroup, createDoorGroup } from '../drawing/DrawingHelper';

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
  private furniture: FurnitureData[] = []; // All furniture including stairs, bims, pillars
  private defaultImagePath: string | null = null;
  private transformer: Konva.Transformer | null = null;
  private selectedId: string | null = null;
  // Note: Using single selectedId (not Set) because furniture doesn't need multi-select yet
  // OpeningRenderer uses Set for multi-select support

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

    // Listen for stair image loaded event to update transformer if stair is selected
    this.setupStairImageLoadListener();
  }

  private setupStairImageLoadListener(): void {
    const layer = this.konvaGroup.getLayer();
    if (!layer) return;

    const stage = layer.getStage();
    if (!stage || !stage.content) return;

    // Listen for custom event when stair image loads
    const handleStairImageLoaded = (e: Event) => {
      const customEvent = e as CustomEvent;
      const { identifier } = customEvent.detail;

      // If this stair is currently selected, update transformer to correct size
      if (this.selectedId === identifier) {
        // Small delay to ensure group is updated
        setTimeout(() => {
          this.updateTransformer(this.selectedId);
        }, 10);
      }
    };

    stage.content.addEventListener(
      'stair-image-loaded',
      handleStairImageLoaded
    );
  }

  /**
   * Update all furniture data (stairs, bims, pillars)
   */
  updateFurniture(furniture: FurnitureData[]): void {
    this.furniture = furniture;
  }
  /**
   * Draw all furniture (stairs, bims, pillars)
   */
  drawAll(): void {
    // console.log('🛋️ [DRAWALL] furniture count:', this.furniture.length, 'items:', this.furniture.map(f => ({ type: f.type, id: f.identifier })))

    // Clear transformer before clearing furniture (will be recreated if selected)
    this.destroyTransformer();

    // Clear existing furniture
    const existingBims = this.konvaGroup.find('.bim-group');
    const existingPillars = this.konvaGroup.find('.pillar-group');
    const existingStairs = this.konvaGroup.find('.stair-group');
    const existingWalls = this.konvaGroup.find('.wall-group');
    // Door groups have name like "door_western_single_hinged-group", so find all groups with name containing "door" and ending with "-group"
    const existingDoors = this.konvaGroup.find((node: Konva.Node) => {
      const name = node.name();
      return name && name.includes('door') && name.endsWith('-group');
    });
    existingBims.forEach((node) => node.destroy());
    existingPillars.forEach((node) => node.destroy());
    existingStairs.forEach((node) => node.destroy());
    existingWalls.forEach((node) => node.destroy());
    existingDoors.forEach((node: Konva.Node) => node.destroy());

    // Draw all furniture (stairs, bims, pillars, walls, doors)
    this.furniture.forEach((item) => {
      // Use unified function for all furniture types
      this.drawFurnitureItem(item);
    });
    console.log('🛋️ [DRAWALL] konvaGroup:', this.konvaGroup);

    // Recreate transformer if furniture was selected before redraw
    if (this.selectedId) {
      const selectedGroup = this.konvaGroup.findOne(
        `#${this.selectedId}`
      ) as Konva.Group;
      const isStair = selectedGroup?.name() === 'stair-group';

      if (isStair) {
        // For stairs: delay transformer recreation to allow image to load first
        // Check if image has already loaded (no temp rect)
        const hasTempRect = selectedGroup?.findOne('.stair-rect-temp');
        if (hasTempRect) {
          // Image not loaded yet, wait for it to load (will be handled by event listener)
          // Also set a timeout as fallback
          const currentSelectedId = this.selectedId;
          setTimeout(() => {
            if (this.selectedId === currentSelectedId) {
              // Still selected
              this.updateTransformer(this.selectedId);
            }
          }, 200);
        } else {
          // Image already loaded, recreate transformer immediately
          this.updateTransformer(this.selectedId);
        }
      } else {
        // For other furniture: recreate transformer immediately
        this.updateTransformer(this.selectedId);
      }
    }

    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Draw a single furniture item (stair, bim, pillar, wall)
   * Determines which group to create based on furnitureData.type
   */
  private drawFurnitureItem(furnitureData: FurnitureData | StairData): void {
    const itemId = furnitureData.identifier || furnitureData.id;
    const itemType = furnitureData.type;

    // Create group based on type
    let group: Konva.Group;

    switch (itemType) {
      case 'stair': {
        const stairData = furnitureData as StairData;
        const imagePath = (stairData as any).imagePath || this.defaultImagePath;
        group = createGroup({
          x: stairData.x || 0,
          y: stairData.y || 0,
          type: 'stair',
          imagePath,
          scale: this.scale,
          identifier: stairData.identifier,
          width: 0, // Not used for stair
          height: 0, // Not used for stair
        });
        break;
      }

      case 'bim': {
        group = createGroup({
          x: furnitureData.x || 0,
          y: furnitureData.y || 0,
          type: 'bim',
          width: furnitureData.width || 200,
          height: furnitureData.height || 40,
          scale: this.scale,
        });
        break;
      }

      case 'pillar': {
        const pillarData = furnitureData as FurnitureData;
        const size = pillarData.size || 50;
        group = createGroup({
          x: pillarData.x || 0,
          y: pillarData.y || 0,
          type: 'pillar',
          size,
          width: size, // For createGroup compatibility
          height: size, // For createGroup compatibility
          scale: this.scale,
        });
        break;
      }

      case 'wall': {
        const width = furnitureData.width || 400;
        const thickness = furnitureData.height || 10; // Using height as thickness
        group = createGroup({
          x: furnitureData.x || 0,
          y: furnitureData.y || 0,
          type: 'wall',
          width,
          thickness,
          height: thickness, // For createGroup compatibility
          scale: this.scale,
        });
        break;
      }

      case 'door': {
        const doorData = furnitureData as FurnitureData;
        const width = doorData.width || 50;
        const height = doorData.height || 10;
        const doorType =
          (doorData as any).doorType || 'door_western_single_hinged';
        group = createDoorGroup({
          x: doorData.x || 0,
          y: doorData.y || 0,
          width,
          height,
          type: doorType,
          scale: this.scale,
        });
        break;
      }

      default:
        console.warn(`Unknown furniture type: ${itemType}`);
        return;
    }

    // Set common attributes - same as room (no dragDistance, use Konva default ~3px)
    group.setAttrs({
      id: itemId,
      listening: true,
      draggable: true,
    });

    // Add event listeners to group - same pattern as OpeningRenderer
    group.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
      this.handleClick(e, furnitureData)
    );
    group.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragStart(e, furnitureData)
    );
    group.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragMove(e)
    );
    group.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.handleDragEnd(e, furnitureData)
    );
    group.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
      this.handleContextMenu(e, furnitureData)
    );

    this.konvaGroup.add(group);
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

  /**
   * Update transformer - add selection box when furniture is selected
   * Similar to room transformer logic
   * For doors: only show bottom-left and bottom-right anchors
   */
  private updateTransformer(furnitureId: string | null): void {
    this.destroyTransformer();

    if (furnitureId) {
      this.selectedId = furnitureId;
      const furnitureGroup = this.konvaGroup.findOne(
        `#${furnitureId}`
      ) as Konva.Group;

      if (furnitureGroup) {
        // Check if this is a door by checking the group name
        const groupName = furnitureGroup.name() || '';
        const isDoor =
          groupName.includes('door') && groupName.endsWith('-group');

        // Configure transformer based on furniture type
        const transformerConfig: any = {
          nodes: [furnitureGroup],
          keepRatio: false,
          borderDash: [3, 3],
          rotateEnabled: false,
          centeredScaling: false,
        };

        // For doors: only enable bottom-left and bottom-right anchors
        if (isDoor) {
          transformerConfig.enabledAnchors = ['bottom-left', 'bottom-right'];
        }

        this.transformer = new Konva.Transformer(transformerConfig);

        this.konvaGroup.getLayer()?.add(this.transformer);
        this.konvaGroup.getLayer()?.batchDraw();
      }
    } else {
      this.selectedId = null;
    }
  }

  /**
   * Destroy transformer
   */
  private destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  /**
   * Clear selection - called when furniture is deselected
   * Emit event to notify page.tsx to clear state (similar to RoomRenderer)
   */
  public clearSelection(): void {
    this.selectedId = null;
    this.updateTransformer(null);
    // Emit event to notify that furniture selection is cleared (for page.tsx to update state)
    this.eventBus.emit('furniture-selected', {
      id: null,
      type: null,
    });
  }

  /**
   * Disable furniture dragging - similar to RoomRenderer.disableRoomDragging()
   */
  public disableFurnitureDragging(): void {
    // Find all furniture groups (stair-group, bim-group, pillar-group, wall-group, door groups)
    const furnitureGroups = [
      ...this.konvaGroup.find('.stair-group'),
      ...this.konvaGroup.find('.bim-group'),
      ...this.konvaGroup.find('.pillar-group'),
      ...this.konvaGroup.find('.wall-group'),
      ...this.konvaGroup.find((node: Konva.Node) => {
        const name = node.name();
        return name && name.includes('door') && name.endsWith('-group');
      }),
    ];

    furnitureGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        group.draggable(false);
      }
    });
  }

  /**
   * Enable furniture dragging - similar to RoomRenderer.enableRoomDragging()
   */
  public enableFurnitureDragging(): void {
    // Find all furniture groups (stair-group, bim-group, pillar-group, wall-group, door groups)
    const furnitureGroups = [
      ...this.konvaGroup.find('.stair-group'),
      ...this.konvaGroup.find('.bim-group'),
      ...this.konvaGroup.find('.pillar-group'),
      ...this.konvaGroup.find('.wall-group'),
      ...this.konvaGroup.find((node: Konva.Node) => {
        const name = node.name();
        return name && name.includes('door') && name.endsWith('-group');
      }),
    ];

    furnitureGroups.forEach((group) => {
      if (group instanceof Konva.Group) {
        group.draggable(true);
      }
    });
  }

  /**
   * Handle click event - simple logic: always select and emit event
   */
  private handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    furnitureData: FurnitureData | StairData
  ): void {
    e.cancelBubble = true;
    e.evt.stopPropagation();

    const itemId = furnitureData.identifier || furnitureData.id;
    const itemType = furnitureData.type;

    // Update transformer when furniture is selected
    if (itemId) {
      this.updateTransformer(itemId);
    }

    // Emit unified furniture-selected event with type in payload
    this.eventBus.emit('furniture-selected', {
      id: itemId,
      type: itemType,
    });
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Handle drag start event - similar to OpeningRenderer
   */
  private handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData | StairData
  ): void {
    // e.cancelBubble = true
    // Note: Room also checks if item is selected and selects it if not
    // But furniture selection is handled by page.tsx, so we just cancel bubble
  }

  /**
   * Handle drag move event - similar to OpeningRenderer
   */
  private handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    // Can add logic here if needed (e.g., sync multiple selected items like Room)
  }

  /**
   * Handle drag end event - similar to OpeningRenderer
   */
  private handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    furnitureData: FurnitureData | StairData
  ): void {
    // e.cancelBubble = true

    const group = e.target as Konva.Group;
    const itemId = furnitureData.identifier || furnitureData.id;
    const finalPos = group.position();

    // Calculate delta - same as room logic (from finalPos, not relative to initial)
    const delta = {
      x: finalPos.x,
      y: -finalPos.y,
    };

    // Only emit if drag actually occurred (same check as room)
    if (delta.x === 0 && delta.y === 0) {
      return; // No drag occurred, just a click
    }

    // Convert to model coordinates (same as room)
    const newX = finalPos.x * 100;
    const newY = -finalPos.y * 100;

    // Emit unified furniture-dragged event for all furniture types
    this.eventBus.emit('furniture-dragged', {
      id: itemId,
      x: newX,
      y: newY,
    });
  }

  /**
   * Handle context menu event - similar to OpeningRenderer
   */
  private handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    furnitureData: FurnitureData | StairData
  ): void {
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const itemId = furnitureData.identifier || furnitureData.id;
    const itemType = furnitureData.type;

    this.eventBus.emit('furniture-context-menu', {
      id: itemId,
      type: itemType,
      furnitureData: furnitureData,
      top: mousePos.y,
      left: mousePos.x,
    });
  }
}
