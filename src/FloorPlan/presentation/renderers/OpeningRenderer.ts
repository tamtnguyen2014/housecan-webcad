import Konva from 'konva';
import { ViewerConfig } from '../../constants/ViewerConfig';
import { MathUtils } from '../../utils/MathUtils';
import { Opening } from '../../domain/models/RoomElements';
import { BaseRenderer } from './BaseRenderer';
import { EventBus } from '../../core/EventBus';
import { createDoorGroup, getDoorDimensions } from '../drawing/DoorHelper';

export class OpeningRenderer extends BaseRenderer<any> {
  private isFixedDepth: boolean;
  protected transformer: Konva.Transformer | null = null;
  protected selectedIds: Set<string> = new Set();

  constructor(
    data: any[],
    group: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    super(data, group, eventBus, scale);
    this.isFixedDepth = true; // true: chiều sâu cố định, false: chiều sâu tự động theo dữ liệu
  }

  /**
   * Vẽ tất cả openings
   */
  drawAll(): void {
    console.log(
      '🚪 OpeningRenderer: drawAll() called with',
      this.data.length,
      'openings'
    );

    // Clear existing doors trước khi render mới
    this.konvaGroup.destroyChildren();

    // Không cần background toàn màn hình

    this.data.forEach((opening) => {
      this.drawSingleOpening(opening);
    });

    // Log Stage and Group AFTER rendering openings
    // console.log('🚪 [OPENING RENDERED]')
    // const stage = this.konvaGroup.getStage()
    // console.log('  Stage:', stage)
    // console.log('  konvaGroup:', this.konvaGroup)
    // console.log('  konvaGroup children:', this.konvaGroup.children.length)
  }

  /**
   * Update data reference without re-rendering
   */
  updateData(newData: any[]): void {
    this.data = newData;
  }

