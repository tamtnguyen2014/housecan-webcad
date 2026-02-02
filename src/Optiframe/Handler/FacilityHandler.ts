import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { EntityHandler } from './EntityHandler';
import { FacilityEntity, RoomEntity } from '../Entity';
import { Point2D, MathUtils } from '../Utils';
import { State } from '../Properties/IUndo';
import Konva from 'konva';
import * as THREE from 'three';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { BaseItem, FacilityItem, Category } from '../../Services';
import { RoomHandler } from './RoomHandler';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { GridHelper } from '../../FloorPlan/presentation/helpers/GridHelper';
import { SnapHandler } from './SnapHandler';
/**
 * Base Handler class cho tất cả Facility handlers (Stair, Fitting, Equipment, ...)
 * Cung cấp các hàm chung cho facility entities
 */
export abstract class FacilityHandler extends EntityHandler<FacilityEntity> {
  protected snapThreshold: number = ViewerConfig.NODE.SNAP_DISTANCE;

  // Snap properties
  protected gridHelper?: GridHelper;
  protected snapHandler: SnapHandler;
  protected isSnapActive: boolean = true;

  // Snap indicator
  private snapIndicator: Konva.Circle | null = null;

  constructor() {
    super();
    this.snapHandler = new SnapHandler(EventBus.getInstance());
  }

  // ============================================================================
  // Rendering Context Setup
  // ============================================================================

