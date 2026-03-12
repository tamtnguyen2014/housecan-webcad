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
import { updateFacilityAABB } from '../Utils/DrawingUtils';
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



        this.setupFacilityEventHandlers(entityGroup, entity);
        this.attachContainmentHandlers(entityGroup, entity);

        // Respect locked state (MUST apply after setupFacilityEventHandlers which resets draggable)
        if ((entity as any).locked) {
          entityGroup.draggable(false);
          // Also set other properties if needed (e.g. listening)
          // setObjectsBlockingMode typically sets listening to true even if locked.
        } else {
          // Default draggable if not locked
        }

        setTimeout(() => {
          const position = entity.getPosition();
          if (position) {
            this.detectEntityContainment({ x: position.x / 100, y: position.y / 100 }, entity);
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

      // // [STAIR EDGE SNAP] Khi drag stair
      // if (facility.category === 'stair') {
      //   const options = {
      //     width: facility.width,
      //     height: facility.height,
      //     isEdgeSnap: false
      //   };
      //   return snapHelper.applySnapWithStageTransform(pos, stage, facility.category, options);
      // } else {
      //   // [SNAP BY CENTER] Snap theo tâm group (giống Room)
      //   return snapHelper.applySnapWithStageTransform(pos, stage, facility.category);
      // }
      const options = {
        width: facility.width,
        height: facility.height,
        isEdgeSnap: false
      };
      return snapHelper.applySnapWithStageTransform(pos, stage, facility.category, options);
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
    console.log("Facility clicked: ", facility)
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
    const facilityGroup = e.target as Konva.Group;
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return;
    }

    const roomEntity = roomHandler.findRoomContainingPoint(facilityGroup.x(), facilityGroup.y());
    ;
    if (roomEntity && this.isBoundingBoxInsideRoomComplete(facility, roomEntity)) {
      // [SNAP] Snap to wall if possible (without rotation)
      this.applySnapToWallForGroup(
        facilityGroup,
        facility.parentIdentifier || null,
        false
      );

      // Lấy mouse point từ stage (đã được xử lý từ getStagePosition)
      const mousePoint = this.getMousePointFromEvent(e);
      if (mousePoint) {
        this.detectEntityContainment(mousePoint, facility);
      }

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
    // if (roomEntity) {
    //   // [SNAP] Apply final snap to ensure precision
    //   this.applySnapToWallForGroup(
    //     facilityGroup,
    //     facilityEntity.parentIdentifier || null,
    //     false
    //   );
    // }
    const nextContainerId = roomEntity?.identifier ?? null;
    if (facility && roomEntity) {
      (facility as any).project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
    }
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
   * Apply snap to wall for facility group.
   * Based on FittingHandler logic but DOES NOT rotate the facility to match wall.
   */
  /**
   * Apply snap to wall for facility group.
   * Checks multiple points (center, edges, corners) to find the best snap.
   */
  public applySnapToWallForGroup(
    group: Konva.Group,
    roomId: string | null,
    isPreview: boolean = false,
    mousePosition?: { x: number; y: number }
  ): void {
    // 1. Normalize Center to View Coordinates (Pixels)
    let groupX = group.x();
    let groupY = group.y();

    // If preview, use mousePosition but Convert to Pixels to be consistent
    if (isPreview && mousePosition) {
      groupX = mousePosition.x * 100;
      groupY = -mousePosition.y * 100;
    }

    const rotation = group.rotation();
    const scaleX = group.scaleX();
    const scaleY = group.scaleY();

    // 2. Get Width/Height (View Units)
    let width = group.width();
    let height = group.height();

    // Try to get from Entity for better accuracy
    const entityId = group.id() || group.attrs.identifier;
    const entity = this.entities.getByIdentifier(entityId);
    const rect = group.findOne('.facility-aabb');
    // if (entity) {
    //   width = entity.width;
    //   height = entity.height;
    // } else {
    //   // Fallback: try children
    //   const rect = group.findOne('.facility-aabb');

    if (rect) {
      width = rect.width();
      height = rect.height();
    }
    // }

    // 3. Define Probe Points (Local Offsets)
    const halfW = (width * Math.abs(scaleX)) / 2;
    const halfH = (height * Math.abs(scaleY)) / 2;

    const points = [
      // { x: 0, y: 0 },             // Center
      { x: -halfW, y: 0 },        // Left Mid
      { x: halfW, y: 0 },         // Right Mid
      { x: 0, y: -halfH },        // Top Mid
      { x: 0, y: halfH },         // Bottom Mid
      { x: -halfW, y: -halfH },   // Top-Left
      { x: halfW, y: -halfH },    // Top-Right
      { x: halfW, y: halfH },     // Bottom-Right
      { x: -halfW, y: halfH }     // Bottom-Left
    ];

    // 4. Find Best Snap
    let bestSnapPoint: { x: number, y: number } | null = null;
    let minDiff = Infinity;
    let bestDelta = { x: 0, y: 0 };
    let snapType = 'none'; // 'corner' or 'wall'
    let snapRotation = 0;

    // Pre-calc rotation
    const rad = (rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    let rotationObject = null;
    let ptSnap = [];
    for (let i = 0; i < points.length; i++) {
      const pt = points[i];
      // Transform offset to World
      const offsetX = pt.x * cos - pt.y * sin;
      const offsetY = pt.x * sin + pt.y * cos;
      const probeX = groupX + offsetX;
      const probeY = groupY + offsetY;


      // Check Corner Snap FIRST (High Priority)
      // Use a larger threshold for corners to make them "magnetic"
      const cornerSnap = this.findNearestCornerSnapPoint(probeX, probeY, roomId);
      if (cornerSnap) {
        const dx = cornerSnap.x - probeX;
        const dy = cornerSnap.y - probeY;
        const dist = Math.sqrt(dx * dx + dy * dy);

        // If we found a corner snap, and it's better than previous corner snaps, take it
        // Or if we haven't found a corner snap yet.
        // We prioritize corner snaps over wall snaps unless the wall snap is significantly closer (which shouldn't happen if we want corner priority)
        if (dist < minDiff || snapType === 'wall') {
          if (snapType !== 'corner' || dist < minDiff) {
            minDiff = dist;
            bestSnapPoint = cornerSnap;
            bestDelta = { x: dx, y: dy };
            snapType = 'corner';
          }
        }
      }

      // Check Wall Snap (Only if no corner snap found for this point, or to compete?)
      if (snapType !== 'corner') {
        let wallSnap = this.findNearestWallSnapPoint(probeX, probeY, roomId);
        const roomHandler = RoomHandler.getInstance();
        const room = roomHandler.getEntity(roomId ?? '');
        if (wallSnap) {
          snapRotation = wallSnap.rotation;
          ptSnap.push(i);
          const dx = wallSnap.x - probeX;
          const dy = wallSnap.y - probeY;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < minDiff) {
            minDiff = dist;
            bestSnapPoint = wallSnap;
            bestDelta = { x: dx, y: dy };
            snapType = 'wall';
          }
        }
      }
    }

    console.log('[DEBUG SNAP] Best snap delta:', bestDelta, 'Type:', snapType, 'Rotation:', rotationObject);

    // 5. Apply Best Snap
    if (bestSnapPoint) {
      const roomHandler = RoomHandler.getInstance();
      const room = roomHandler.getEntity(roomId ?? '');
      if (rotationObject === null && snapRotation !== group.rotation() && snapType === 'wall' && ptSnap.length === 3) {
        if (ptSnap.includes(4) && ptSnap.includes(7)) {
          if (room?.isScanData) {
            rotationObject = snapRotation + 90;
          } else {
            rotationObject = snapRotation - 90;
          }
        } else if (ptSnap.includes(5) && ptSnap.includes(6)) {
          if (room?.isScanData) {
            rotationObject = snapRotation - 90;
          } else {
            rotationObject = snapRotation + 90;
          }
        } else if (ptSnap.includes(4) && ptSnap.includes(5)) {
          if (room?.isScanData) {
            rotationObject = snapRotation;
          } else {
            rotationObject = snapRotation - 180;
          }

        } else if (ptSnap.includes(6) && ptSnap.includes(7)) {
          if (room?.isScanData) {
            rotationObject = snapRotation - 180;
          } else {
            rotationObject = snapRotation;
          }
        }
      }

      // Apply rotation FIRST if snapping to wall
      if (rotationObject !== null && snapType === 'wall') {
        // Set absolute rotation to align with wall
        group.rotation(rotationObject);
      }

      // Then apply position
      group.position({
        x: groupX + bestDelta.x,
        y: groupY + bestDelta.y
      });
      group.getLayer()?.batchDraw();
    } else if (isPreview && mousePosition) {
      // If no snap, update to mouse pos
      group.position({ x: groupX, y: groupY });
      group.getLayer()?.batchDraw();
    } else {
      group.rotation(0);
    }
  }

  /**
   * Find nearest corner (vertex) snap point.
   */
  protected findNearestCornerSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null
  ): { x: number; y: number } | null {
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) return null;
    const rooms = (roomHandler as any).entities?.items;
    if (!rooms) return null;

    let minDistance = this.snapThreshold; // Slightly larger threshold for corners to prioritize them
    let snapPoint = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier !== roomId) continue;
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;
      const transformData = roomEntity.transform;
      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );

      // Get wall thickness
      let wallThickness = 10; // Default fallback
      if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
        wallThickness = roomEntity.wallEntities[0].height || roomEntity.wallEntities[0].thickness || 10;
      }
      const halfThickness = (wallThickness / this.scale) / 2;

      for (let i = 0; i < transformedPolygon.length; i++) {
        const vertex = transformedPolygon[i];

        // Get adjacent vertices to calculate wall directions
        const prevVertex = transformedPolygon[(i - 1 + transformedPolygon.length) % transformedPolygon.length];
        const nextVertex = transformedPolygon[(i + 1) % transformedPolygon.length];

        // Calculate vectors for the two walls meeting at this corner
        const wall1Dx = vertex.x - prevVertex.x;
        const wall1Dy = vertex.y - prevVertex.y;
        const wall1Length = Math.sqrt(wall1Dx * wall1Dx + wall1Dy * wall1Dy);

        const wall2Dx = nextVertex.x - vertex.x;
        const wall2Dy = nextVertex.y - vertex.y;
        const wall2Length = Math.sqrt(wall2Dx * wall2Dx + wall2Dy * wall2Dy);

        if (wall1Length > 0 && wall2Length > 0) {
          // Normalize wall vectors
          const wall1NormX = wall1Dx / wall1Length;
          const wall1NormY = wall1Dy / wall1Length;
          const wall2NormX = wall2Dx / wall2Length;
          const wall2NormY = wall2Dy / wall2Length;

          // Calculate perpendicular vectors (pointing outward from room)
          let perp1X, perp1Y, perp2X, perp2Y;
          perp1X = -wall1NormY;
          perp1Y = wall1NormX;
          perp2X = -wall2NormY;
          perp2Y = wall2NormX;

          // Average the two perpendicular vectors to get corner offset direction
          const avgPerpX = (perp1X + perp2X) / 2;
          const avgPerpY = (perp1Y + perp2Y) / 2;
          const avgPerpLength = Math.sqrt(avgPerpX * avgPerpX + avgPerpY * avgPerpY);

          if (avgPerpLength > 0) {
            // Normalize average perpendicular
            const normAvgPerpX = avgPerpX / avgPerpLength;
            const normAvgPerpY = avgPerpY / avgPerpLength;

            // Always snap to INNER corner (inside the room)
            // Inner corner is offset in the NEGATIVE perpendicular direction
            const innerCorner = {
              x: vertex.x - normAvgPerpX * halfThickness,
              y: vertex.y - normAvgPerpY * halfThickness
            };

            // Calculate distance to inner corner
            const dx = innerCorner.x - pointX;
            const dy = innerCorner.y - pointY;
            const cornerDist = Math.sqrt(dx * dx + dy * dy);

            if (cornerDist < minDistance) {
              minDistance = cornerDist;
              snapPoint = innerCorner;
            }
          }
        }
      }
    }
    return snapPoint;
  }

  /**
   * Check if the facility's bounding box is completely inside the room
   * Uses parent-relative coordinates to work correctly regardless of Stage Zoom/Pan.
   * @param facilityEntity - The facility entity
   * @param room - The room entity
   */
  protected isBoundingBoxInsideRoomComplete(facilityEntity: FacilityEntity, room: RoomEntity): boolean {
    const layer = this.konvaLayer;
    const facilityGroup = layer?.findOne(`#${facilityEntity.identifier}`) as Konva.Group;

    if (!facilityGroup || !room.polygon || room.polygon.length < 3) {
      return false;
    }

    // 1. Get AABB node
    const aabbNode = facilityGroup.findOne('.facility-aabb') as Konva.Rect;
    if (!aabbNode) return false;

    // 2. Get AABB corners in PARENT coordinates (stable world coordinates)
    // Relative to parent ensures these coordinates match the room's parent-relative coordinates
    const parentSpaceRect = aabbNode.getClientRect({ relativeTo: facilityGroup.getParent() as Konva.Container });

    // Shrink slightly for floating point tolerance (0.5 pixel for safety)
    const tolerance = 0.05;
    const corners = [
      { x: parentSpaceRect.x + tolerance, y: parentSpaceRect.y + tolerance },
      { x: parentSpaceRect.x + parentSpaceRect.width - tolerance, y: parentSpaceRect.y + tolerance },
      { x: parentSpaceRect.x + parentSpaceRect.width - tolerance, y: parentSpaceRect.y + parentSpaceRect.height - tolerance },
      { x: parentSpaceRect.x + tolerance, y: parentSpaceRect.y + parentSpaceRect.height - tolerance }
    ];

    // 3. Get Room Polygon in the SAME PARENT coordinates
    // room.getPolygonPoints() is the most reliable way to get world points
    let roomPolygon = room.getPolygonPoints();
    if (!roomPolygon) {
      roomPolygon = MathUtils.applyTransform(room.polygon, room.transform);
    }

    // 4. STEP 1: All Corners must be inside
    const allCornersInside = corners.every(corner => this.isPointInPolygon(corner, roomPolygon));
    if (!allCornersInside) return false;

    // 5. STEP 2: No AABB edges should intersect with Room edges
    for (let i = 0; i < corners.length; i++) {
      const p1 = corners[i];
      const p2 = corners[(i + 1) % corners.length];

      for (let j = 0; j < roomPolygon.length; j++) {
        const r1 = roomPolygon[j];
        const r2 = roomPolygon[(j + 1) % roomPolygon.length];

        if (MathUtils.lineIntersectsLine(p1.x, p1.y, p2.x, p2.y, r1.x, r1.y, r2.x, r2.y)) {
          return false; // Intersection found
        }
      }
    }

    return true;
  }

  /**
   * Check if a point is inside a polygon using Ray Casting algorithm
   * @param point - Point to check {x, y}
   * @param polygon - Array of points {x, y} forming the polygon
   */
  protected isPointInPolygon(point: { x: number; y: number }, polygon: Point2D[]): boolean {
    return MathUtils.isPointInPolygon(point, polygon);
  }

  /**
   * Check if a snap point is inside a facility's bounding box
   * @param snapPoint - The point to check (in world coordinates/pixels)
   * @param facilityGroup - The facility group to check against
   * @returns true if the point is inside the facility, false otherwise
   */
  protected isInsideFacility(
    snapPoint: { x: number; y: number },
    facilityGroup: Konva.Group
  ): boolean {
    // Get facility position and rotation
    const groupX = facilityGroup.x();
    const groupY = facilityGroup.y();
    const rotation = facilityGroup.rotation();
    const scaleX = facilityGroup.scaleX();
    const scaleY = facilityGroup.scaleY();

    // Get facility dimensions
    let width = facilityGroup.width();
    let height = facilityGroup.height();

    // Try to get from entity for better accuracy
    const entityId = facilityGroup.id() || facilityGroup.attrs.identifier;
    const entity = this.entities.getByIdentifier(entityId);
    if (entity) {
      width = entity.width;
      height = entity.height;
    } else {
      // Fallback: try children
      const rect = facilityGroup.findOne('.facility-image') || facilityGroup.findOne('Rect') || facilityGroup.findOne('Image');
      if (rect) {
        width = rect.width();
        height = rect.height();
      }
    }

    // Calculate half dimensions (accounting for scale)
    const halfW = (width * Math.abs(scaleX)) / 2;
    const halfH = (height * Math.abs(scaleY)) / 2;

    // Transform snap point from world coordinates to facility's local coordinates
    // 1. Translate to facility's origin
    const translatedX = snapPoint.x - groupX;
    const translatedY = snapPoint.y - groupY;

    // 2. Rotate by negative facility rotation to align with local axes
    const rad = (-rotation * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localX = translatedX * cos - translatedY * sin;
    const localY = translatedX * sin + translatedY * cos;

    // 3. Check if local coordinates are within bounds
    const isInside = Math.abs(localX) <= halfW && Math.abs(localY) <= halfH;

    console.log('[DEBUG isInsideFacility]', {
      snapPoint,
      facilityCenter: { x: groupX, y: groupY },
      rotation,
      dimensions: { width, height, halfW, halfH },
      localPoint: { x: localX, y: localY },
      isInside
    });

    return isInside;
  }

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
      // newAbsPos is in SCREEN coordinates (absolute canvas pixels, includes stage zoom/pan).
      // Grid snap points are in CONTENT coordinates (world pixels, without zoom/pan).
      // Must convert: screen → content → snap → content → screen
      anchorDragBoundFunc: (oldAbsPos, newAbsPos, event) => {
        // Only apply snap if snap is active
        if (!snapHandler.canSnap()) {
          return newAbsPos;
        }

        // Get SnapHelper directly
        const snapHelper = snapHandler.getSnapHelper();
        if (!snapHelper) {
          return newAbsPos;
        }

        // Get stage transform to convert between screen and content coordinates
        const stage = facilityGroup.getStage();
        if (!stage) {
          return newAbsPos;
        }

        const stageScale = stage.scaleX();
        const stagePos = stage.position();

        // Step 1: Convert screen → content (undo zoom/pan)
        const contentPos = {
          x: (newAbsPos.x - stagePos.x) / stageScale,
          y: (newAbsPos.y - stagePos.y) / stageScale,
        };

        // Step 2: Snap in content space
        const gridSize = this.gridHelper?.getGridVisualSize() || 90;
        let snappedContent: { x: number; y: number } | null = null;

        if (facility.category === 'stair') {
          snappedContent = snapHelper.findNearestSnapPoint(
            contentPos,
            gridSize,
            facility.category,
            { isEdgeSnap: true }
          );
        } else {
          snappedContent = snapHelper.findNearestSnapPoint(
            contentPos,
            gridSize,
            facility.category
          );
        }

        if (!snappedContent) {
          return newAbsPos;
        }

        // Step 3: Convert content → screen (re-apply zoom/pan)
        return {
          x: snappedContent.x * stageScale + stagePos.x,
          y: snappedContent.y * stageScale + stagePos.y,
        };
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

    // Update AABB during transformation (rotation/resize)
    this.transformer.on('transform', () => {
      updateFacilityAABB(facilityGroup);
    });

    this.transformer.on('transformend', () => {
      // Update AABB one final time after transformation ends
      updateFacilityAABB(facilityGroup);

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

    let minDistance = 0.4;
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

      // Get wall thickness from room's wall entities
      let wallThickness = 10; // Default fallback
      if (roomEntity.wallEntities && roomEntity.wallEntities.length > 0) {
        // Use thickness from first wall (assuming all walls have same thickness)
        wallThickness = roomEntity.wallEntities[0].height || roomEntity.wallEntities[0].thickness || 10;
      }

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

          // Calculate perpendicular offset to move snap point to wall edge
          // Wall vector: (dx, dy)
          // Perpendicular vector (outward from room): (-dy, dx) normalized
          const wallLength = Math.sqrt(dx * dx + dy * dy);
          if (wallLength > 0) {
            // Normalize perpendicular vector
            let perpX, perpY;
            if (roomEntity.isScanData) {
              perpX = dy / wallLength;
              perpY = -dx / wallLength;
            } else {
              perpX = -dy / wallLength;
              perpY = dx / wallLength;
            }

            // wallThickness is in pixels (e.g., 10), need to convert to world units
            const halfThickness = (wallThickness / this.scale) / 2;

            // Always snap to INNER edge (inside the room)
            // Inner edge is offset in the NEGATIVE perpendicular direction
            const innerEdge = {
              x: result.point.x - perpX * halfThickness,
              y: result.point.y - perpY * halfThickness
            };

            console.log('[DEBUG WALL OFFSET]', {
              wallThickness,
              halfThickness,
              innerEdge,
              centerLine: result.point
            });

            snapPoint = {
              x: innerEdge.x,
              y: innerEdge.y,
              rotation: wallAngle,
            };
          } else {
            // Fallback if wall length is zero
            snapPoint = {
              x: result.point.x,
              y: result.point.y,
              rotation: wallAngle,
            };
          }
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

    // Chuyển mouse position sang tọa độ local của konvaGroup (floorplan space)
    // Nếu konvaGroup bị move/scale, tọa độ này vẫn đảm bảo khớp với bản vẽ
    const transform = (this.konvaGroup || stage).getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    // Chia cho scale để convert từ pixels sang meters (để so sánh với room polygon)
    return {
      x: localPos.x,
      y: -localPos.y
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
    const roomHandler = RoomHandler.getInstance();
    if (!roomHandler) {
      return;
    }

    // Get ALL rooms that contain the current point (handles border/edge overlap cases)
    const candidateRooms = roomHandler.findRoomsContainingPoint(mousePoint.x, mousePoint.y);

    const previousContainerId = (entity && 'parentIdentifier' in entity)
      ? ((entity as any).parentIdentifier || null)
      : null;

    // If the entity already belongs to a room that still contains the point, keep it.
    // This handles the case where an object sits exactly on the shared wall between two rooms.
    let roomEntity: typeof candidateRooms[0] | null = null;
    if (previousContainerId && candidateRooms.length > 0) {
      const previousRoom = candidateRooms.find(r => r.identifier === previousContainerId);
      if (previousRoom) {
        // Old room still contains the point — stay in it, nothing to update
        return;
      }
    }

    // Pick the first candidate (or null if none)
    roomEntity = candidateRooms[0] ?? null;

    const nextContainerId = roomEntity?.identifier ?? null;

    // Skip if container hasn't changed
    if (previousContainerId === nextContainerId) {
      return;
    }

    // Remove entity from the old room's entities collection
    // (_syncParentRoomEntitiesRemove reads entity.parentIdentifier internally)
    if (previousContainerId) {
      this._syncParentRoomEntitiesRemove(entity);
      console.log(`[FacilityHandler] Entity ${entity.identifier} removed from room ${previousContainerId}.entities`);
    }

    // Update parentIdentifier to the new container (or clear if moved outside all rooms)
    if (entity && 'parentIdentifier' in entity) {
      (entity as any).parentIdentifier = nextContainerId || '';
    }
    if (entity && roomEntity) {
      (entity as any).project_room_id = roomEntity.metaData.project_room_id?.toString() || null;
    }

    // Add entity to the new room's entities collection
    if (nextContainerId) {
      this._syncParentRoomEntitiesAdd(entity);
      console.log(`[FacilityHandler] Entity ${entity.identifier} added to room ${nextContainerId}.entities`);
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