import Konva from 'konva';
import { EntityHandler } from './EntityHandler';
import { ShapeEntity } from '../Entity/ShapeEntity';
import { ShapeData, ShapeType, ShapeDrawConfig, MetaData } from '../Types';
import { Point } from '../Utils';
import { initMetaData } from '../Utils';
import { BaseItem } from '../../Services';
import { convertShapeDataToJson } from '../Utils/TypeUtils';
import { State } from '../Properties/IUndo';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';

export class ShapeHandler extends EntityHandler<ShapeEntity> {
  private static instance: ShapeHandler;

  // Simple state - based on ShapeRenderer simplicity
  private isDrawingMode: boolean = false;
  /* 
   * [UNDO/REDO] 
   * backupState is now inherited from EntityHandler
   */

  // Simple config for shape creation
  private config: ShapeDrawConfig | null = null;

  private constructor() {
    super();
  }

  public static getInstance(): ShapeHandler {
    if (!ShapeHandler.instance) {
      ShapeHandler.instance = new ShapeHandler();
    }
    return ShapeHandler.instance;
  }

  /**
   * Set rendering context (override base class to also set stage)
   */
  setRenderingContext(
    eventBus: any,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);
    // Extract stage from layer for mouse position calculations
    // this.stage = konvaLayer.getStage();

  }

  // ============================================================================
  // Abstract method implementations
  // ============================================================================

  createEntity(shapeData?: ShapeData): ShapeEntity {
    if (!shapeData) {
      throw new Error('Shape data is required');
    }
    let entity = new ShapeEntity(shapeData);
    this.addEntity(entity);
    return entity;
  }

  createFromItem(item: BaseItem): ShapeEntity {
    // Convert BaseItem to ShapeData
    const shapeData = this.itemToShapeData(item) as ShapeData;
    return new ShapeEntity(shapeData);
  }

  getEntity(identifier: string): ShapeEntity | null {
    return this.entities.getByIdentifier(identifier) || null;
  }


  private itemToShapeData(item: BaseItem): ShapeData {
    // Create basic shape data from item
    const id = item.id;
    return {
      id,
      identifier: `shape_${id}`,
      type: ShapeType.RECT_STROKE,
      x: 100,
      y: 100,
      width: 100,
      height: 100,
      stroke: '#1976d2',
      strokeWidth: 2,
      fill: 'transparent',
      draggable: true,
      rotation: 0,
      scaleX: 1,
      scaleY: -1,
      meta: initMetaData(id)
    } as ShapeData;
  }

  createFromJson(json: any): ShapeEntity {
    const shapeData = json as ShapeData;
    return new ShapeEntity(shapeData);
  }

  // ============================================================================
  // Simple Drawing Methods - based on ShapeRenderer approach
  // ============================================================================

  enableDrawing(config: ShapeDrawConfig): void {
    // Simple: just set config for shape creation
    this.isDrawingMode = false;
    this.config = config;
  }

  disableDrawing(): void {
    // Simple: just reset config
    this.isDrawingMode = true;
    this.config = null;
  }

  isDrawingEnabled(): boolean {
    return !this.isDrawingMode;
  }

  // Simplified drawing methods - ShapeHandler focuses on entity management
  // Drawing logic can be handled directly in FloorPlanViewer

  handleDrawingMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void {
    // Delegate to FloorPlanViewer - ShapeHandler only manages entities
  }

  handleDrawingMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void {
    // Delegate to FloorPlanViewer - ShapeHandler only manages entities
  }

  handleDrawingMouseUp(e: Konva.KonvaEventObject<MouseEvent>): void {
    // Delegate to FloorPlanViewer - ShapeHandler only manages entities
  }

  // ============================================================================
  // Simple Configuration - based on ShapeRenderer approach
  // ============================================================================

  getConfig(): ShapeDrawConfig {
    return {
      type: ShapeType.RECT_STROKE,
      stroke: '#1976d2',
      strokeWidth: 2,
      fill: undefined
    };
  }

  // ============================================================================
  // Shape Creation Methods
  // ============================================================================

  createShapeEntityFromPoints(startPoint: Point, endPoint: Point): ShapeEntity {
    const shapeData = this.createShapeDataFromPoints(startPoint, endPoint);
    const entity = new ShapeEntity(shapeData);
    this.addEntity(entity);
    this.renderEntity(entity);
    return entity;
  }

  private createShapeDataFromPoints(startPoint: Point, endPoint: Point): ShapeData {
    return this.createShapeData(startPoint, endPoint, this.getConfig());
  }

  private createShapeData(position: Point, endPoint: Point, config: ShapeDrawConfig): ShapeData {
    const id = this.getShapeID(config.type);
    const width = Math.abs(endPoint.x - position.x);
    const height = Math.abs(endPoint.y - position.y);
    const centerX = (position.x + endPoint.x) / 2;
    const centerY = (position.y + endPoint.y) / 2;

    const baseData: Partial<ShapeData> = {
      id,
      identifier: `${config.type}_${id}`,
      type: config.type,
      x: centerX,
      y: centerY,
      width,
      height,
      stroke: config.stroke,
      strokeWidth: config.strokeWidth,
      fill: config.fill,
      draggable: true,
      rotation: 0,
      scaleX: 1,
      scaleY: -1
    };

    return {
      ...baseData,
      meta: initMetaData(id)
    } as ShapeData;
  }




  /**
   * Render a shape entity to the canvas
   */
  private renderEntity(entity: ShapeEntity): void {
    if (!this.konvaGroup) {
      console.warn('Cannot render entity: konvaGroup not set');
      return;
    }

    // Render entity and add to group
    const shapeGroup = entity.render(this.scale);
    if (shapeGroup) {
      // Respect locked state
      if ((entity as any).locked) {
        shapeGroup.draggable(false);
      }
      this.konvaGroup.add(shapeGroup);

      // Attach event listeners to the shape within the group
      const shapeData = entity.getShapeData();
      this.attachShapeEventListeners(shapeGroup, shapeData);

      // Set listening based on drawing mode (like ShapeRenderer)
      const shape = shapeGroup.getChildren().find(child => child instanceof Konva.Shape) as Konva.Shape;
      if (shape) {
        shape.listening(!this.isDrawingMode);
      }

      if (this.konvaLayer) {
        this.konvaLayer.batchDraw();
      }
    }
  }

  private attachShapeEventListeners(shapeGroup: Konva.Group, shapeData: any): void {
    // Find the actual shape within the group (first child that's a shape)
    const shape = shapeGroup.getChildren().find(child =>
      child instanceof Konva.Shape
    ) as Konva.Shape;

    if (!shape) return;

    // Click event - for selection
    shape.on('click', (e) => {
      e.cancelBubble = true;
      this.handleShapeClick(shapeData.identifier, e);
    });

    // Double click event - emit entity info but keep transformer
    shape.on('dblclick', (e) => {
      e.cancelBubble = true;
      this.handleShapeDoubleClick(shapeData.identifier);
    });

    // Drag events - attach to group since group is draggable, not shape
    shapeGroup.on('dragstart', () => this.onShapeDragStart(shapeData.identifier));
    shapeGroup.on('dragmove', () => this.onShapeDragMove(shapeData.identifier));
    shapeGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) =>
      this.onShapeDragEnd(shapeData.identifier, shapeGroup)
    );

    // Transform events - for resize/rotate
    shape.on('transformstart', () => this.onShapeDragStart(shapeData.identifier)); // Reuse drag start capture logic
    shape.on('transformend', () =>
      this.handleTransformEnd(shapeData.identifier, shape)
    );

    // Special transform handler for text (during resize)
    if (shapeData.type === ShapeType.TEXT) {
      shape.on('transform', () =>
        this.handleTextTransform(shapeData.identifier, shape as Konva.Text, shapeData)
      );
    }

    // Context menu
    shape.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) =>
      this.handleShapeContextMenu(e, shapeData)
    );

    // Double click for text editing
    if (shapeData.type === ShapeType.TEXT) {
      shape.on('dblclick dbltap', (e) => {
        e.cancelBubble = true;
        this.handleTextDblClick(shape as Konva.Text, shapeData);
      });
    }
  }

  /**
   * Render all entities
   */
  renderAll(): void {
    if (!this.konvaGroup) {
      console.warn('Cannot render: konvaGroup not set');
      return;
    }

    // Clear existing shapes
    this.konvaGroup.destroyChildren();

    // Render all entities
    this.entities.forEach(entity => {
      this.renderEntity(entity);
    });

    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }
  }

  /**
   * Update rendering when entities change
   */
  updateRendering(): void {
    this.renderAll();
  }

  /**
   * Clear all entities
   */
  clear(): void {
    this.entities.clear();
    if (this.konvaGroup) {
      this.konvaGroup.destroyChildren();
      if (this.konvaLayer) {
        this.konvaLayer.batchDraw();
      }
    }
  }

  // ============================================================================
  // Interaction Methods - based on ShapeRenderer
  // ============================================================================

  public refreshTransformer(): void {
    // Check if any selected shape is locked
    const isAnyLocked = Array.from(this.selectedIds).some(id => {
      const entity = this.entities.getByIdentifier(id);
      return entity && (entity as any).locked;
    });

    if (isAnyLocked) {
      console.log('[ShapeHandler] Locked shapes selected, updating transformer to locked state');
    }

    this.updateTransformer();
  }

  updateTransformer(): void {
    if (!this.konvaGroup) return;

    // 1. Clean up existing transformer
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }

    // 2. If no selection, redraw layer and return
    if (this.selectedIds.size === 0) {
      this.konvaGroup.getLayer()?.batchDraw();
      return;
    }

    // 3. Find selected nodes (groups, not shapes, since groups are draggable)
    const selectedNodes = Array.from(this.selectedIds)
      .map((id) => this.konvaGroup!.findOne(`#${id}`))
      .filter((node): node is Konva.Group => node instanceof Konva.Group);

    if (selectedNodes.length === 0) return;

    // 4. Determine Anchor Logic
    const group = selectedNodes[0];

    // Check locked state
    const shapeId = group.id();
    const entity = this.entities.getByIdentifier(shapeId);
    const isLocked = entity && (entity as any).locked;
    if (isLocked) {
      // Proceed to create locked transformer
      console.log(`[ShapeHandler.updateTransformer] Shape is locked, showing locked transformer.`);
    }

    // Get the shape inside the group to determine type
    const shape = group.getChildren().find(child => child instanceof Konva.Shape) as Konva.Shape;
    if (!shape) return;

    // Check Types
    const isText = shape instanceof Konva.Text;
    const isLineOrArrow =
      shape instanceof Konva.Line || shape instanceof Konva.Arrow;

    // Define anchors based on type
    let enabledAnchors: string[] = [];

    if (isLocked) {
      enabledAnchors = [];
    } else if (isLineOrArrow) {
      // For Lines/Arrows: Only show corners.
      enabledAnchors = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    } else if (isText) {
      // For Text: Usually don't need top/bottom center
      enabledAnchors = [
        'middle-left',
        'middle-right',
        'top-left',
        'top-right',
        'bottom-left',
        'bottom-right',
      ];
    } else {
      // For Rect/Circle/Oval: Show all
      enabledAnchors = [
        'top-left',
        'top-center',
        'top-right',
        'middle-right',
        'middle-left',
        'bottom-left',
        'bottom-center',
        'bottom-right',
      ];
    }

    // 5. Create Transformer
    this.transformer = new Konva.Transformer({
      nodes: selectedNodes,
      centeredScaling: false,
      rotationSnaps: this.rotationSnaps,
      rotationSnapTolerance: 10,
      enabledAnchors: enabledAnchors,
      resizeEnabled: !isLocked,
      rotateEnabled: !isLocked,

      keepRatio: false,

      boundBoxFunc: (oldBox, newBox) => {
        // Prevent shrinking to 0
        if (newBox.width < 5 || newBox.height < 5) {
          return oldBox;
        }
        return newBox;
      },
    });

    this.konvaGroup.getLayer()?.add(this.transformer);
    this.konvaGroup.getLayer()?.batchDraw();

    // No need for additional highlights - Transformer provides visual feedback
  }

  handleShapeClick(shapeId: string, e?: Konva.KonvaEventObject<MouseEvent>): void {
    const isModifierPressed =
      e?.evt.shiftKey || e?.evt.ctrlKey || e?.evt.metaKey;

    // Store previously selected shapes for highlight management
    const previouslySelected = new Set(this.selectedIds);

    // 1. If NO modifier key is pressed, this is a "Single Select".
    if (!isModifierPressed) {
      // If we are clicking a shape that is already selected,
      // and it's the ONLY thing selected, we don't need to do anything.
      if (this.selectedIds.has(shapeId) && this.selectedIds.size === 1) {
        // Already selected, do nothing
        return;
      } else {
        // Clear everything else and select this one
        this.selectedIds.clear();
        this.selectedIds.add(shapeId);

        // Emit event để clear selection của tất cả handlers khác
        this.eventBus?.emit('clear-all-other-selections', {
          handlerId: this.constructor.name,
          excludeHandler: this.constructor.name,
        });
      }
    }
    // 2. If Modifier IS pressed, toggle this specific shape
    else {
      if (this.selectedIds.has(shapeId)) {
        this.selectedIds.delete(shapeId);
      } else {
        this.selectedIds.add(shapeId);
      }
    }

    // 3. No highlights needed - Transformer provides visual feedback

    // 4. Update transformer
    this.updateTransformer();

    // 5. Emit events
    if (this.eventBus) {
      // Emit shape-specific event for backward compatibility
      this.eventBus.emit('shape-selection-changed', {
        selectedIds: Array.from(this.selectedIds),
        shapeId,
      });

      // Emit unified entity-selected event when a single shape is selected
      if (this.selectedIds.size === 1 && shapeId) {
        const shapeEntity = this.getEntity(shapeId);
        if (shapeEntity) {
          // Use getShapeData() method to access shapeData
          const shapeData = convertShapeDataToJson(shapeEntity.getShapeData());
          this.eventBus.emit('entity-selected', {
            entityId: shapeId,
            entityData: shapeData,
            category: shapeEntity.category,
            parentEntity: null, // Shape không có parent entity
          });
        }
      }
    }
  }

  /**
   * Handle double click event
   * Emit entity-double-clicked event but keep transformer (don't clear selection)
   */
  handleShapeDoubleClick(shapeId: string): void {
    if (this.eventBus) {
      const shapeEntity = this.getEntity(shapeId);
      if (shapeEntity) {
        // Use getShapeData() method to access shapeData
        const shapeData = convertShapeDataToJson(shapeEntity.getShapeData());
        this.eventBus.emit('entity-double-clicked', {
          entityId: shapeId,
          entityData: shapeData,
          category: shapeEntity.category,
          parentEntity: null, // Shape không có parent entity
        });
      }
    }
  }

  onShapeDragStart(shapeId: string): void {
    if (this.eventBus) {
      this.eventBus.emit('shape-drag-start', { shapeId });
    }

    // [COMMAND PATTERN] Capture Start State
    const entity = this.entities.getByIdentifier(shapeId);
    if (entity) {
      const group = this.konvaGroup?.findOne(`#${shapeId}`) as Konva.Group;
      const shape = group?.findOne('Shape') as Konva.Shape; // Or whatever generic selector works (lines 229 in attachShapeEventListeners uses `child instanceof Konva.Shape`)

      if (group) {
        const childrenAttrs = group.getChildren().map(child => child.toObject().attrs);
        const shapeData = entity.getShapeData() as any;

        this.backupState = {
          entity: {
            position: { x: shapeData.x, y: shapeData.y },
            rotation: shapeData.rotation || 0,
            dimensions: {
              width: (shapeData as any).width,
              height: (shapeData as any).height,
              radius: (shapeData as any).radius,
              radiusX: (shapeData as any).radiusX,
              radiusY: (shapeData as any).radiusY
            },
            // Opacity if needed?
          },
          groupAttrs: group.toObject().attrs,
          childrenAttrs: childrenAttrs
        };
      }
    }
  }

  onShapeDragMove(shapeId: string): void {
    // Force update transformer to follow the dragged group
    if (this.transformer) {
      this.transformer.forceUpdate();
    }
  }

  onShapeDragEnd(shapeId: string, target: Konva.Group | Konva.Shape): void {
    // Get position from group (group is draggable, shape has x,y=0 relative to group)
    const group = target instanceof Konva.Group ? target : target.getParent() as Konva.Group;
    const newPosition = group ? { x: group.x(), y: group.y() } : { x: target.x(), y: target.y() };

    // Update local data
    const entity = this.entities.getByIdentifier(shapeId);
    if (entity) {
      const shapeData = entity.getShapeData();
      shapeData.x = newPosition.x;
      shapeData.y = newPosition.y;
    }

    if (this.eventBus) {
      this.eventBus.emit('shape-dragged', {
        shapeId,
        newPosition,
        shape: target,
        shapeData: entity?.getShapeData(),
      });
    }

    // [COMMAND PATTERN] Create Command
    if (this.backupState && entity) {
      const group = target instanceof Konva.Group ? target : target.getParent() as Konva.Group;
      if (group) {
        const childrenAttrs = group.getChildren().map(child => child.toObject().attrs);
        const shapeData = entity.getShapeData();

        const newState: State = {
          entity: {
            position: { x: shapeData.x, y: shapeData.y },
            rotation: shapeData.rotation || 0,
            dimensions: {
              width: (shapeData as any).width,
              height: (shapeData as any).height,
              radius: (shapeData as any).radius,
              radiusX: (shapeData as any).radiusX,
              radiusY: (shapeData as any).radiusY
            },
          },
          groupAttrs: group.toObject().attrs,
          childrenAttrs: childrenAttrs
        };

        const command = new TransformEntityCommand(
          this,
          entity,
          this.backupState,
          newState
        );
        Invoker.getInstance().addToHistory(command);
        this.backupState = null;
      }
    }
  }

  handleTransformEnd(shapeId: string, shape: Konva.Shape): void {
    if (!this.eventBus) return;

    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    const shapeData = entity.getShapeData() as any;

    if (
      shapeData.type === 'line' ||
      shapeData.type === 'arrow' ||
      shapeData.type === 'triangle_stroke' ||
      shapeData.type === 'triangle_fill' ||
      shapeData.type === 'free_draw'
    ) {
      const lineNode = shape as Konva.Line;
      const transform = lineNode.getTransform();
      const oldPoints = lineNode.points();
      const newPoints: number[] = [];

      for (let i = 0; i < oldPoints.length; i += 2) {
        const point = { x: oldPoints[i], y: oldPoints[i + 1] };
        const newPoint = transform.point(point);
        newPoints.push(newPoint.x, newPoint.y);
      }

      // Reset visual node
      lineNode.points(newPoints);
      lineNode.position({ x: 0, y: 0 });
      lineNode.scale({ x: 1, y: 1 });
      lineNode.rotation(0);

      // Update data and emit events
      (shapeData as any).points = newPoints;
      this.eventBus.emit('shape-update-property', {
        id: shapeId,
        properties: { points: newPoints },
        shapeData: convertShapeDataToJson(shapeData as any)
      });

      this.eventBus.emit('shape-transformed', {
        shapeId,
        transform: {
          x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1,
          width: lineNode.width(), height: lineNode.height(),
        },
        shape,
        shapeData: convertShapeDataToJson(shapeData as any)
      });

      this.commitTransformCommand(entity, shape.getParent() as Konva.Group);
      return;
    }

    // Handle text transform
    if (shapeData.type === 'text') {
      const textNode = shape as Konva.Text;
      const newWidth = textNode.width();
      const newHeight = textNode.height();

      textNode.scaleX(1);
      textNode.scaleY(-1); // Keep negative scale for text

      (shapeData as any).width = newWidth;
      (shapeData as any).height = newHeight;

      this.eventBus.emit('shape-transformed', {
        shapeId,
        transform: {
          x: shape.x(), y: shape.y(), rotation: shape.rotation(),
          scaleX: 1, scaleY: -1, width: newWidth, height: newHeight,
        },
        shape,
        shapeData: convertShapeDataToJson(shapeData as any)
      });

      this.commitTransformCommand(entity, shape.getParent() as Konva.Group);
      return;
    }

    // Default transform handling
    const transform = {
      x: shape.x(), y: shape.y(), rotation: shape.rotation(),
      scaleX: shape.scaleX(), scaleY: shape.scaleY(),
      width: shape.width(), height: shape.height(),
    };

    this.eventBus.emit('shape-transformed', {
      shapeId, transform, shape, shapeData: convertShapeDataToJson(shapeData as any)
    });

    this.commitTransformCommand(entity, shape.getParent() as Konva.Group);
  }

  handleShapeContextMenu(e: Konva.KonvaEventObject<PointerEvent>, shapeData: any): void {
    if (!this.eventBus || !this.konvaGroup) return;

    e.evt.preventDefault();

    const stage = this.konvaGroup.getStage();
    if (!stage) return;

    const pointerPos = stage.getPointerPosition();
    if (!pointerPos) return;

    const container = stage.container();
    const containerRect = container.getBoundingClientRect();

    this.eventBus.emit('shape-context-menu', {
      shapeId: shapeData.id,
      shapeData: convertShapeDataToJson(shapeData),
      top: pointerPos.y + containerRect.top,
      left: pointerPos.x + containerRect.left,
    });
  }

  handleTextDblClick(textNode: Konva.Text, data: any): void {
    if (!this.konvaGroup) return;

    // Hide node and transformer while editing
    textNode.hide();
    if (this.transformer) this.transformer.hide();

    const layer = this.konvaGroup.getLayer();
    const stage = layer?.getStage();
    if (!stage || !layer) return;

    layer.batchDraw();

    // Calculate position
    const textPosition = textNode.absolutePosition();
    const stageBox = stage.container().getBoundingClientRect();

    const areaPosition = {
      x: stageBox.left + textPosition.x,
      y: stageBox.top + textPosition.y,
    };

    // Create Textarea
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);

    textarea.value = textNode.text();

    // Style the textarea
    textarea.style.position = 'absolute';
    textarea.style.top = areaPosition.y + 'px';
    textarea.style.left = areaPosition.x + 'px';

    const absScale = textNode.getAbsoluteScale();
    textarea.style.width = textNode.width() * absScale.x + 'px';
    textarea.style.height = textNode.height() * Math.abs(absScale.y) + 'px';
    textarea.style.fontSize = textNode.fontSize() * Math.abs(absScale.y) + 'px';
    textarea.style.border = 'none';
    textarea.style.padding = '0px';
    textarea.style.margin = '0px';
    textarea.style.overflow = 'hidden';
    textarea.style.background = 'none';
    textarea.style.outline = 'none';
    textarea.style.resize = 'none';
    textarea.style.lineHeight = textNode.lineHeight().toString();
    textarea.style.fontFamily = textNode.fontFamily();
    textarea.style.textAlign = textNode.align();
    textarea.style.color = textNode.fill() as string;

    const rotation = textNode.getAbsoluteRotation();
    let transform = '';
    if (rotation) {
      transform += 'rotateZ(' + rotation + 'deg)';
    }
    textarea.style.transformOrigin = 'left top';
    textarea.style.transform = transform;

    textarea.focus();

    // Handle resize and save
    const updateTextareaSize = () => {
      textarea.style.height = 'auto';
      textarea.style.height = textarea.scrollHeight + 'px';
    };

    textarea.addEventListener('keydown', updateTextareaSize);

    const removeTextarea = () => {
      const newText = textarea.value;
      textNode.text(newText);

      textNode.show();
      if (this.transformer) {
        this.transformer.show();
        this.transformer.forceUpdate();
      }
      layer.batchDraw();

      if (textarea.parentNode) {
        textarea.parentNode.removeChild(textarea);
      }

      if (newText !== data.text && this.eventBus) {
        this.eventBus.emit('shape-update-property', {
          id: data.id,
          properties: { text: newText },
          shapeData: data,
        });
        data.text = newText;
      }
    };

    textarea.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        removeTextarea();
      }
      if (e.key === 'Escape') {
        removeTextarea();
      }
    });

    setTimeout(() => {
      const handleOutsideClick = (e: MouseEvent) => {
        if (e.target !== textarea) {
          removeTextarea();
          window.removeEventListener('click', handleOutsideClick);
        }
      };
      window.addEventListener('click', handleOutsideClick);
    }, 10);
  }

  handleTextTransform(shapeId: string, textNode: Konva.Text, textData: any): void {
    const currentScaleX = textNode.scaleX();
    const currentScaleY = textNode.scaleY();

    const originalScaleX = textData.scaleX ?? 1;
    const originalScaleY = textData.scaleY ?? -1;

    if (currentScaleX !== originalScaleX || Math.abs(currentScaleY) !== Math.abs(originalScaleY)) {
      const newWidth = textNode.width() * (currentScaleX / originalScaleX);
      const newHeight = textNode.height() * (currentScaleY / originalScaleY);

      textNode.width(newWidth);
      textNode.height(newHeight);
      textNode.scaleX(originalScaleX);
      textNode.scaleY(originalScaleY);

      if (this.transformer) {
        this.transformer.forceUpdate();
      }

      textNode.getLayer()?.batchDraw();
    }
  }

  applyHighlight(shapeId: string): void {
    // Like ShapeRenderer: rely on Transformer for visual feedback
    // We do NOT change stroke color here - Transformer handles selection feedback
    // const shape = this.konvaGroup.findOne(`#${shapeId}`);
    // Do nothing - rely on Transformer for visual feedback
  }

  removeHighlight(shapeId: string): void {
    // Like ShapeRenderer: optional reset of stroke color if changed in applyHighlight
    // Since we don't change anything in applyHighlight, nothing to reset here
  }

  clearSelection(): void {
    if (this.selectedIds.size === 0) return;

    this.selectedIds.clear();
    this.updateTransformer();

    if (this.eventBus) {
      this.eventBus.emit('shape-selection-changed', {
        selectedIds: [],
        shapeId: null,
      });
    }
  }

  // ============================================================================
  // ShapeRenderer-compatible API
  // ============================================================================

  /**
   * Set shapes listening state (like ShapeRenderer.setShapesListening)
   */
  setShapesListening(enabled: boolean): void {
    this.isDrawingMode = !enabled;

    // Update listening for all rendered shapes
    this.updateShapeListening(enabled);

    // Destroy transformer if entering drawing mode
    if (this.isDrawingMode && this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
      this.selectedIds.clear();
    }
  }

  /**
   * Update shape listening state for all rendered shapes
   */
  private updateShapeListening(enabled: boolean): void {
    if (!this.konvaGroup) return;

    // Update listening for all shapes in the group
    const shapes = this.konvaGroup.getChildren().flatMap(group => {
      if (group instanceof Konva.Group) {
        return group.getChildren().filter(child => child instanceof Konva.Shape);
      }
      return group instanceof Konva.Shape ? [group] : [];
    });

    shapes.forEach(shape => {
      shape.listening(enabled);
      shape.draggable(enabled);
    });

    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }
  }

  /**
   * Get renderer type (like ShapeRenderer.getType)
   */
  protected getType(): string {
    return 'shape';
  }

  /**
   * Update all shape data (like ShapeRenderer pattern)
   */
  updateData(shapeDataArray: ShapeData[]): void {
    // Clear existing entities
    this.clear();

    // Create new entities from data array
    shapeDataArray.forEach(shapeData => {
      try {
        const entity = this.createFromJson(shapeData);
        this.addEntity(entity);
      } catch (error) {
        console.warn('Failed to load shape:', shapeData, error);
      }
    });

    // Render all new entities
    this.renderAll();
  }


  /**
   * Update shape properties (compatible with ShapeRenderer API)
   */
  updateShapeProperties(
    shapeId: string,
    properties: {
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }
  ): void {
    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    const shapeData = entity.getShapeData() as any;

    // Update shape data
    if (properties.fill !== undefined) shapeData.fill = properties.fill;
    if (properties.stroke !== undefined) shapeData.stroke = properties.stroke;
    if (properties.strokeWidth !== undefined) shapeData.strokeWidth = properties.strokeWidth;

    // Update entity and re-render
    entity.updateShapeData(shapeData);

    // Emit update event
    if (this.eventBus) {
      this.eventBus.emit('shape-update-property', {
        id: shapeId,
        properties,
        shapeData: convertShapeDataToJson(shapeData)
      });
    }
  }

  /**
   * Update text properties (compatible with ShapeRenderer API)
   */
  updateTextProperties(
    shapeId: string,
    properties: {
      fontSize?: number;
      fontFamily?: string;
      fontStyle?: string;
    }
  ): void {
    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    const shapeData = entity.getShapeData() as any;
    if (shapeData.type !== ShapeType.TEXT) return;

    // Update text properties in shape data
    if (properties.fontSize !== undefined) shapeData.fontSize = properties.fontSize;
    if (properties.fontFamily !== undefined) shapeData.fontFamily = properties.fontFamily;
    if (properties.fontStyle !== undefined) shapeData.fontStyle = properties.fontStyle;

    // Update entity and re-render
    entity.updateShapeData(shapeData);

    // Emit update event
    if (this.eventBus) {
      this.eventBus.emit('shape-update-property', {
        id: shapeId,
        properties,
        shapeData: convertShapeDataToJson(shapeData)
      });
    }
  }


  // ============================================================================
  // Preview Methods
  // ============================================================================


  // ============================================================================
  // Utility Methods
  // ============================================================================

  private getShapeID(type: ShapeType): number {
    return Date.now() + Math.floor(Math.random() * 1000);
  }

  // [COMMAND PATTERN]
  public restoreState(entity: ShapeEntity, state: State): void {
    const entityState = state.entity;

    // 1. Handle Dimensions Manually (Shape specific)
    if (entityState?.dimensions) {
      const updateData: any = {};

      // Map generic dimensions to ShapeData properties
      if (entityState.dimensions.width !== undefined) updateData.width = entityState.dimensions.width;
      if (entityState.dimensions.height !== undefined) updateData.height = entityState.dimensions.height;
      if (entityState.dimensions.radius !== undefined) updateData.radius = entityState.dimensions.radius;
      if (entityState.dimensions.radiusX !== undefined) updateData.radiusX = entityState.dimensions.radiusX;
      if (entityState.dimensions.radiusY !== undefined) updateData.radiusY = entityState.dimensions.radiusY;

      // Update ShapeData triggers internal render/recreation of the group
      if (Object.keys(updateData).length > 0) {
        entity.updateShapeData(updateData);
      }
    }

    // 2. Re-attach the (potentially new) group to current layer context
    this.renderEntity(entity);

    // 3. Prepare State for Super (Exclude dimensions to avoid double update)
    // We clone the state structure safely
    const stateForSuper: State = {
      ...state,
      entity: state.entity ? {
        ...state.entity,
        dimensions: undefined // Prevent super from touching dimensions
      } : undefined
    };

    // 4. Delegate remaining restoration (Position, Rotation, Opacity, Group Attrs)
    super.restoreState(entity, stateForSuper);
  }

  // [COMMAND PATTERN]
  private commitTransformCommand(entity: ShapeEntity, group: Konva.Group): void {
    if (this.backupState) {
      const childrenAttrs = group.getChildren().map(child => child.toObject().attrs);
      const shapeData = entity.getShapeData() as any;

      const newState: State = {
        entity: {
          position: { x: shapeData.x, y: shapeData.y },
          rotation: shapeData.rotation || 0,
          dimensions: {
            width: (shapeData as any).width,
            height: (shapeData as any).height,
            radius: (shapeData as any).radius,
            radiusX: (shapeData as any).radiusX,
            radiusY: (shapeData as any).radiusY
          },
        },
        groupAttrs: group.toObject().attrs,
        childrenAttrs: childrenAttrs
      };

      const command = new TransformEntityCommand(
        this,
        entity,
        this.backupState,
        newState
      );
      Invoker.getInstance().addToHistory(command);
      this.backupState = null;
    }
  }
}

