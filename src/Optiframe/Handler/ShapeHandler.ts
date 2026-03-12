import Konva from 'konva';
import { EntityHandler } from './EntityHandler';
import { HandlerRegistry } from './HandlerRegistry';
import { ShapeEntity } from '../Entity/ShapeEntity';
import { ShapeData, ShapeType, ShapeDrawConfig, MetaData } from '../Types';
import { Point } from '../Utils';
import { initMetaData, MathUtils } from '../Utils';
import * as THREE from 'three';
import { BaseItem, Category } from '../../Services';
import { NewFormatItem, AnnotationData } from '../../FloorPlan/types/Data';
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
      HandlerRegistry.getInstance().register(Category.SHAPE, ShapeHandler.instance);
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


  private itemToShapeData(item: BaseItem | NewFormatItem): ShapeData {
    // Basic defaults
    const id = typeof item.id === 'string' ? parseInt(item.id) : item.id;
    let shapeData: any = {
      id,
      identifier: `shape_${id}`,
      type: ShapeType.RECT_STROKE,
      // Default placeholder values
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      stroke: '#000000',
      strokeWidth: 2,
      fill: 'transparent',
      draggable: true,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      meta: initMetaData(id)
    };

    // Extract data from NewFormatItem if available
    const annotation = (item as any).annotation as AnnotationData | undefined;

    if (annotation) {
      // 1. Handle Type mapping if possible (e.g. from attributes or specific field)
      const attrs = (item as any).attributes || {};

      // Check attributes first, then annotation properties
      if (attrs.stroke) shapeData.stroke = attrs.stroke;
      if (attrs.strokeWidth) shapeData.strokeWidth = attrs.strokeWidth;
      if (attrs.fill) shapeData.fill = attrs.fill;

      // Determine Shape Type
      if (attrs.type) {
        shapeData.type = attrs.type as ShapeType;
      } else if (annotation.item_type) {
        // Map annotation types if needed, otherwise rely on default or specific field
        // e.g. "Line" -> ShapeType.LINE
        // For now, assume attributes.type is the source of truth for ShapeType enum
      }

      // 3. Handle Transform (Position, Rotation, Scale)
      // Critical fix for coordinate mapping: Apply 3D -> 2D transform logic from RoomHandler
      if (annotation.transform) {
        const matrix = new THREE.Matrix4().fromArray(annotation.transform);

        // Apply Mirror Matrix (Scale 1, 1, -1) to match RoomEntity logic for 3D->2D
        // This is crucial for correct Z-coordinate mapping (which becomes Y in 2D)
        const mirrorMatrix = new THREE.Matrix4().makeScale(1, 1, -1);
        matrix.premultiply(mirrorMatrix);

        const position = new THREE.Vector3();
        const quaternion = new THREE.Quaternion();
        const scale = new THREE.Vector3();
        matrix.decompose(position, quaternion, scale);

        const euler = new THREE.Euler().setFromQuaternion(quaternion);

        // Map 3D -> 2D
        shapeData.x = position.x;
        shapeData.y = position.z; // Map 3D Z to 2D Y

        // Rotation around Y-axis (up) in 3D corresponds to 2D rotation
        shapeData.rotation = THREE.MathUtils.radToDeg(-euler.y);

        shapeData.scaleX = scale.x;
        shapeData.scaleY = scale.z; // Map 3D Z-scale to 2D Y-scale
      }

      // 4. Handle Dimensions & Points based on ShapeType
      if (annotation.dimensions && annotation.dimensions.length >= 2) {
        shapeData.width = annotation.dimensions[0];
        // height maps to depth (Z) in 3D usually? Or Y? Assume Z (index 2) or Y (index 1) depending on mapping.
        // Given 3D->2D mapping (Y->Z), dimensions[2] corresponds to 2D height (Z-axis length).
        shapeData.height = annotation.dimensions[2] || annotation.dimensions[1];
      }

      // Specific shape handling
      const type = shapeData.type as ShapeType;
      if (type === ShapeType.CIRCLE_STROKE || type === ShapeType.CIRCLE_FILL) {
        if (annotation.dimensions && annotation.dimensions.length > 0) {
          shapeData.radius = annotation.dimensions[0] / 2;
        }
      } else if (type === ShapeType.OVAL_STROKE || type === ShapeType.OVAL_FILL) {
        if (annotation.dimensions && annotation.dimensions.length >= 2) {
          shapeData.radiusX = annotation.dimensions[0] / 2;
          shapeData.radiusY = (annotation.dimensions[2] || annotation.dimensions[1]) / 2;
        }
      } else if (type === ShapeType.LINE || type === ShapeType.ARROW || type === ShapeType.TRIANGLE_STROKE || type === ShapeType.TRIANGLE_FILL || type === ShapeType.FREE_DRAW) {
        if (annotation.polygonCorners) {
          // Convert to flat array of [x, y]
          // Assuming polygonCorners are [x, z] or [x, y] consistent with 2D plane
          shapeData.points = annotation.polygonCorners.flatMap((p: number[]) => [p[0], p[1] || 0]);
        }
      }
    }

    // Fallback: Check standard BaseItem attributes if not covered
    const standardAttrs = (item as any).attributes;
    if (standardAttrs) {
      if (standardAttrs.x !== undefined) shapeData.x = standardAttrs.x;
      if (standardAttrs.y !== undefined) shapeData.y = standardAttrs.y;
      if (standardAttrs.width !== undefined) shapeData.width = standardAttrs.width;
      if (standardAttrs.height !== undefined) shapeData.height = standardAttrs.height;
      if (standardAttrs.rotation !== undefined) shapeData.rotation = standardAttrs.rotation;
      if (standardAttrs.points !== undefined) shapeData.points = standardAttrs.points;
    }

    return shapeData as ShapeData;
  }

  createFromJson(json: any): ShapeEntity {
    const shapeData = json as ShapeData;
    return new ShapeEntity(shapeData);
  }

  deleteEntity(identifier: string): boolean {
    const success = super.deleteEntity(identifier);
    if (success) {
      if (this.selectedIds.has(identifier)) {
        this.selectedIds.delete(identifier);

        // Clean up transformer if the deleted entity was selected
        if (this.selectedIds.size === 0) {
          this.destroyTransformer();
        } else {
          this.updateTransformer();
        }
      }
    }
    return success;
  }

  removeEntity(identifier: string): boolean {
    const success = super.removeEntity(identifier);
    if (success) {
      if (this.selectedIds.has(identifier)) {
        this.selectedIds.delete(identifier);

        // Clean up transformer if the removed entity was selected
        if (this.selectedIds.size === 0) {
          this.destroyTransformer();
        } else {
          this.updateTransformer();
        }
      }
    }
    return success;
  }

  // ============================================================================
  // Simple Drawing Methods - based on ShapeRenderer approach
  // ============================================================================

  enableDrawing(config: ShapeDrawConfig): void {
    // Enable drawing mode
    this.isDrawingMode = true;
    this.config = config;
  }

  disableDrawing(): void {
    // Disable drawing mode
    this.isDrawingMode = false;
    this.config = null;
  }

  isDrawingEnabled(): boolean {
    return this.isDrawingMode;
  }

  // setShapesListening(listening: boolean): void {
  //   if (!this.konvaGroup) return;

  //   // Find all shapes and set listening
  //   const shapes = this.konvaGroup.find('Shape');
  //   shapes.forEach(shape => {
  //     shape.listening(listening);
  //   });

  //   this.konvaGroup.getLayer()?.batchDraw();
  // }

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

  /**
   * Get unique ID for shape
   */
  getShapeID(type: ShapeType): number {
    return Math.floor(Date.now() + Math.random() * 1000);
  }

  createShapeEntityFromPoints(startPoint: Point, endPoint: Point): ShapeEntity {
    const shapeData = this.createShapeDataFromPoints(startPoint, endPoint);
    const entity = new ShapeEntity(shapeData);
    this.addEntity(entity);
    this.render(entity);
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
  public render(entity: ShapeEntity): void {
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
    // Listen on GROUP because Transformer is attached to group!
    shapeGroup.on('transformstart', () =>
      this.handleTransformStart(shapeData.identifier, shapeGroup)
    );
    shapeGroup.on('transform', () =>
      this.handleTransform(shapeData.identifier, shapeGroup)
    );
    shapeGroup.on('transformend', () =>
      this.handleTransformEnd(shapeData.identifier, shapeGroup)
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
      this.render(entity);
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

  public clearSelection(): void {
    this.selectedIds.clear();
    this.destroyTransformer();
  }

  public destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
    if (this.konvaLayer) {
      this.konvaLayer.batchDraw();
    }
  }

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
    } else if (entity && ((entity.category as any) === ShapeType.CIRCLE_STROKE || (entity.category as any) === ShapeType.CIRCLE_FILL)) {
      // For Circle: Only show corners (to imply uniform scaling)
      enabledAnchors = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
    } else {
      // For Rect/Oval: Show all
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

      // Force keepRatio for Circles
      keepRatio: entity && ((entity.category as any) === ShapeType.CIRCLE_STROKE || (entity.category as any) === ShapeType.CIRCLE_FILL),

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

  // [COMMAND PATTERN]
  handleTransformStart(shapeId: string, node: Konva.Group | Konva.Shape): void {
    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    // Ensure we are working with the GROUP
    const group = (node instanceof Konva.Group) ? node : node.getParent() as Konva.Group;
    if (!group) return;
    const shapeData = entity.getShapeData();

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
      },
      groupAttrs: group.toObject().attrs,
    };
  }

  handleTransform(shapeId: string, node: Konva.Group | Konva.Shape): void {
    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    const group = (node instanceof Konva.Group) ? node : node.getParent() as Konva.Group;
    if (!group) return;

    // Enforce uniform scaling for Circles
    if ((entity.category as any) === ShapeType.CIRCLE_STROKE || (entity.category as any) === ShapeType.CIRCLE_FILL) {
      const scaleX = group.scaleX();
      const scaleY = group.scaleY();

      // If scales differ, enforce the larger one (or just sync them)
      if (Math.abs(scaleX - scaleY) > 0.001) {
        // Use the maximum scale to grow, or just sync to X if X changed.
        // Konva Transformer usually updates both if we drag a corner, but if we drag a side...
        // Let's take the max magnitude to be safe and intuitive
        const maxScale = Math.max(Math.abs(scaleX), Math.abs(scaleY));
        const signX = scaleX < 0 ? -1 : 1;
        const signY = scaleY < 0 ? -1 : 1;

        // Apply uniform scale
        group.scaleX(maxScale * signX);
        group.scaleY(maxScale * signY);
      }
    }
  }

  handleTransformEnd(shapeId: string, node: Konva.Group | Konva.Shape): void {
    if (!this.eventBus) return;

    const entity = this.entities.getByIdentifier(shapeId);
    if (!entity) return;

    const shapeData = entity.getShapeData() as any;

    // Ensure we are working with the GROUP
    const group = (node instanceof Konva.Group) ? node : node.getParent() as Konva.Group;
    if (!group) return;

    // Default transform handling: update ShapeData with Group transforms
    const transform = {
      x: group.x(),
      y: group.y(),
      rotation: group.rotation(),
      scaleX: group.scaleX(),
      scaleY: group.scaleY(),
    };

    // Update internal data
    shapeData.x = transform.x;
    shapeData.y = transform.y;
    shapeData.rotation = transform.rotation;
    shapeData.scaleX = transform.scaleX;
    shapeData.scaleY = transform.scaleY;
    const category = entity.category.toString();
    switch (category) {
      case ShapeType.RECT_STROKE:
      case ShapeType.RECT_FILL:
        shapeData.width = shapeData.width * transform.scaleX;
        shapeData.height = shapeData.height * transform.scaleY;
        shapeData.scaleX = 1;
        shapeData.scaleY = 1;
        break;
      case ShapeType.CIRCLE_STROKE:
      case ShapeType.CIRCLE_FILL:
        (shapeData as any).radius = (shapeData as any).radius * transform.scaleX;
        shapeData.scaleX = 1;
        shapeData.scaleY = 1;
        break;
      case ShapeType.OVAL_STROKE:
      case ShapeType.OVAL_FILL:
        (shapeData as any).radiusX = (shapeData as any).radiusX * transform.scaleX;
        (shapeData as any).radiusY = (shapeData as any).radiusY * transform.scaleY;
        shapeData.scaleX = 1;
        shapeData.scaleY = 1;
        break;
      case ShapeType.TRIANGLE_STROKE:
      case ShapeType.TRIANGLE_FILL:
      case ShapeType.LINE:
      case ShapeType.ARROW:
      case ShapeType.FREE_DRAW:
        if ((shapeData as any).points) {
          const points = (shapeData as any).points;
          for (let i = 0; i < points.length; i++) {
            if (i % 2 === 0) {
              points[i] *= transform.scaleX;
            } else {
              points[i] *= transform.scaleY;
            }
          }
          shapeData.scaleX = 1;
          shapeData.scaleY = 1;
        }
        break;
      case ShapeType.TEXT:
        (shapeData as any).width = (shapeData as any).width * transform.scaleX;
        (shapeData as any).fontSize = (shapeData as any).fontSize * transform.scaleY;
        shapeData.scaleX = 1;
        shapeData.scaleY = 1;
        break;
      default:
        break;
    }

    // [BUG FIX] Reset Group Scale to 1 to avoid double scaling (Visual Jump)
    // We have already baked the scale into the ShapeData dimensions/points above.
    group.scaleX(1);
    group.scaleY(1);

    // Immediately update the visual Konva Shape to match the new dimensions/points
    // This prevents the visual from momentarily being "scaled data + scaled group"
    const shape = group.findOne((node: Konva.Node) => node instanceof Konva.Shape) as Konva.Shape;
    if (shape) {
      if (shape instanceof Konva.Rect) {
        shape.width((shapeData as any).width);
        shape.height((shapeData as any).height);
      } else if (shape instanceof Konva.Circle) {
        shape.radius((shapeData as any).radius);
      } else if (shape instanceof Konva.Ellipse) {
        shape.radiusX((shapeData as any).radiusX);
        shape.radiusY((shapeData as any).radiusY);
      } else if (shape instanceof Konva.Line) {
        shape.points((shapeData as any).points);
      } else if (shape instanceof Konva.Text) {
        shape.width((shapeData as any).width);
        shape.fontSize((shapeData as any).fontSize);
      }
    }

    // Emit event with updated data
    this.eventBus.emit('shape-transformed', {
      shapeId,
      transform,
      shape: group,
      shapeData: convertShapeDataToJson(shapeData as any)
    });

    // [BUG FIX] Force update transformer to match new shape size
    // Because we reset group scale to 1, transformer might still think it wraps the old size
    if (this.transformer) {
      this.transformer.forceUpdate();
    }

    this.commitTransformCommand(entity, group);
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
      shapeCategory: shapeData.category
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
   * Override restoreState to ensure ShapeData is updated with group transformations (scale/rotation)
   */
  restoreState(entity: ShapeEntity, state: State): void {
    // NOTE: We intentionally do NOT call super.restoreState() here.
    // The base class applies groupAttrs to entity.group in-place, which is correct,
    // but then we need to also sync shapeData without calling entity.updateShapeData()
    // because updateShapeData() calls entity.render() which destroys the existing group
    // and creates a detached replacement — causing the shape to disappear from the canvas.

    const shapeData = entity.getShapeData() as any;

    // 1. Restore Position into shapeData
    if (state.entity?.position) {
      shapeData.x = state.entity.position.x;
      shapeData.y = state.entity.position.y;
    }

    // 2. Restore Rotation into shapeData
    if (state.entity?.rotation !== undefined) {
      shapeData.rotation = state.entity.rotation;
    } else if (state.groupAttrs?.rotation !== undefined) {
      shapeData.rotation = state.groupAttrs.rotation;
    } else {
      shapeData.rotation = 0;
    }

    // 3. Restore Scale into shapeData (always baked to 1 after handleTransformEnd,
    //    but old state snapshots may carry 1 as well — default to 1 if missing)
    shapeData.scaleX = state.groupAttrs?.scaleX ?? 1;
    shapeData.scaleY = state.groupAttrs?.scaleY ?? 1;

    // 4. Restore baked dimensions/points into shapeData
    if (state.entity?.dimensions) {
      const dims = state.entity.dimensions;
      if (dims.width !== undefined) shapeData.width = dims.width;
      if (dims.height !== undefined) shapeData.height = dims.height;
      if (dims.radius !== undefined) shapeData.radius = dims.radius;
      if (dims.radiusX !== undefined) shapeData.radiusX = dims.radiusX;
      if (dims.radiusY !== undefined) shapeData.radiusY = dims.radiusY;
    }
    if (state.entity?.nodes) {
      shapeData.points = JSON.parse(JSON.stringify(state.entity.nodes));
    }

    // 5. Apply all restored attrs directly onto the existing Konva group — no destroy/recreate.
    const group = entity.group;
    if (group) {
      // Apply group-level transform attrs (position, rotation, scale)
      group.x(shapeData.x);
      group.y(shapeData.y);
      group.rotation(shapeData.rotation);
      group.scaleX(shapeData.scaleX);
      group.scaleY(shapeData.scaleY);

      // Apply restored dimensions directly to the inner Konva shape
      const shape = group.findOne((node: Konva.Node) => node instanceof Konva.Shape) as Konva.Shape;
      if (shape) {
        if (shape instanceof Konva.Rect) {
          shape.width(shapeData.width);
          shape.height(shapeData.height);
        } else if (shape instanceof Konva.Circle) {
          shape.radius(shapeData.radius);
        } else if (shape instanceof Konva.Ellipse) {
          shape.radiusX(shapeData.radiusX);
          shape.radiusY(shapeData.radiusY);
        } else if (shape instanceof Konva.Line || shape instanceof Konva.Arrow) {
          if (shapeData.points) shape.points(shapeData.points);
        } else if (shape instanceof Konva.Text) {
          shape.width(shapeData.width);
          if (shapeData.fontSize !== undefined) shape.fontSize(shapeData.fontSize);
        }
      }

      this.konvaLayer?.batchDraw();
    } else {
      // Fallback: group was lost (e.g. entity was deleted then restored), do a full re-render
      this.render(entity);
    }

    // 6. Refresh transformer if this entity is currently selected
    if (this.transformer && this.selectedIds.has(entity.identifier)) {
      this.transformer.forceUpdate();
    }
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
            radiusY: (shapeData as any).radiusY,
            // Add scale to dimensions if not present elsewhere, 
            // but usually IUndo state might not track scale explicitly in dimensions?
          },
          // Important: If State doesn't track scale, we need to add it or rely on it being in 'entity' properties if custom
        },
        groupAttrs: {
          ...group.toObject().attrs,
          scaleX: shapeData.scaleX,
          scaleY: shapeData.scaleY
        },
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

