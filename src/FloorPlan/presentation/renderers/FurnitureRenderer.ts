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

    // [ADD] (lý do thay đổi: thêm khả năng bring to front và send to back cho stair như door)
    // Listen to context menu actions for stairs
    this.eventBus.on('stair-bring-to-front', (payload: { stairId: string }) => {
      this._handleStairZOrderChange(payload.stairId, 'front');
    });

    this.eventBus.on('stair-send-to-back', (payload: { stairId: string }) => {
      this._handleStairZOrderChange(payload.stairId, 'back');
    });

    // [ADD] (lý do thay đổi: thêm khả năng duplicate cho stair như door)
    // Chức năng: duplicate stair khi user chọn từ context menu
    this.eventBus.on('stair-duplicate', (payload: { stairId: string }) => {
      console.log('[FurnitureRenderer] stair-duplicate:', payload.stairId);
      const original = this.furniture.find(
        (s: any) => s.id === payload.stairId || s.identifier === payload.stairId
      );
      if (!original) return;

      const newId = `${payload.stairId}-copy-${Date.now()}`;
      const clone = {
        ...original,
        id: newId,
        identifier: newId,
        // Offset position for clones
        x: original.x + 20,
        y: original.y + 20,
      };

      this.furniture.push(clone);
      console.log('[FurnitureRenderer] duplicated stair created:', clone);

      // Re-render all furniture
      this.drawAll();

      // Flash highlight the new stair after rendering completes
      setTimeout(() => {
        const newGroup = this.konvaGroup.findOne(
          `#${clone.identifier}`
        ) as Konva.Group;
        if (newGroup) this._flashStairHighlight(newGroup, '#3b82f6');
      }, 100);
    });

    // [ADD] (lý do thay đổi: thêm khả năng duplicate cho equipment - BIM/Pillar/Wall)
    // Chức năng: duplicate equipment khi user chọn từ context menu
    this.eventBus.on(
      'equipment-duplicate',
      (payload: { equipmentId: string; equipmentType: string }) => {
        console.log(
          '[FurnitureRenderer] equipment-duplicate:',
          payload.equipmentId,
          payload.equipmentType
        );
        const original = this.furniture.find(
          (item: any) =>
            (item.id === payload.equipmentId ||
              item.identifier === payload.equipmentId) &&
            item.type === payload.equipmentType
        );
        if (!original) return;

        const newId = `${payload.equipmentId}-copy-${Date.now()}`;
        const clone = {
          ...original,
          id: newId,
          identifier: newId,
          // Offset position for clones
          x: (original.x || 0) + 20,
          y: (original.y || 0) + 20,
        };

        this.furniture.push(clone);
        console.log('[FurnitureRenderer] duplicated equipment created:', clone);

        // Emit event để page.tsx có thể thêm vào FloorPlan model
        this.eventBus.emit('equipment-duplicated', {
          equipmentId: newId,
          equipmentType: payload.equipmentType,
          clonedEquipment: clone,
        });

        // Re-render all furniture
        this.drawAll();

        // Flash highlight the new equipment after rendering completes
        setTimeout(() => {
          const newGroup = this.konvaGroup.findOne(
            `#${clone.identifier}`
          ) as Konva.Group;
          if (newGroup) this._flashStairHighlight(newGroup, '#3b82f6');
        }, 100);
      }
    );

    // [ADD] (lý do thay đổi: thêm khả năng bring to front cho equipment - BIM/Pillar/Wall)
    // Chức năng: đưa equipment lên trên cùng
    this.eventBus.on(
      'equipment-bring-to-front',
      (payload: { equipmentId: string; equipmentType: string }) => {
        this._handleEquipmentZOrderChange(payload.equipmentId, 'front');
      }
    );

    // [ADD] (lý do thay đổi: thêm khả năng send to back cho equipment - BIM/Pillar/Wall)
    // Chức năng: đưa equipment xuống dưới cùng
    this.eventBus.on(
      'equipment-send-to-back',
      (payload: { equipmentId: string; equipmentType: string }) => {
        this._handleEquipmentZOrderChange(payload.equipmentId, 'back');
      }
    );

    // [ADD] (lý do thay đổi: xử lý duplicate, bring to front, send to back cho door khi door được render qua FurnitureRenderer)
    // Listen to context menu actions for doors (rendered through FurnitureRenderer)
    this.eventBus.on(
      'opening-bring-to-front',
      (payload: { openingId: string }) => {
        this._handleDoorZOrderChange(payload.openingId, 'front');
      }
    );

    this.eventBus.on(
      'opening-send-to-back',
      (payload: { openingId: string }) => {
        this._handleDoorZOrderChange(payload.openingId, 'back');
      }
    );

    this.eventBus.on('opening-duplicate', (payload: { openingId: string }) => {
      console.log('[FurnitureRenderer] opening-duplicate:', payload.openingId);
      const original = this.furniture.find(
        (d: any) =>
          (d.id === payload.openingId || d.identifier === payload.openingId) &&
          d.type === 'door'
      );
      if (!original) return;

      // Get current door group to get latest width from Konva
      const doorGroup = this.konvaGroup.findOne(
        `#${payload.openingId}`
      ) as Konva.Group;
      let currentWidth = original.width;
      let currentHeight = original.height;

      // If door group exists, get actual width from the rect element
      if (doorGroup) {
        const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;
        if (rect) {
          // Get width from rect (in local coordinates)
          currentWidth = rect.width();
          currentHeight = rect.height();

          // Also check if there are updated dimensions in the original data
          // (in case resize happened but Konva hasn't been updated yet)
          if (original.width && original.width !== currentWidth) {
            currentWidth = original.width;
          }
          if (original.height && original.height !== currentHeight) {
            currentHeight = original.height;
          }
        }
      }

      const newId = `${payload.openingId}-copy-${Date.now()}`;
      const clone = {
        ...original,
        id: newId,
        identifier: newId,
        width: currentWidth, // Use current width from Konva or data
        height: currentHeight, // Use current height from Konva or data
        // Update dimensions array if it exists
        ...(original.dimensions && {
          dimensions: [
            currentWidth,
            original.dimensions[1] || original.height || 10,
            currentHeight,
          ],
        }),
        // Update raw dimensions if they exist
        ...(original._rawDimensions && {
          _rawDimensions: {
            ...original._rawDimensions,
            d1: currentWidth,
          },
        }),
        // Offset position for clones
        x: (original.x || 0) + 20,
        y: (original.y || 0) + 20,
      };

      this.furniture.push(clone);
      console.log('[FurnitureRenderer] duplicated door created:', clone);
      console.log(
        '[FurnitureRenderer] original door width:',
        original.width,
        'new door width:',
        currentWidth
      );

      // Re-render all furniture
      this.drawAll();

      // Flash highlight the new door after rendering completes
      setTimeout(() => {
        const newGroup = this.konvaGroup.findOne(
          `#${clone.identifier}`
        ) as Konva.Group;
        if (newGroup) this._flashStairHighlight(newGroup, '#3b82f6');
      }, 100);
    });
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
    // console.log('[DRAWALL] furniture count:', this.furniture.length, 'items:', this.furniture.map(f => ({ type: f.type, id: f.identifier })))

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
    existingBims.forEach((node: Konva.Node) => node.destroy());
    existingPillars.forEach((node: Konva.Node) => node.destroy());
    existingStairs.forEach((node: Konva.Node) => node.destroy());
    existingWalls.forEach((node: Konva.Node) => node.destroy());
    existingDoors.forEach((node: Konva.Node) => node.destroy());

    // Draw all furniture (stairs, bims, pillars, walls, doors)
    this.furniture.forEach((item) => {
      // Use unified function for all furniture types
      this.drawFurnitureItem(item);
    });
    console.log('[DRAWALL] konvaGroup:', this.konvaGroup);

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
          width: stairData.width || 0, // Use width from data if available, default to 0
          height: stairData.height || 0, // Use height from data if available, default to 0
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

        // Get furniture type from data
        const furnitureData = this.furniture.find(
          (f) => (f.identifier || f.id) === furnitureId
        );
        const furnitureType = furnitureData?.type;

        // Configure transformer based on furniture type
        // For doors: only enable bottom-left and bottom-right anchors
        if (isDoor) {
          const rect = furnitureGroup.findOne('.opening-rect') as Konva.Rect;
          const transformerConfig: any = {
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
            flipEnabled: false,
            enabledAnchors: ['middle-left', 'middle-right'],
          };
          this.transformer = new Konva.Transformer(transformerConfig);
          this.transformer.on('transform', () => {
            const currentScaleX = rect.scaleX();
            if (currentScaleX < 0) {
              rect.scaleX(0.01);
              return;
            }

            const isSmallCoordSystem = rect.width() < 10; // JSON doors use small coords (like 0.5)
            const baseWidth = rect.width();
            const newWidth = baseWidth * currentScaleX;

            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              if (isSmallCoordSystem) {
                arc.outerRadius(newWidth - 0.02);
                arc.x(0.02);
              } else {
                arc.outerRadius(newWidth);
                arc.x(newWidth);
              }
            }

            const arc1 = rect.getAttr('arcRef1') as Konva.Arc;
            if (arc1) {
              const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
              const halfWidth = newWidth / 2;
              if (isSmallCoordSystem) {
                arc1.outerRadius(halfWidth - 0.01);
                arc1.x(halfWidth + 0.01);
                arc2.outerRadius(halfWidth - 0.01);
                arc2.x(0.01);
              } else {
                // UI door coordinate system
                arc1.outerRadius(halfWidth);
                arc1.x(newWidth);
                arc2.outerRadius(halfWidth);
                arc2.x(0);
              }
            }

            rect.getLayer()?.batchDraw();
          });

          // Add transformend event to persist size changes for doors
          this.transformer.on('transformend', () => {
            this.handleDoorResizeEnd(rect, furnitureId);
          });

          this.konvaGroup.getLayer()?.add(this.transformer);
          this.konvaGroup.getLayer()?.batchDraw();
        } else {
          const transformerConfig: any = {
            nodes: [furnitureGroup],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
          };
          this.transformer = new Konva.Transformer(transformerConfig);

          // Add transformend event to persist size changes for non-door furniture
          this.transformer.on('transformend', () => {
            this.handleFurnitureResizeEnd(
              furnitureGroup,
              furnitureId,
              furnitureType
            );
          });

          this.konvaGroup.getLayer()?.add(this.transformer);
          this.konvaGroup.getLayer()?.batchDraw();
        }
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
   * Handle door resize end - persist width changes
   * Similar pattern to OpeningRenderer.transformend
   */
  private handleDoorResizeEnd(rect: Konva.Rect, doorId: string): void {
    const currentScaleX = rect.scaleX();

    if (currentScaleX <= 0) return;

    // Validate door still exists in data
    const doorInData = this.furniture.find(
      (f) => (f.identifier || f.id) === doorId
    );
    if (!doorInData) {
      return;
    }

    // Calculate new width in local coordinate space (inside the scaled group)
    // The data width is stored in local coordinates, same as the rect width
    const baseWidth = rect.width();
    const newLocalWidth = baseWidth * currentScaleX;

    console.log('🚪 [DOOR RESIZE]', {
      doorId,
      currentScaleX,
      baseWidth,
      newLocalWidth,
      doorInData,
    });

    // Update renderer's local data (this.furniture)
    // Store in local coordinates (same space as rect.width)
    const door = this.furniture.find((f) => (f.identifier || f.id) === doorId);

    if (door) {
      console.log('🚪 [DOOR UPDATE] Before:', { width: door.width });
      door.width = newLocalWidth;
      console.log('🚪 [DOOR UPDATE] After:', { width: door.width });
      // Update raw dimensions if they exist
      if ((door as any)._rawDimensions) {
        (door as any)._rawDimensions.d1 = newLocalWidth;
      }
      // Update dimensions array if it exists
      if ((door as any).dimensions) {
        (door as any).dimensions[0] = newLocalWidth;
      }
    }

    // Update rect width in local coordinate space and reset scale
    rect.width(newLocalWidth);
    rect.scaleX(1);
    rect.scaleY(1);

    // Update arcs to match the new rect width (in local coordinates)
    const arc = rect.getAttr('arcRef') as Konva.Arc;
    if (arc) {
      arc.outerRadius(newLocalWidth);
      arc.x(newLocalWidth);
    }

    const arc1 = rect.getAttr('arcRef1') as Konva.Arc;
    if (arc1) {
      const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
      const halfWidth = newLocalWidth / 2;
      arc1.outerRadius(halfWidth);
      arc1.x(newLocalWidth);
      arc2.outerRadius(halfWidth);
      arc2.x(0);
    }

    // Emit event to notify that door was resized
    // Include the updated furniture data so FloorPlanViewer can update its source data
    this.eventBus.emit('furniture-resized', {
      id: doorId,
      type: 'door',
      width: newLocalWidth,
      furnitureData: door, // Include full data object
    });

    // Batch draw
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Handle non-door furniture resize end - persist size changes
   * For stairs, bims, pillars, walls
   */
  private handleFurnitureResizeEnd(
    group: Konva.Group,
    furnitureId: string,
    furnitureType?: string
  ): void {
    const scaleX = group.scaleX();
    const scaleY = group.scaleY();

    console.log('🛋️ [FURNITURE RESIZE] Start', {
      furnitureId,
      furnitureType,
      scaleX,
      scaleY,
    });

    // Validate furniture still exists in data
    const furnitureInData = this.furniture.find(
      (f) => (f.identifier || f.id) === furnitureId
    );
    if (!furnitureInData) {
      console.log('🛋️ [FURNITURE RESIZE] Not found in data');
      return;
    }

    // Update renderer's local data (this.furniture)
    const furnitureItem = this.furniture.find(
      (f) => (f.identifier || f.id) === furnitureId
    );

    if (!furnitureItem) {
      console.log('🛋️ [FURNITURE RESIZE] Item not found');
      return;
    }

    // Get the group's base scale (should be 1/this.scale = 0.01)
    const baseScaleX = Math.abs(1 / this.scale); // 0.01
    const baseScaleY = Math.abs(1 / this.scale); // 0.01

    console.log('🛋️ [FURNITURE RESIZE] Scales', {
      baseScaleX,
      baseScaleY,
      this_scale: this.scale,
    });

    // The transformer has applied additional scale on top of the group's base scale
    // We need to extract just the transformer's scale contribution
    const transformerScaleX = Math.abs(scaleX) / baseScaleX;
    const transformerScaleY = Math.abs(scaleY) / baseScaleY;

    console.log('🛋️ [FURNITURE RESIZE] Transformer scales', {
      transformerScaleX,
      transformerScaleY,
    });

    // Calculate new dimensions in LOCAL coordinate space and update shapes
    // The data is stored in local coordinates (same as shape dimensions)
    if (furnitureType === 'bim') {
      // For bim: update width and height
      const rect = group.findOne('.bim-rect') as Konva.Rect;
      const topLine = group.findOne('.bim-line-top') as Konva.Line;
      const bottomLine = group.findOne('.bim-line-bottom') as Konva.Line;

      if (rect) {
        // Get original dimensions in local coordinate space
        const originalLocalWidth = rect.width();
        const originalLocalHeight = rect.height();

        // Calculate new local dimensions (apply transformer scale only)
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        console.log('🛋️ [BIM RESIZE]', {
          originalLocalWidth,
          originalLocalHeight,
          newLocalWidth,
          newLocalHeight,
          oldDataWidth: furnitureItem.width,
          oldDataHeight: furnitureItem.height,
        });

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        console.log('🛋️ [BIM RESIZE] Updated data', {
          newDataWidth: furnitureItem.width,
          newDataHeight: furnitureItem.height,
        });

        // Update shapes in local coordinate space
        rect.width(newLocalWidth);
        rect.height(newLocalHeight);

        if (topLine && bottomLine) {
          const linePadding = newLocalHeight / 4;
          topLine.points([0, linePadding, newLocalWidth, linePadding]);
          bottomLine.points([
            0,
            newLocalHeight - linePadding,
            newLocalWidth,
            newLocalHeight - linePadding,
          ]);
        }
      }
    } else if (furnitureType === 'pillar') {
      // For pillar: update size (use average of scales for uniform scaling)
      const rect = group.findOne('.pillar-rect') as Konva.Rect;
      const horizontalLine = group.findOne(
        '.pillar-cross-horizontal'
      ) as Konva.Line;
      const verticalLine = group.findOne(
        '.pillar-cross-vertical'
      ) as Konva.Line;

      if (rect) {
        // Get original size in local coordinate space
        const originalLocalSize = rect.width();

        // Calculate average transformer scale
        const avgTransformerScale = (transformerScaleX + transformerScaleY) / 2;

        // Calculate new local size
        const newLocalSize = originalLocalSize * avgTransformerScale;

        // Update data (store in local coordinates)
        furnitureItem.size = newLocalSize;
        furnitureItem.width = newLocalSize;
        furnitureItem.height = newLocalSize;

        // Update shapes in local coordinate space
        rect.width(newLocalSize);
        rect.height(newLocalSize);

        // Update cross lines
        const centerX = newLocalSize / 2;
        const centerY = newLocalSize / 2;
        const crossLength = newLocalSize * 0.6;
        const crossThickness = newLocalSize * 0.1;

        if (horizontalLine) {
          horizontalLine.points([
            centerX - crossLength / 2,
            centerY - crossThickness / 2,
            centerX + crossLength / 2,
            centerY - crossThickness / 2,
            centerX + crossLength / 2,
            centerY + crossThickness / 2,
            centerX - crossLength / 2,
            centerY + crossThickness / 2,
          ]);
        }

        if (verticalLine) {
          verticalLine.points([
            centerX - crossThickness / 2,
            centerY - crossLength / 2,
            centerX + crossThickness / 2,
            centerY - crossLength / 2,
            centerX + crossThickness / 2,
            centerY + crossLength / 2,
            centerX - crossThickness / 2,
            centerY + crossLength / 2,
          ]);
        }
      }
    } else if (furnitureType === 'wall') {
      // For wall: update width (length) and thickness (stroke width)
      const wallLine = group.findOne('.room-wall') as Konva.Line;
      const startNode = group.findOne('.wall-node-start') as Konva.Circle;
      const endNode = group.findOne('.wall-node-end') as Konva.Circle;

      if (wallLine) {
        // Get original dimensions in local coordinate space
        const points = wallLine.points();
        const originalLocalWidth = points[2] - points[0]; // x2 - x1
        const originalLocalThickness = wallLine.strokeWidth() || 10;

        // Calculate new local dimensions
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalThickness = originalLocalThickness * transformerScaleY;

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalThickness;

        // Update wall line in local coordinate space
        wallLine.points([0, 0, newLocalWidth, 0]);
        wallLine.strokeWidth(newLocalThickness);

        // Update end node position
        if (endNode) {
          endNode.x(newLocalWidth);
        }
      }
    } else if (furnitureType === 'stair') {
      // For stair: update image or text dimensions
      const stairImage = group.findOne('.stair-image') as Konva.Image;
      const stairText = group.findOne('.stair-text') as Konva.Text;
      const backgroundRect = group.findOne(
        '.stair-background-rect'
      ) as Konva.Rect;

      if (stairImage) {
        // Get original dimensions in local coordinate space
        const originalLocalWidth = stairImage.width();
        const originalLocalHeight = stairImage.height();

        // Calculate new local dimensions
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        // Update shapes in local coordinate space
        stairImage.width(newLocalWidth);
        stairImage.height(newLocalHeight);

        if (backgroundRect) {
          backgroundRect.width(newLocalWidth);
          backgroundRect.height(newLocalHeight);
        }
      } else if (stairText) {
        // Get original dimensions in local coordinate space
        const originalLocalWidth = stairText.width();
        const originalLocalHeight = stairText.height();

        // Calculate new local dimensions
        const newLocalWidth = originalLocalWidth * transformerScaleX;
        const newLocalHeight = originalLocalHeight * transformerScaleY;

        // Update data (store in local coordinates)
        furnitureItem.width = newLocalWidth;
        furnitureItem.height = newLocalHeight;

        // Update text in local coordinate space
        stairText.width(newLocalWidth);
        stairText.height(newLocalHeight);
      }
    }

    // Reset scale to base group scale after persisting the changes
    group.scaleX(baseScaleX);
    group.scaleY(-baseScaleY); // Negative for Y to maintain coordinate system

    // Emit event to notify that furniture was resized
    // Include the updated furniture data so FloorPlanViewer can update its source data
    this.eventBus.emit('furniture-resized', {
      id: furnitureId,
      type: furnitureType,
      width: furnitureItem.width,
      height: furnitureItem.height,
      size: furnitureItem.size,
      furnitureData: furnitureItem, // Include full data object
    });

    console.log('🛋️ [FURNITURE RESIZE] Complete, emitted event with', {
      id: furnitureId,
      width: furnitureItem.width,
      height: furnitureItem.height,
    });

    // Batch draw to show the changes
    this.konvaGroup.getLayer()?.batchDraw();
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

    // Emit context menu events based on furniture type
    if (itemType === 'stair') {
      // Stair context menu
      this.eventBus.emit('stair-context-menu', {
        stairId: itemId,
        stairData: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    } else if (itemType === 'door') {
      // Door context menu - emit opening-context-menu for consistency with OpeningRenderer
      this.eventBus.emit('opening-context-menu', {
        openingId: itemId,
        openingData: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    } else {
      // Other furniture types (bim, pillar, wall)
      this.eventBus.emit('furniture-context-menu', {
        id: itemId,
        type: itemType,
        furnitureData: furnitureData,
        top: mousePos.y,
        left: mousePos.x,
      });
    }
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho stair tương tự như door)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho stair
  // Lý do: cung cấp tính năng bring/send cho stair để người dùng có thể điều chỉnh thứ tự hiển thị
  private _handleStairZOrderChange(
    stairId: string,
    action: 'front' | 'back'
  ): void {
    const stairGroup = this.konvaGroup.findOne(`#${stairId}`) as Konva.Group;
    if (!stairGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      stairGroup.moveToTop();
    } else {
      stairGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    stairGroup.getLayer()?.batchDraw();

    // [ADD] (lý do: cung cấp phản hồi trực quan cho người dùng)
    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(stairGroup, highlightColor);
  }

  // [ADD] (lý do thay đổi: hiệu ứng trực quan cho stair khi Bring/Send)
  // Chức năng: tạo hiệu ứng flash highlight ngắn để người dùng thấy kết quả action
  // Lý do: cung cấp phản hồi visual cho các hành động z-order của stair
  private _flashStairHighlight(target: Konva.Group, color: string): void {
    const bbox = target.getClientRect({ skipShadow: true, skipStroke: true });
    const overlay = new Konva.Rect({
      x: bbox.x - 6,
      y: bbox.y - 6,
      width: bbox.width + 12,
      height: bbox.height + 12,
      stroke: color,
      strokeWidth: 3,
      dash: [8, 6],
      listening: false,
      opacity: 0.9,
      name: 'stair-flash-overlay',
    });
    // Đặt overlay trên cùng của layer để dễ thấy
    target.getLayer()?.add(overlay);
    target.getLayer()?.batchDraw();

    // Tạo fade-out nhanh rồi tự xóa
    const tween = new Konva.Tween({
      node: overlay,
      duration: 0.6,
      opacity: 0,
      onFinish: () => overlay.destroy(),
    });
    tween.play();
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho equipment - BIM/Pillar/Wall)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho equipment
  // Lý do: cung cấp tính năng bring/send cho equipment để người dùng có thể điều chỉnh thứ tự hiển thị
  private _handleEquipmentZOrderChange(
    equipmentId: string,
    action: 'front' | 'back'
  ): void {
    const equipmentGroup = this.konvaGroup.findOne(
      `#${equipmentId}`
    ) as Konva.Group;
    if (!equipmentGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      equipmentGroup.moveToTop();
    } else {
      equipmentGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    equipmentGroup.getLayer()?.batchDraw();

    // [ADD] (lý do: cung cấp phản hồi trực quan cho người dùng)
    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(equipmentGroup, highlightColor);
  }

  // [ADD] (lý do thay đổi: xử lý thay đổi z-order cho door khi door được render qua FurnitureRenderer)
  // Chức năng: xử lý thay đổi thứ tự z-index (bring to front hoặc send to back) cho door
  private _handleDoorZOrderChange(
    doorId: string,
    action: 'front' | 'back'
  ): void {
    const doorGroup = this.konvaGroup.findOne(`#${doorId}`) as Konva.Group;
    if (!doorGroup) return;

    // Di chuyển theo z-order dựa trên action
    if (action === 'front') {
      doorGroup.moveToTop();
    } else {
      doorGroup.moveToBottom();
    }

    // Redraw layer để hiển thị thay đổi
    doorGroup.getLayer()?.batchDraw();

    // Highlight màu xanh cho bring to front, màu cam cho send to back
    const highlightColor = action === 'front' ? '#22c55e' : '#f59e0b';
    this._flashStairHighlight(doorGroup, highlightColor);
  }
}