  /**
   * Draw a single opening without clearing existing ones
   */
  drawSingleOpening(opening: any): void {
      // Debug: Render all doors (both JSON and USER_DRAWING)

      // Extract position from transform matrix
      const transformData = MathUtils.extractTransformData(
        opening.transform.elements || opening.transform
      );

      console.log('🚪 OpeningRenderer: Drawing opening with:', {
        id: opening.id,
        identifier: opening.identifier,
        hasXY: !!(opening.x !== undefined && opening.y !== undefined),
        x: opening.x,
        y: opening.y,
        dimensions: opening.dimensions,
        transformData: transformData,
        source:
          opening.x !== undefined && opening.y !== undefined
            ? 'USER_DRAWING'
            : 'JSON_FILE',
      });

      let doorGroup: Konva.Group;

      // Determine door type (single or double)
      const openingName = opening.name || opening.identifier || 'single door';

      // Kiểm tra doorType từ doorData trước
      let doorType: 'single' | 'double';
      if (opening.doorType) {
        doorType = opening.doorType;
      } else {
        // Fallback: check name
        doorType = openingName.toLowerCase().includes('double')
          ? 'double'
          : 'single';
      }

      // Get door dimensions based on door type
      const dimensions = getDoorDimensions({ name: openingName });
      const width = dimensions.width;
      const height = dimensions.height;

      console.log('🚪 [OPENING RENDER] Scale and dimensions:', {
        scale: this.scale,
        width,
        height,
        doorType,
        openingName,
        isDouble: openingName.toLowerCase().includes('double'),
      });

      // ✅ Door từ user drawing (có x, y properties)
      if (opening.x !== undefined && opening.y !== undefined) {
        // Use identifier if id is not available
        const doorId = opening.id || opening.identifier;

        console.log(
          '🚪 [OPENING RENDER] Using createDoorGroup for user-drawn door:',
          {
            originalX: opening.x,
            originalY: opening.y,
            id: doorId,
            identifier: opening.identifier,
            doorType,
          }
        );

        // Use createDoorGroup for user-drawn doors
        doorGroup = createDoorGroup({
          x: opening.x,
          y: opening.y,
          width: width,
          height: height,
          type: doorType,
          scale: this.scale, // Pass scale to handle conversion
        });

        doorGroup.name(`opening-${doorId}`);
        doorGroup.id(doorId);
        doorGroup.listening(true);
        doorGroup.draggable(true);

        // Add event listeners to group
        doorGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
          this.handleClick(e, opening)
        );
        doorGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
          this.handleDragStart(e, opening)
        );
        doorGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
          this.handleDragMove(e)
        );
        doorGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
          this.handleDragEnd(e)
        );
        doorGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
          this.handleOpeningContextMenu(e, opening)
        );
      } else {
        // ✅ Door từ JSON file (sử dụng transform) - keep existing logic for now
        const rotation = transformData.rotation;
        const finalWidth = Math.max((opening.width * 100) / this.scale, 10);
        const finalDepth = this.isFixedDepth
          ? Math.max(ViewerConfig.WALL.THICKNESS / this.scale, 2)
          : Math.max(
              (opening.thickness * 100) / this.scale,
              ViewerConfig.WALL.THICKNESS / this.scale
            );

        doorGroup = new Konva.Group({
          x: transformData.posX,
          y: transformData.posZ,
          rotation: rotation,
          offsetX: finalWidth / 2,
          offsetY: finalDepth / 2,
          listening: true,
          draggable: true,
          name: `opening-${opening.id}`,
          id: opening.id,
        });

        // Create manual rect and arc for JSON doors
        const rect = new Konva.Rect({
          x: 0,
          y: 0,
          width: finalWidth / 20,
          height: finalDepth / 20,
          fill: 'rgba(255, 0, 0, 0.2)',
          stroke: '#9ca3af',
          strokeWidth: 0.02,
          listening: true,
          name: 'opening-rect', // Add name for transformer to find
        });

        const arc = new Konva.Arc({
          x: 0.02,
          y: finalDepth / 20,
          innerRadius: 0,
          outerRadius: finalWidth / 20 - 0.02,
          angle: 30,
          fill: undefined,
          stroke: '#9ca3af',
          strokeWidth: 0.02,
          listening: true,
          name: 'opening-arc',
        });

        // Store arc reference in rect for transformer to update
        rect.setAttr('arcRef', arc);

        doorGroup.add(rect);
        doorGroup.add(arc);
      }

      // Add event listeners to group
      doorGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) =>
        this.handleClick(e, opening)
      );
      doorGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragStart(e, opening)
      );
      doorGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragMove(e)
      );
      doorGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
        this.handleDragEnd(e)
      );
      doorGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
        this.handleOpeningContextMenu(e, opening)
      );

      // Thêm doorGroup vào konvaGroup
      this.konvaGroup.add(doorGroup);
      
      console.log('🚪 [OPENING RENDER] Door group added to konvaGroup:', {
        doorId: doorGroup.id(),
        doorName: doorGroup.name(),
        groupChildrenCount: this.konvaGroup.getChildren().length
      });
  }

  /**
   * Handle click event to show/hide selection box
   */
  public handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    opening: any
  ): void {
    // console.log('🚪 Door clicked:', opening.id)
    e.cancelBubble = true;

    // Use id or identifier as fallback
    const id = opening.id || opening.identifier;
    console.log('🚪 [CLICK] Door clicked with ID:', id, 'Opening data:', opening);
    
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(id)) {
        this.clearSelection();
      }
    }

    if (this.selectedIds.has(id)) {
      this.selectedIds.delete(id);
      console.log('🚪 [CLICK] Door deselected:', id);
      // console.log('=== DOOR DESELECTED ===')
      // console.log(`Door "${opening.name}" (ID: ${id}) đã được hủy chọn`)
      
      // Emit deselection event
      this.eventBus.emit('door-deselected', { doorId: id });
    } else {
      this.selectedIds.add(id);
      console.log('🚪 [CLICK] Door selected:', id);
      // console.log('=== DOOR SELECTED ===')
      // console.log(`Door "${opening.name}" (ID: ${id}) đã được chọn`)
      
      // Emit selection event
      this.eventBus.emit('door-selected', { doorId: id, doorData: opening });
    }

    this._updateTransformer();
    this.konvaGroup.getLayer()?.batchDraw();
  }

  /**
   * Handle drag start
   */
  public handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    opening: any
  ): void {
    // Có thể thêm logic khi bắt đầu drag
  }

  /**
   * Handle drag move
   */
  public handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    // Có thể thêm logic khi đang drag
  }

  /**
   * Handle drag end
   */
  public handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    // Có thể thêm logic khi kết thúc drag
  }

  /**
   * Clear all selections
   */
  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear();
      this._updateTransformer();
      
      // Emit deselection event
      this.eventBus.emit('door-deselected', { doorId: null });
    }
  }

  /**
   * Update transformer based on current selection
   */
  private _updateTransformer(): void {
    this._destroyTransformer();
    // Only show transformer when exactly ONE door is selected
    if (this.selectedIds.size === 1) {
      const doorId = this.selectedIds.values().next().value;
      const doorGroup = this.konvaGroup.findOne(`#${doorId}`) as Konva.Group;
      console.log('🚪 [TRANSFORMER] Looking for door with ID:', doorId);
      console.log('🚪 [TRANSFORMER] doorGroup found:', doorGroup);
      
      if (doorGroup) {
        // Log all children of the door group
        console.log('🚪 [TRANSFORMER] Door group children:', doorGroup.getChildren().map(child => ({
          className: child.getClassName(),
          name: child.name(),
          id: child.id()
        })));
        
        // Find the rect component within the group
        const rect = doorGroup.findOne('.opening-rect') as Konva.Rect;
        console.log('🚪 [TRANSFORMER] rect found:', rect);
        
        if (rect) {
          console.log('🚪 [TRANSFORMER] Creating transformer for rect');
          console.log('🚪 [TRANSFORMER] Rect has arcRef:', !!rect.getAttr('arcRef'));
          
          // Store initial width for minimum constraint
          const minWidth = 0.1; // Minimum width to prevent crossing - increased for safety

          this.transformer = new Konva.Transformer({
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
            flipEnabled: false, // ✅ CRITICAL: Prevent flipping which causes crossing
            // Only allow horizontal resizing (middle-left and middle-right)
            enabledAnchors: ['middle-left', 'middle-right'],
            // Add boundary function to prevent handles from crossing
            boundBoxFunc: (oldBox, newBox) => {
              // Prevent width from becoming too small
              const minBoxWidth = minWidth * Math.abs(rect.scaleX() || 1);
              if (Math.abs(newBox.width) < minBoxWidth) {
                return oldBox;
              }
              return newBox;
            },
          });

          // Listen to transform events to update the arc
          this.transformer.on('transform', () => {
            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              // Prevent negative scaling (which causes flipping/crossing)
              const currentScaleX = rect.scaleX();
              if (currentScaleX < 0) {
                rect.scaleX(0.01); // Set to minimum positive value
                return;
              }

              // Update arc's outerRadius based on rect's width
              const newWidth = rect.width() * rect.scaleX();

              // Ensure width doesn't go below minimum
              if (newWidth >= minWidth) {
                arc.outerRadius(newWidth);
                // Update arc's x position to match the left edge of the rect
                arc.x(rect.x() + 0.02);
                arc.getLayer()?.batchDraw();
              }
            }
          });

          // Listen to transform end to apply the scale to actual dimensions
          this.transformer.on('transformend', () => {
            const arc = rect.getAttr('arcRef') as Konva.Arc;
            if (arc) {
              // Apply scale to actual dimensions
              const scaleX = rect.scaleX();
              const newWidth = rect.width() * scaleX;

              // Ensure final width doesn't go below minimum
              if (newWidth >= minWidth) {
                // Store the current position before modifying dimensions
                const currentX = rect.x();
                const currentY = rect.y();

                // Apply the scaled width to actual width and reset scale
                rect.width(newWidth);
                rect.scaleX(1);

                // Restore the position to prevent jumping
                rect.x(currentX);
                rect.y(currentY);

                // Update arc with final width and position
                arc.outerRadius(rect.width());
                arc.x(rect.x() + 0.02);
                arc.getLayer()?.batchDraw();

                console.log('🚪 [TRANSFORMER] Opening resized - new width:', rect.width());
              } else {
                // Revert to previous state if too small
                rect.scaleX(1);
              }
            }
          });

          this.konvaGroup.getLayer()?.add(this.transformer);
          console.log('🚪 [TRANSFORMER] Transformer added to layer');
        } else {
          console.warn('🚪 [TRANSFORMER] Could not find rect with class .opening-rect');
        }
      }
    }
  } /**
   * Destroy current transformer
   */
  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  /**
   * Handle right-click context menu for opening
   */
  private handleOpeningContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    openingData: any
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

    console.log('=== OPENING CONTEXT MENU ===');
    console.log(`Opening ID: ${openingData.id}`);
    console.log(`Mouse position: (${mousePos.x}, ${mousePos.y})`);

    this.eventBus.emit('opening-context-menu', {
      openingId: openingData.id,
      openingData: openingData,
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  protected getType(): string {
    return 'opening';
  }
}