  setRenderingContext(
    eventBus: EventBus,
    scale: number,
    konvaGroup: Konva.Group,
    konvaLayer: Konva.Layer
  ): void {
    super.setRenderingContext(eventBus, scale, konvaGroup, konvaLayer);

    // Setup click listener riêng cho FacilityHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const handlerName = this.constructor.name;
      const eventName = `click.clearFacilitySelection.${handlerName}`;
      stage.off(eventName);
      stage.on(eventName, (e: Konva.KonvaEventObject<MouseEvent>) => {
        const target = e.target;
        const targetType = target.getType();

        // Check xem có phải entity group không
        let isEntityGroup = false;
        if (target instanceof Konva.Group && target.id()) {
          const targetId = target.id();
          isEntityGroup = this.entities.items.some(entity => entity.identifier === targetId);
        }

        // Nếu click vào Stage/Layer (vùng trống) và không phải entity group
        if ((targetType === 'Stage' || targetType === 'Layer') && !isEntityGroup) {
          if (this.selectedIds.size > 0) {
            this.clearSelection();
          }
        }
      });
    }

  }

  /**
   * Set GridHelper để sử dụng snap logic
   */
  public setGridHelper(gridHelper: GridHelper): void {
    console.log('[FACILITY] setGridHelper called for', this.constructor.name);
    this.gridHelper = gridHelper;
    this.snapHandler.setSnapHelper(gridHelper.getSnapHelper());
    console.log('[FACILITY] SnapHandler configured with SnapHelper');
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  /**
   * Override render để attach event handlers cho facility entity
   */
  render(entity: FacilityEntity, callback?: () => void): void {
    // Gọi parent render để thực hiện render cơ bản
    super.render(entity, callback);

    // Attach event handlers cho facility group sau khi đã được add vào konvaGroup
    // Sử dụng setTimeout để đảm bảo group đã được add vào konvaGroup
    setTimeout(() => {
      // Tìm group bằng id hoặc identifier
      let entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (!entityGroup && entity.id) {
        entityGroup = this.konvaGroup?.findOne(`#${entity.id}`) as Konva.Group;
      }
      // Fallback: tìm bằng cách duyệt qua children
      if (!entityGroup && this.konvaGroup) {
        const children = this.konvaGroup.getChildren();
        entityGroup = children.find((child) => {
          if (child instanceof Konva.Group) {
            return child.id() === entity.identifier || child.id() === String(entity.id);
          }
          return false;
        }) as Konva.Group;
      }

      if (entityGroup) {
        // Update entity.group reference
        entity.group = entityGroup;
        // Đảm bảo group có id đúng
        if (entityGroup.id() !== entity.identifier) {
          entityGroup.id(entity.identifier);
        }
        // Đặt facility luôn ở phía trước room (z-order)
        entityGroup.moveToTop();

        // Respect locked state
        if ((entity as any).locked) {
          entityGroup.draggable(false);
        } else {
          // Default draggable if not locked (or explicit true if needed, typically handled by setEntitiesDraggable logic or default)
          // But if we re-render, we might need to restore it. 
          // Typically setEntitiesDraggable handles global state. 
          // Individual lock override global state.
        }

        this.setupFacilityEventHandlers(entityGroup, entity);
        this.attachContainmentHandlers(entityGroup, entity);

        setTimeout(() => {
          // Lấy position từ entity để detect containment khi render
          const position = entity.getPosition();
          if (position) {
            this.detectEntityContainment(position, entity);
          }
        }, 0);
      } else {
        console.warn('[FACILITY HANDLER] Cannot find facility group after render:', {
          identifier: entity.identifier,
          id: entity.id,
          konvaGroupChildren: this.konvaGroup?.getChildren().length || 0
        });
      }
    }, 0);
  }

  /**
   * Create FacilityEntity from position and FacilityItem
   * @param position - position of the entity
   * @param item - FacilityItem
   * @returns FacilityEntity
   */
  abstract createFromPosition(position: Point2D, item: FacilityItem): FacilityEntity;

  // ============================================================================
  // Room Interaction Events
  // ============================================================================

  /**
   * Setup event handlers cho facility group
   * Note: EntityHandler đã attach dragmove và dragend cho containment detection
   * Các class con có thể override để thêm logic riêng
   */
  protected setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    // Remove existing handlers to avoid duplicates
    facilityGroup.off('click');
    facilityGroup.off('dragstart');
    facilityGroup.off('dragmove');
    facilityGroup.off('dragend');
    facilityGroup.off('contextmenu');
    facilityGroup.off('dblclick');
    facilityGroup.off('mousedown');

    // [SNAP] Set dragBoundFunc để snap facility đến điểm grid gần nhất
    facilityGroup.draggable(true);
    facilityGroup.dragBoundFunc((pos) => {
      // Snap tắt → di chuyển tự do
      if (!this.snapHandler.canSnap()) {
        return pos;
      }

      // Get stage to handle zoom scale and offset
      const stage = facilityGroup.getStage();
      if (!stage) {
        return pos;
      }

      // Apply snap with stage transformation using SnapHelper
      const snapHelper = this.snapHandler.getSnapHelper();
      if (!snapHelper) {
        return pos;
      }

      // [SNAP BY CENTER] Snap theo tâm group (giống Room)
      // pos đã là center position của group, snap trực tiếp
      const snappedCenter = snapHelper.applySnapWithStageTransform(pos, stage, false, facility.category);

      return snappedCenter;
    });

    // Attach click handler to group
    facilityGroup.on('mousedown', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleMouseDown(e, facility);
    });

    // Attach click handler to group
    facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, facility);
    });

    facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, facility);
    });

    // Override dragmove để thêm logic riêng (có thể snap to wall)
    facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, facility);
    });

    // Override dragend để thêm logic riêng
    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, facility);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, facility);
    });

    // Handle double click - emit entity info but keep transformer
    facilityGroup.on('dblclick', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleDoubleClick(e, facility);
    });
  }

  /**
   * Handle mousedown event
   * Select facility immediately when pressed (if not already selected)
   * This fixes the issue where transformer doesn't appear during drag
   */
  protected handleMouseDown(
    e: Konva.KonvaEventObject<MouseEvent>,
    facility: FacilityEntity
  ): void {
    // Nếu có phím Ctrl/Meta thì để click handler xử lý (multi-select)
    if (e.evt.ctrlKey || e.evt.metaKey) {
      return;
    }

    // Chỉ xử lý Left Click (button 0)
    if (e.evt.button !== 0) {
      return;
    }

    if (!this.selectionEnabled) {
      return;
    }

    e.cancelBubble = true;

    const { identifier } = facility;

    // Nếu facility chưa được select thì select ngay lập tức
    if (!this.selectedIds.has(identifier)) {
      // Clear selection của handler này trước
      this.clearSelection();

      // Emit event để clear selection của tất cả handlers khác
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });

      this.selectedIds.add(identifier);
      const facilityData = convertEntityToJson(facility);
      this.emitSelectedEvent(identifier, facilityData);

      // Select ngay lập tức và hiện transformer
      this._updateTransformer();

      this.konvaGroup?.getLayer()?.batchDraw();
    }
  }

  /**
   * Handle click event
   * Các class con có thể override để thêm logic riêng
   */
  protected handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    facility: FacilityEntity
  ): void {
    e.cancelBubble = true;

    if (!this.selectionEnabled) {
      return;
    }

    const { identifier } = facility;
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      // If clicking on already selected entity (and it's the only one selected), do nothing
      // Transformer should remain visible
      if (this.selectedIds.has(identifier) && this.selectedIds.size === 1) {
        return;
      }

      // Clear selection của handler này trước
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(identifier)) {
        this.clearSelection();
      }

      // Emit event để clear selection của tất cả handlers khác
      // Chỉ emit khi không có Ctrl pressed (single select mode)
      this.eventBus?.emit('clear-all-other-selections', {
        handlerId: this.constructor.name,
        excludeHandler: this.constructor.name,
      });
    }

    if (this.selectedIds.has(identifier)) {
      // Only deselect if Ctrl is pressed (multi-select mode)
      if (isCtrlPressed) {
        this.selectedIds.delete(identifier);
        this.emitDeselectedEvent(identifier);
      }
    } else {
      this.selectedIds.add(identifier);
      const facilityData = convertEntityToJson(facility);
      this.emitSelectedEvent(identifier, facilityData);
    }

    // Update transformer
    this._updateTransformer();
  }

  /**
   * Handle double click event
   * Emit entity-double-clicked event but keep transformer (don't clear selection)
   */
  protected handleDoubleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    facility: FacilityEntity
  ): void {
    e.cancelBubble = true;

    // Emit entity-double-clicked event with entity info
    // But don't change selection state or clear transformer
    const facilityData = convertEntityToJson(facility);
    const parentEntity = this.getParentEntity(facility);
    const parentEntityJson = parentEntity ? convertEntityToJson(parentEntity) : null;

    this.eventBus?.emit('entity-double-clicked', {
      entityId: facility.identifier,
      entityData: facilityData,
      category: facility.category,
      parentEntity: parentEntityJson,
    });
  }

  /**
   * Handle drag start
   * Các class con có thể override để thêm logic riêng
   */
  protected handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    if (!this.selectionEnabled) {
      e.evt.preventDefault();
      return;
    }
    const facilityGroup = e.target as Konva.Group;
    const facilityId = facilityGroup.id() || facility.identifier;
    const facilityEntity = this.entities.items.find((f) => f.identifier === facilityId);

    if (facilityEntity) {
      // Find main node (facility-image or plain Image/Rect)
      const mainNode = facilityGroup.findOne('.facility-image') || facilityGroup.findOne('Image') || facilityGroup.findOne('Rect');

      // Capture all children attributes for restoration
      const childrenAttrs = facilityGroup.getChildren().map(child => child.toObject().attrs);

      this.backupState = {
        entity: {
          position: facilityEntity.center,
          rotation: facilityEntity.rotation || 0,
          dimensions: {
            width: facilityEntity.width,
            height: facilityEntity.height
          }
        },
        groupAttrs: facilityGroup.toObject().attrs,
        childrenAttrs: childrenAttrs
      };
    }
    facilityGroup.setAttr('startPos', { x: facilityGroup.x(), y: facilityGroup.y() });
  }

  /**
   * Handle drag move
   * Các class con có thể override để thêm logic riêng (ví dụ: snap to wall)
   */
  protected handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    // Lấy mouse point từ stage (đã được xử lý từ getStagePosition)
    const mousePoint = this.getMousePointFromEvent(e);
    if (mousePoint) {
      this.detectEntityContainment(mousePoint, facility);
    }

  }

  /**
   * Handle drag end
   * Các class con có thể override để thêm logic riêng
   */
  protected handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    const facilityGroup = e.target as Konva.Group;
    const facilityId = facilityGroup.id() || facility.identifier;
    const facilityEntity = this.entities.items.find((f) => f.identifier === facilityId);

    if (!facilityEntity) return;

    // Update transform và rotation từ group
    facilityEntity.updateTransformAndRotation(facilityGroup);

    // Detect containment với mouse point
    const mousePoint = this.getMousePointFromEvent(e);
    if (mousePoint) {
      this.detectEntityContainment(mousePoint, facilityEntity);
    }

    // [COMMAND PATTERN]
    if (this.backupState) {
      const mainNode = facilityGroup.findOne('.facility-image') || facilityGroup.findOne('Image') || facilityGroup.findOne('Rect');
      this.commitTransformCommand(facilityEntity, facilityGroup, mainNode as Konva.Image | Konva.Rect);
    }

    // Lấy position để emit event
    const position = facilityEntity.getPosition();
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return;
    }

    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    const nextContainerId = roomEntity?.identifier ?? null;
    // Emit event để notify outside
    this.emitDataChangedEvent(facility.id, facility);
    this.emitMovedEvent(
      facilityId,
      position.x,
      position.y,
      facilityGroup.rotation(),
      facilityEntity,
      nextContainerId
    );
  }

  // ============================================================================
  // Selection & Transformer
  // ============================================================================

  /**
   * Clear all selections
   */
  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      // Clear selectedIds
      this.selectedIds.clear();

      // Destroy transformer
      this.destroyTransformer();

      // Batch draw để update UI
      this.konvaLayer?.batchDraw();

      // Emit facility-specific deselected event
      this.emitDeselectedEvent(null);

      // Emit generic entity-deselected event
      this.eventBus?.emit('entity-deselected', {
        entityId: null,
      });
    }
  }

  /**
   * Refresh transformer state
   */
  public refreshTransformer(): void {
    // Check if any selected facility is locked
    const isAnyLocked = Array.from(this.selectedIds).some(id => {
      const entity = this.entities.items.find(f => f.identifier === id);
      return entity && (entity as any).locked;
    });

    if (isAnyLocked) {
      console.log('[FacilityHandler] Locked facilities selected, updating transformer to locked state');
    }

    this._updateTransformer();
  }

  /**
   * Update transformer for selected facility
   * Các class con có thể override để customize transformer behavior
   */
  protected _updateTransformer(): void {
    this.destroyTransformer();
    if (this.selectedIds.size === 1) {
      const facilityId = this.selectedIds.values().next().value;
      if (!facilityId) {
        return;
      }
      const facilityExists = this.entities.items.find((f) => f.identifier === facilityId);
      if (!facilityExists) {
        this.selectedIds.delete(facilityId);
        return;
      }

      // Check locked state
      const isLocked = (facilityExists as any).locked;
      if (isLocked) {
        // Continue to create transformer, but it will be configured as locked (no anchors)
        console.log(`[FacilityHandler._updateTransformer] Facility is locked, showing locked transformer.`);
      }

      // Tìm group bằng nhiều cách
      let facilityGroup = this.konvaGroup?.findOne(`#${facilityId}`) as Konva.Group;
      if (!facilityGroup && facilityExists.group) {
        facilityGroup = facilityExists.group;
      }
      if (!facilityGroup && facilityExists.id) {
        facilityGroup = this.konvaGroup?.findOne(`#${facilityExists.id}`) as Konva.Group;
      }
      // Fallback: tìm bằng cách duyệt qua children
      if (!facilityGroup && this.konvaGroup) {
        const children = this.konvaGroup.getChildren();
        facilityGroup = children.find((child) => {
          if (child instanceof Konva.Group) {
            return child.id() === facilityId || child.id() === String(facilityExists.id);
          }
          return false;
        }) as Konva.Group;
      }

      if (facilityGroup) {
        const targetNode = this.findTransformerTargetNode(facilityGroup);

        if (targetNode) {
          this.createTransformer(targetNode, facilityGroup, facilityExists);
        } else {
          console.warn('[FACILITY TRANSFORMER] Target node not found in facility group', {
            facilityId,
            groupChildren: facilityGroup.children.map((child) => ({
              type: child.className,
              name: child.name(),
              id: child.id(),
            })),
          });

          // Retry after a short delay in case image is still loading
          setTimeout(() => {
            if (this.selectedIds.has(facilityId)) {
              const retryTargetNode = this.findTransformerTargetNode(facilityGroup);
              if (retryTargetNode) {
                this.createTransformer(retryTargetNode, facilityGroup, facilityExists);
              }
            }
          }, 100);
        }
      } else {
        console.warn('[FACILITY TRANSFORMER] Facility group not found');
      }
    }

    // Trigger redraw after transformer update
    this.konvaGroup?.getLayer()?.batchDraw();
  }


  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Find target node for transformer
   * Các class con có thể override để tìm node khác nhau
   */
  protected findTransformerTargetNode(facilityGroup: Konva.Group): Konva.Node | null {
    // Tìm image trong facility group bằng name 'facility-image'
    let targetNode: Konva.Image | Konva.Rect | null = null;
    targetNode = facilityGroup.findOne((node: Konva.Node) => node.name() === 'facility-image') as Konva.Image | null;

    // Fallback: tìm bất kỳ Image node nào
    if (!targetNode) {
      targetNode = facilityGroup.findOne('Image') as Konva.Image | null;
    }

    // Fallback: tìm bất kỳ Rect hoặc Image nào trong children (recursive search)
    if (!targetNode) {
      const children = facilityGroup.getChildren();
      const found = children.find((child) => {
        if (child instanceof Konva.Rect || child instanceof Konva.Image) {
          return true;
        }
        // Nếu là Group, tìm trong children của nó
        if (child instanceof Konva.Group) {
          const nestedImage = child.findOne('Image') as Konva.Image | null;
          if (nestedImage) {
            return true;
          }
        }
        return false;
      });

      if (found) {
        if (found instanceof Konva.Rect || found instanceof Konva.Image) {
          targetNode = found;
        } else if (found instanceof Konva.Group) {
          targetNode = found.findOne('Image') as Konva.Image | null;
        }
      }
    }

    return targetNode;
  }

  /**
   * Create transformer for facility
   * Các class con có thể override để customize transformer config
   */
  protected createTransformer(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const isLocked = (facility as any).locked;
    const snapHandler = this.snapHandler;

    this.transformer = new Konva.Transformer({
      nodes: [targetNode],
      keepRatio: isLocked ? false : this.shouldKeepRatio(),
      borderDash: [3, 3],
      rotateEnabled: isLocked ? false : this.shouldEnableRotation(),
      rotationSnaps: this.rotationSnaps,
      rotationSnapTolerance: 10,
      centeredScaling: false,
      flipEnabled: false,
      enabledAnchors: isLocked ? [] : undefined, // undefined implies default (all enabled for the shape type) or handled by default
      resizeEnabled: !isLocked,
      // [SNAP] Snap transformer anchors to grid when resizing
      anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
        // Only apply snap if snap is active
        if (!snapHandler.canSnap()) {
          console.log('[FACILITY SNAP] Anchor snap is OFF');
          return newAbsPos;
        }

        // Get SnapHelper directly
        const snapHelper = snapHandler.getSnapHelper();
        if (!snapHelper) {
          return newAbsPos;
        }

        // Pass category to SnapHelper (window/fitting use 1/8, stair uses current value)
        const snapped = snapHelper.findNearestSnapPoint(newAbsPos, 90, false, facility.category);
        console.log('[FACILITY SNAP] Anchor snapped:', { category: facility.category, original: newAbsPos, snapped });
        return snapped || newAbsPos;
      },
    });

    this.transformer.on('transformstart', () => {
      // [COMMAND PATTERN] Capture Start State - SNAPSHOT MODE
      const childrenAttrs = facilityGroup.getChildren().map(child => child.toObject().attrs);

      this.backupState = {
        entity: {
          position: facility.center,
          rotation: facility.rotation || 0,
          dimensions: {
            width: facility.width,
            height: facility.height
          }
        },
        groupAttrs: facilityGroup.toObject().attrs,
        childrenAttrs: childrenAttrs
      };
    });

    this.transformer.on('transformend', () => {
      this.handleTransformEnd(targetNode, facilityGroup, facility);
    });

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    if (layer) {
      layer.add(this.transformer);
      this.transformer.forceUpdate();
      this.transformer.moveToTop();
      layer.batchDraw();
    } else {
      console.warn('[FACILITY TRANSFORMER] Layer not found, cannot add transformer');
    }
  }

  /**
   * Handle transform end
   * Các class con có thể override để customize transform behavior
   */
  protected handleTransformEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const facilityId = facility.id;
    const facilityIdentifier = facility.identifier;
    const facilityInData = this.entities.items.find((f) => f.identifier === facilityIdentifier);
    if (!facilityInData) {
      return;
    }

    // Update entity dimensions
    // Update entity dimensions and rotation
    // Update entity dimensions and rotation
    if (targetNode instanceof Konva.Rect || targetNode instanceof Konva.Image) {
      if (Math.abs(targetNode.scaleX() - 1) > 0.001 || Math.abs(targetNode.scaleY() - 1) > 0.001) {
        this.handleResize(targetNode, facilityGroup, facility, facilityInData);
      } else {
        this.handleRotate(targetNode, facilityGroup, facility);
      }
    }

    //Use facilityInData (which has updated dimensions)
    this.emitDataChangedEvent(facilityId, facilityInData);
    // Emit resized event
    this.emitResizedEvent(facilityIdentifier, facilityInData);

    targetNode.getLayer()?.batchDraw();
  }

  protected handleResize(
    targetNode: Konva.Rect | Konva.Image,
    facilityGroup: Konva.Group,
    facility: FacilityEntity,
    facilityInData: FacilityEntity
  ): void {
    const node = targetNode;
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();

    // 1. Calculate the current world center of the node (before resetting scales)
    const localNodeCenter = { x: node.width() / 2, y: node.height() / 2 };
    const worldCenter = node.getAbsoluteTransform().point(localNodeCenter);

    // 2. Calculate this world center's position in the group's current local space
    const localCenterInGroup = facilityGroup.getAbsoluteTransform().invert().point(worldCenter);

    // 3. Move the group origin to the new world center
    facilityGroup.setAbsolutePosition(worldCenter);

    // 4. Shift all children back locally to maintain their world positions
    facilityGroup.getChildren().forEach((child) => {
      // Skip transformer if it's mistakenly a child
      if (child.className === 'Transformer') return;
      child.x(child.x() - localCenterInGroup.x);
      child.y(child.y() - localCenterInGroup.y);
    });

    const newWidth = node.width() * Math.abs(scaleX);
    const newHeight = node.height() * Math.abs(scaleY);

    // Update BOTH facilityInData AND facility (they are different references!)
    facilityInData.width = newWidth;
    facilityInData.height = newHeight;
    facility.width = newWidth;
    facility.height = newHeight;

    node.scaleX(1);
    node.scaleY(1);

    if (node instanceof Konva.Rect) {
      node.width(newWidth);
      node.height(newHeight);
    } else if (node instanceof Konva.Image) {
      node.width(newWidth);
      node.height(newHeight);

      // Update offset if it's being used to center the image
      if (node.offsetX()) {
        node.offsetX(newWidth / 2);
      }
      if (node.offsetY()) {
        node.offsetY(newHeight / 2);
      }
    }

    // 5. Sync entity data with group's new position
    facilityInData.updateTransformAndRotation(facilityGroup);
    facility.updateTransformAndRotation(facilityGroup);

    // [COMMAND PATTERN]
    this.commitTransformCommand(facilityInData, facilityGroup, node);
  }

  protected handleRotate(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity,
  ) {
    const rect = targetNode as Konva.Rect;

    const groupRotation = facilityGroup.rotation();
    const rectRotation = rect.rotation();

    // Calculate total rotation and normalize to -180 -> 180
    let totalRotation = (-groupRotation + rectRotation) % 360;
    if (totalRotation > 180) {
      totalRotation -= 360;
    } else if (totalRotation <= -180) {
      totalRotation += 360;
    }

    const transformMatrix = facility.transform;

    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();

    if (transformMatrix) {
      transformMatrix.decompose(position, quaternion, scale);
    } else {
      position.set(rect.x(), 0, -rect.y());
      scale.set(1, 1, 1);
    }

    // Convert to radians and handle coordinate system difference (negate for ThreeJS Y-axis if needed to match base)
    // Assuming consistency with FacilityEntity is desired:
    // const newRotationRad = (currentRotation * Math.PI) / 180;
    const newRotationRad = THREE.MathUtils.degToRad(totalRotation);

    const newQuaternion = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      newRotationRad
    );

    // Sync entity data with group's new position/rotation
    // This helper updates center, rotation, AND the transform matrix based on the group
    facility.updateTransformAndRotation(facilityGroup);

    // Sync other instance if needed
    const facilityInData = this.entities.items.find((f) => f.identifier === facility.identifier);
    if (facilityInData && facilityInData !== facility) {
      facilityInData.updateTransformAndRotation(facilityGroup);
    }
    const finalEntity = facilityInData || facility;

    // [COMMAND PATTERN]
    this.commitTransformCommand(finalEntity, facilityGroup, targetNode);
  }

  /**
   * Helper to remove properties from startState that are:
   * 1. Missing in newState (meaning they are not tracked by this operation)
   * 2. Unchanged (equal in both states)
   * Operates directly on this.transformStartState
   */
  /**
   * Helper to Commit Transform Command
   * 1. Extract Current State (from Image or Fallback)
   * 2. Prune Redundant Old State
   * 3. Create & Dispatch Command
   */
  protected commitTransformCommand(
    entity: FacilityEntity,
    group: Konva.Group,
    targetNode: Konva.Node | null,
  ): void {
    if (!this.backupState) return;

    const imageNode = targetNode && targetNode.hasName('facility-image') ? targetNode : group.findOne('.facility-image');

    // Construct New State - SNAPSHOT MODE
    const newState: State = {
      entity: {
        position: entity.center,
        rotation: entity.rotation || 0,
        dimensions: { width: entity.width, height: entity.height },
      },
      groupAttrs: group.toObject().attrs,
      childrenAttrs: imageNode ? [imageNode.toObject().attrs] : []
    };

    // No pruning for SNAPSHOT mode as we want full integrity

    // Create & Dispatch Command
    const command = new TransformEntityCommand(
      this,
      entity,
      this.backupState,
      newState
    );

    Invoker.getInstance().addToHistory(command);
    this.backupState = null;
  }



  /**
   * Handle context menu
   * Abstract method - các class con phải implement
   */
  protected abstract handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void;


  /**
   * Tìm điểm snap gần nhất trên wall
   * Các class con có thể sử dụng method này nếu cần snap to wall
   */
  protected findNearestWallSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null
  ): { x: number; y: number; rotation: number } | null {
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return null;
    }

    const rooms = (roomHandler as any).entities?.items;
    if (!rooms) {
      return null;
    }

    if (!rooms || rooms.length === 0) return null;

    let minDistance = this.snapThreshold;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier !== roomId) continue;
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;

      // Nếu room là scan data (load từ JSON), sử dụng transform từ roomEntity.transform
      // Nếu room là vẽ mới (isScanData = false), sử dụng transform từ Konva group (transform mới nhất từ drag event)

      // let roomTransform = roomEntity.transform;

      // if (roomEntity.isScanData) {
      // Room load từ JSON: sử dụng transform từ roomEntity.transform trực tiếp
      // Không cần lấy từ Konva group vì transform đã được set đúng từ JSON
      // roomTransform = roomEntity.transform;
      // } else if (roomEntity.group) {
      //   // Room vẽ mới: lấy transform từ Konva group - đây là transform mới nhất khi room move
      //   const roomGroup = roomEntity.group as Konva.Group;
      //   const groupPos = roomGroup.position();

      //   const groupRotation = roomGroup.rotation();
      // Tạo transform matrix từ Konva group transform
      // Sử dụng cùng cách tạo transform như trong RoomHandler để đảm bảo nhất quán
      // const newTransform = new THREE.Matrix4();
      // newTransform.makeRotationY((groupRotation * Math.PI) / 180);
      // newTransform.setPosition(groupPos.x, 0, -groupPos.y);
      // roomTransform = newTransform;
      // roomTransform.setPosition(groupPos.x, 0, -groupPos.y);
      // }

      // Extract transform data từ transform matrix
      // let transformData = MathUtils.extractTransformData(
      //   roomTransform.toArray ? roomTransform.toArray() : roomTransform
      // );
      // if (roomEntity.isScanData) {
      // transformData = roomEntity.transform;
      // }
      // Long  fix fitting move when room move
      const transformData = roomEntity.transform;
      // End fix

      // // Transform polygon từ local coordinate sang world coordinate
      // // Polygon là local coordinate (không đổi), transform là world coordinate transform (thay đổi khi room move)
      // let transformedPolygon = roomPolygon.map((p: Point2D) => {
      //   const radians = (transformData.rotation * Math.PI) / 180;
      //   const cos = Math.cos(radians);
      //   const sin = Math.sin(radians);

      //   // Rotate point trong local coordinate
      //   const rotatedX = p.x * cos - p.y * sin;
      //   const rotatedY = p.x * sin + p.y * cos;

      //   // Translate sang world coordinate
      //   // Lưu ý: world coordinate có trục ngang là y, trục dọc là x
      //   // transformData.posX là x (trục dọc), transformData.posZ là y (trục ngang) nhưng đã được negate trong transform
      //   return {
      //     x: rotatedX + transformData.posX,
      //     y: rotatedY + transformData.posZ,
      //   };
      // });
      // if (roomEntity.isScanData) {
      //   transformedPolygon = MathUtils.applyTransform(
      //     roomPolygon,
      //     roomEntity.transform || []
      //   );
      // }

      // Long fix fitting move when room move
      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );
      // End fix

      for (let i = 0; i < transformedPolygon.length; i++) {
        const startPoint = transformedPolygon[i];
        const endPoint = transformedPolygon[(i + 1) % transformedPolygon.length];

        const result = MathUtils.pointToLineSegmentDistance(
          pointX,
          pointY,
          startPoint.x,
          startPoint.y,
          endPoint.x,
          endPoint.y
        );

        if (result.distance < minDistance) {
          minDistance = result.distance;
          let dx = endPoint.x - startPoint.x;
          let dy = endPoint.y - startPoint.y;
          if (roomEntity.isScanData) {
            dx = -endPoint.x + startPoint.x;
            dy = -endPoint.y + startPoint.y;
          }
          const wallAngle = Math.atan2(dy, dx) * (180 / Math.PI);
          snapPoint = {
            x: result.point.x,
            y: result.point.y,
            rotation: wallAngle,
          };
        }
      }
    }

    return snapPoint;
  }

  /**
   * Clear all entities
   */
  clear(): void {
    super.clear();
  }

  // ============================================================================
  // Room Containment Detection
  // ============================================================================


  /**
   * Gắn event handlers để detect room containment khi drag entity
   */
  private attachContainmentHandlers(
    entityGroup: Konva.Group,
    entity: FacilityEntity
  ): void {
    // Containment detection sẽ được gọi từ setupFacilityEventHandlers
    // Thông qua dragmove và dragend handlers
  }

  /**
   * Lấy mouse point từ Konva event và convert sang meters (để so sánh với room polygon)
   * Chia cho scale để convert từ pixels sang meters
   * @param e - Konva event object
   * @returns Point2D (meters) hoặc null nếu không lấy được
   */
  protected getMousePointFromEvent(e: Konva.KonvaEventObject<DragEvent>): Point2D | null {
    const stage = e.target.getStage();
    if (!stage) {
      return null;
    }

    const pointer = stage.getPointerPosition();
    if (!pointer) {
      return null;
    }

    const transform = stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    // Chia cho scale để convert từ pixels sang meters (để so sánh với room polygon)
    return {
      x: localPos.x / this.scale,
      y: -localPos.y / this.scale
    };
  }

  /**
   * Detect room containment cho facility entity
   * @param mousePoint - Mouse point đã được xử lý từ getStagePosition() (stage coordinates)
   * @param entity - FacilityEntity cần detect containment
   */
  protected detectEntityContainment(
    mousePoint: Point2D,
    entity: FacilityEntity
  ): void {
    // Lazy load RoomHandler một cách an toàn
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return;
    }

    const roomEntity = roomHandler.findRoomContainingPoint(mousePoint.x, mousePoint.y);

    const nextContainerId = roomEntity?.identifier ?? null;
    // Check previous container directly from entity.parentIdentifier
    const previousContainerId = (entity && 'parentIdentifier' in entity)
      ? ((entity as any).parentIdentifier || null)
      : null;

    // Skip if container hasn't changed
    if (previousContainerId === nextContainerId) {
      return;
    }

    // Update parentIdentifier
    if (entity && 'parentIdentifier' in entity) {
      (entity as any).parentIdentifier = nextContainerId || '';
    }
    if (entity && roomEntity) {
      (entity as any).project_room_id = roomEntity.metaData.project_room_id?.toString() || null;
    }

    if (this.eventBus && roomEntity) {
      const roomMetadata = this.extractRoomMetadata(roomEntity);
      console.log('Container detected:', roomMetadata);
      this.eventBus.emit('entity-container-detected', {
        id: entity.identifier,
        category: entity.category,
        entityName: entity.name,
        position: { x: mousePoint.x, y: mousePoint.y },
        container: roomMetadata,
      });
    }
  }

  // ============================================================================
  // Abstract Methods - các class con phải implement
  // ============================================================================

  /**
   * Get parent entity from parent identifier
   */
  protected getParentEntity(facility: FacilityEntity): RoomEntity | null {
    if (!facility.parentIdentifier) {
      return null;
    }
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return null;
    }
    return roomHandler.getEntity(facility.parentIdentifier) || null;
  }

  /**
   * Emit selected event - unified entity-selected event for all entities
   */
  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    const entity = this.getEntity(identifier);
    const entityJson = entity ? convertEntityToJson(entity) : facilityData;
    const parentEntity = entity && entity instanceof FacilityEntity ? this.getParentEntity(entity) : null;
    const parentEntityJson = parentEntity ? convertEntityToJson(parentEntity) : null;

    // Emit unified entity-selected event
    this.eventBus?.emit('entity-selected', {
      entityId: identifier,
      entityData: entityJson,
      category: entity?.category || facilityData?.category,
      parentEntity: parentEntityJson,
    });
  }

  /**
   * Emit deselected event
   * Abstract method - các class con phải implement với event name riêng
   */
  protected abstract emitDeselectedEvent(identifier: string | null): void;

  /**
   * Emit moved event
   * Abstract method - các class con phải implement với event name riêng
   */
  protected abstract emitMovedEvent(
    facilityId: string,
    x: number,
    y: number,
    rotation: number,
    facility: FacilityEntity,
    roomId: string | null
  ): void;

  protected emitDataChangedEvent(facilityId: number, facility: FacilityEntity, isCreated: boolean = false): void {
    const facilityData = convertEntityToJson(facility);
    const payload = {
      facilityId: facilityId,
      facilityData: facilityData,
      isCreated: isCreated,
    }

    this.eventBus?.emit('facility-data-changed', payload);
  }


  /**
   * Emit resized event
   * Abstract method - các class con phải implement với event name riêng
   */
  protected abstract emitResizedEvent(facilityId: string, facility: FacilityEntity): void;

  /**
   * Should keep ratio when transforming
   * Các class con có thể override để customize
   */
  protected shouldKeepRatio(): boolean {
    return true;
  }

  /**
   * Should enable rotation when transforming
   * Các class con có thể override để customize
   */
  protected shouldEnableRotation(): boolean {
    return true;
  }

}