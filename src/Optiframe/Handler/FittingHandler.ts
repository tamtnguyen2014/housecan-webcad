// src/Optiframe/Handler/FittingHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { FittingEntity, FacilityEntity, WindowEntity } from '../Entity';
import { HandlerRegistry } from './HandlerRegistry';
import Konva from 'konva';
import * as THREE from 'three';
import { FittingItem, WindowItem } from '../../Services';
import { RoomHandler } from './RoomHandler';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { RoomEntity } from '../Entity';
import { Category } from '../../Services';
import { TransformEntityCommand } from '../../Manager/Command/TransformEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { MathUtils } from '../Utils';

import { IUndo, State } from '../Properties/IUndo';
/**
 * Handler cho FittingEntity
 * Xử lý tạo FittingEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FittingHandler extends FacilityHandler implements IUndo {
  private static instance: FittingHandler | null = null;
  public state: State | null = null;
  private constructor() {
    super();
  }

  // ============================================================================
  // Properties
  // ============================================================================
  private initialImageOffsets: Map<string, { x: number, y: number }> = new Map();

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của FittingHandler
   * @returns FittingHandler instance
   */
  static getInstance(): FittingHandler {
    if (!FittingHandler.instance) {
      FittingHandler.instance = new FittingHandler();
      HandlerRegistry.getInstance().register([Category.FITTING, Category.WINDOW], FittingHandler.instance);
    }
    return FittingHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (FittingHandler.instance) {
      FittingHandler.instance.clear();
      FittingHandler.instance = null;
    }
  }

  render(entity: FittingEntity): void {
    super.render(entity, () => {
      // this.applySnapToWallForGroup(entity.group ?? new Konva.Group(), entity.parentIdentifier || null, false);
    });
    // const fittingGroup = entity.group;
    // if (fittingGroup) {
    //   this.applySnapToWallForGroup(fittingGroup, entity.parentIdentifier || null, false);
    // }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): FittingEntity {
    const fittingEntity = new FittingEntity();
    this.addEntity(fittingEntity);
    this.emitDataChangedEvent(fittingEntity.id, fittingEntity, true);
    return fittingEntity;
  }

  getEntity(identifier: string): FittingEntity | WindowEntity | null {
    return this.entities.getByIdentifier(identifier) as FittingEntity | WindowEntity | null;
  }

  createFromJson(rawData: any, rotation: number): FittingEntity | WindowEntity {
    // Nếu là window, tạo WindowEntity
    if (rawData.category === Category.WINDOW) {
      const windowEntity = new WindowEntity();
      windowEntity.setEntityByItem(rawData);
      return windowEntity;
    }
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(rawData);
    return fittingEntity;
  }

  createFromPosition(position: Point2D, item: FittingItem | WindowItem, newRotation?: number): FittingEntity | WindowEntity {
    let entity: FittingEntity | WindowEntity;

    if (item.category === Category.WINDOW) {
      entity = new WindowEntity();
    } else {
      entity = new FittingEntity();
    }

    entity.setEntityByItem(item as any);
    entity.setPosition(position);

    if (newRotation !== undefined) {
      entity.setRotation(newRotation);
    }

    // Convert stage position to local (meters)
    const localPos = {
      x: position.x / this.scale,
      y: position.y / -this.scale
    };

    // Detect room containment immediately
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler) {
      const roomEntity = roomHandler.findRoomContainingPoint(localPos.x, localPos.y);
      if (roomEntity) {
        entity.project_room_id = roomEntity.attributes.project_room_id || roomEntity.metaData.project_room_id?.toString() || null;
        entity.attributes.project_room_id = entity.project_room_id;
        entity.parentIdentifier = roomEntity.identifier;
        entity.parent = roomEntity;
      }
    }

    this.addEntity(entity);
    this.emitDataChangedEvent(entity.id, entity, true);
    return entity;
  }

  createFromItem(item: FittingItem | WindowItem): FittingEntity | WindowEntity {
    // Nếu là window, tạo WindowEntity
    if (item.category === Category.WINDOW) {
      const windowEntity = new WindowEntity();
      windowEntity.setEntityByItem(item as WindowItem);
      return windowEntity;
    }
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(item as FittingItem);
    return fittingEntity;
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

    // Setup click listener riêng cho FittingHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearFittingSelection';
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

  clearSelection(): void {
    // Gọi super để clear selectedIds và destroy transformer
    super.clearSelection();
  }

  // ============================================================================
  // Override Setup Event Handlers to Pass Specific Entity Type
  // ============================================================================

  /**
   * Override setupFacilityEventHandlers để truyền FittingEntity cụ thể
   */
  // protected setupFacilityEventHandlers(
  //   facilityGroup: Konva.Group,
  //   facility: FacilityEntity
  // ): void {
  //   const fittingEntity = facility as FittingEntity;

  //   // Remove existing handlers to avoid duplicates
  //   facilityGroup.off('click');
  //   facilityGroup.off('dragstart');
  //   facilityGroup.off('dragmove');
  //   facilityGroup.off('dragend');
  //   facilityGroup.off('contextmenu');

  //   // Attach click handler to group
  //   facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
  //     this.handleClick(e, fittingEntity);
  //   });

  //   facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragStart(e, fittingEntity);
  //   });

  //   // Override dragmove để thêm snap to wall logic
  //   facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragMove(e, fittingEntity);
  //   });

  //   // Override dragend để thêm logic riêng cho fitting
  //   facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
  //     this.handleDragEnd(e, fittingEntity);
  //   });

  //   facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
  //     this.handleContextMenu(e, fittingEntity);
  //   });
  // }

  // ============================================================================
  // Override Drag Handlers
  // ============================================================================

  /**
   * Override handleDragStart để capture state cho fitting (bao gồm cả children attrs)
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

    // Capture Start State similar to transformstart
    const rect = facilityGroup.findOne('.main_rect') as Konva.Rect || facilityGroup.findOne('Rect') as Konva.Rect;

    const images = facilityGroup.find('Image') as Konva.Image[];
    const childrenAttrs: { name: string, attrs: any }[] = images.map(img => ({
      name: img.name() || img.id(),
      attrs: img.toObject().attrs
    }));
    // Also include the rect (targetNode) if it's not an image
    if (rect && !(rect instanceof Konva.Image)) {
      childrenAttrs.push({
        name: rect.name() || rect.id(),
        attrs: rect.toObject().attrs
      });
    }

    this.backupState = {
      entity: {
        position: { x: facilityGroup.x(), y: facilityGroup.y() },
        rotation: facilityGroup.rotation(),
        dimensions: {
          width: facility.width,
          height: facility.height
        },
      },
      groupAttrs: facilityGroup.toObject().attrs,
      childrenAttrs: childrenAttrs
    };
    this.state = this.backupState;

    facilityGroup.setAttr('startPos', { x: facilityGroup.x(), y: facilityGroup.y() });
  }

  /**
   * Override handleDragMove để thêm snap to wall logic cho fitting
   */
  protected handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    const fittingGroup = e.target as Konva.Group;

    if (!fittingEntity) return;

    // Sử dụng logic snap to wall chung
    this.applySnapToWallForGroup(
      fittingGroup,
      fittingEntity.parentIdentifier || null,
      false
    );

    // Gọi super để detect containment với mouse point
    super.handleDragMove(e, fittingEntity);
  }

  /**
   * Override handleDragEnd để thêm logic riêng cho fitting
   */
  protected handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    const fittingGroup = e.target as Konva.Group;
    const fittingId = fittingEntity.id;
    const fittingIdentifier = fittingEntity.identifier;

    if (!fittingEntity) return;

    this.applySnapToWallForGroup(fittingGroup, fittingIdentifier, false)

    // // Lấy vị trí mới sau khi drag của group
    // let newGroupX = fittingGroup.x();
    // let newGroupY = fittingGroup.y();
    // let newRotation = fittingGroup.rotation();

    // // Tính vị trí world của rect center (dùng method từ handler)
    // const rectCenterWorld = this.getRectCenterWorldPosition(fittingGroup);

    // // Snap về wall gần nhất nếu có parentIdentifier (room)
    // if (fittingEntity.parentIdentifier) {
    //   // Tìm rect để check xem có rect không
    //   let rect = fittingGroup.findOne('.main_rect') as Konva.Rect;

    //   if (rect) {
    //     // Snap dựa trên rect center
    //     const snapPoint = this.findNearestWallSnapPoint(
    //       rectCenterWorld.x,
    //       rectCenterWorld.y,
    //       fittingEntity.parentIdentifier
    //     );

    //     if (snapPoint) {
    //       // Tính vị trí group từ rect center world position
    //       const groupPos = this.calculateGroupPositionFromRectCenter(
    //         { x: snapPoint.x, y: snapPoint.y },
    //         snapPoint.rotation,
    //         fittingGroup
    //       );

    //       newGroupX = groupPos.x;
    //       newGroupY = groupPos.y;
    //       newRotation = snapPoint.rotation;

    //       fittingGroup.position({ x: newGroupX, y: newGroupY });
    //       fittingGroup.rotation(newRotation);
    //     }
    //   } else {
    //     // Fallback: nếu không có rect, snap group center
    //     const snapPoint = this.findNearestWallSnapPoint(
    //       newGroupX,
    //       newGroupY,
    //       fittingEntity.parentIdentifier
    //     );

    //     if (snapPoint) {
    //       newGroupX = snapPoint.x;
    //       newGroupY = snapPoint.y;
    //       newRotation = snapPoint.rotation;
    //       fittingGroup.position({ x: newGroupX, y: newGroupY });
    //       fittingGroup.rotation(newRotation);
    //     }
    //   }
    // }
    // Update transform và rotation từ group (đã được update position/rotation nếu có snap)
    fittingEntity.updateTransformAndRotation(fittingGroup);
    // Gọi super để detect containment với mouse point
    super.handleDragEnd(e, fittingEntity);

    // Emit moved event
    const roomHandler = RoomHandler.getInstance();
    const position = fittingEntity.getPosition();
    const roomEntity = roomHandler?.findRoomContainingPoint(position.x, position.y);
    if (roomEntity) {
      fittingEntity.project_room_id = roomEntity.attributes.project_room_id
      fittingEntity.attributes.project_room_id = roomEntity.attributes.project_room_id
      fittingEntity.parentIdentifier = roomEntity.identifier
    }
    const nextContainerId = roomEntity?.identifier ?? null;
    if (fittingEntity.isScanData) {
      fittingEntity.isScanData = false
    }

    // [COMMAND PATTERN]
    // Use generic commit logic
    this.commitTransformCommand(fittingEntity, fittingGroup, null);

    this.emitDataChangedEvent(fittingId, fittingEntity);

    this.emitMovedEvent(
      fittingIdentifier,
      fittingGroup.x(),
      fittingGroup.y(),
      fittingGroup.rotation(),
      fittingEntity,
      nextContainerId
    );
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  public applySnapToWallForGroup(
    fittingGroup: Konva.Group,
    roomId: string | null,
    isPreview: boolean = false,
    mousePosition?: { x: number; y: number }
  ): void {
    const currentGroupX = fittingGroup.x();
    const currentGroupY = fittingGroup.y();
    // Tìm rect trong group để lấy vị trí local của rect
    let rect = fittingGroup.findOne('.main_rect') as Konva.Rect;

    if (!rect) {
      rect = fittingGroup.findOne('.opening-rect') as Konva.Rect;
    }

    // Tính vị trí world của rect center
    let rectCenterWorldX = currentGroupX;
    let rectCenterWorldY = currentGroupY;

    if (rect) {
      // Vị trí local của rect center trong group (local coordinate)
      const r = rect.rotation();
      const rRad = (r * Math.PI) / 180;
      const rCos = Math.cos(rRad);
      const rSin = Math.sin(rRad);

      const halfWidth = (rect.width() * rect.scaleX()) / 2;
      const halfHeight = (rect.height() * rect.scaleY()) / 2;

      const rectLocalX = rect.x() + (halfWidth * rCos - halfHeight * rSin);
      const rectLocalY = rect.y() + (halfWidth * rSin + halfHeight * rCos);

      // Chuyển từ local coordinate sang world coordinate
      let groupScaleX = 0.01;
      let groupScaleY = -0.01;
      if (!isPreview) {
        groupScaleX = fittingGroup.scaleX();
        groupScaleY = fittingGroup.scaleY();
      }

      // Tính vị trí world của rect center
      // Áp dụng rotation và scale của group
      const rotationRad = (fittingGroup.rotation() * Math.PI) / 180;
      const cos = Math.cos(rotationRad);
      const sin = Math.sin(rotationRad);

      // Rotate local position
      const rotatedX = rectLocalX * cos - rectLocalY * sin;
      const rotatedY = rectLocalX * sin + rectLocalY * cos;

      // Apply scale và add to group position
      rectCenterWorldX = currentGroupX + rotatedX * groupScaleX;
      rectCenterWorldY = currentGroupY + rotatedY * groupScaleY;
    }

    // Tìm wall gần nhất để snap - sử dụng rect center thay vì group center
    const snapPoint = this.findNearestWallSnapPoint(
      rectCenterWorldX,
      rectCenterWorldY,
      roomId
    );
    if (snapPoint && rect) {
      const totalRotation = snapPoint.rotation + rect.rotation()
      let groupScaleX = 0.01;
      let groupScaleY = -0.01;
      if (!isPreview) {
        groupScaleX = fittingGroup.scaleX();
        groupScaleY = fittingGroup.scaleY();
      }

      // Điều chỉnh vị trí group để rect center nằm tại snap point
      let newGroupX = snapPoint.x //- rotatedX * groupScaleX;
      let newGroupY = snapPoint.y //- rotatedY * groupScaleY;

      if (isPreview) {
        newGroupX = newGroupX * 100;
        newGroupY = -newGroupY * 100;
      }
      fittingGroup.position({ x: newGroupX, y: newGroupY });
      if (isPreview) {
        fittingGroup.rotation(-snapPoint.rotation);
      } else {
        fittingGroup.rotation(totalRotation);
      }
      fittingGroup.getLayer()?.batchDraw();
    } else if (snapPoint) {
      // Nếu không có rect, fallback về cách cũ (snap group center)
      fittingGroup.position({ x: snapPoint.x, y: snapPoint.y });
      fittingGroup.rotation(snapPoint.rotation);
      fittingGroup.getLayer()?.batchDraw();
    } else if (mousePosition && isPreview) {
      fittingGroup.position({ x: mousePosition.x * 100, y: -mousePosition.y * 100 });
      fittingGroup.rotation(0);
      fittingGroup.getLayer()?.batchDraw();
    }
  }

  public handlePreviewGroupMouseMove(
    previewGroup: Konva.Group,
    mousePosition: { x: number; y: number },
    fittingEntity: FittingEntity
  ): void {
    // Tự động detect room nếu không có roomId

    // Set position trước để tính toán snap point
    previewGroup.position(mousePosition);

    this.applySnapToWallForGroup(
      previewGroup,
      fittingEntity.parentIdentifier || null,
      true,
      mousePosition
    );


  }

  protected findTransformerTargetNode(facilityGroup: Konva.Group): Konva.Node | null {
    let rect = facilityGroup.findOne('.main_rect') as Konva.Rect;
    return rect;
  }

  protected createTransformer(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    const rect = targetNode as Konva.Rect;
    const image = facilityGroup.findOne('Image') as Konva.Image;
    if (!rect) return;



    let startAspectRatio = 1;

    const isLocked = (facility as any).locked;

    this.transformer = new Konva.Transformer({
      nodes: [rect],
      keepRatio: isLocked ? false : true,
      borderDash: [3, 3],
      rotateEnabled: isLocked ? false : true,
      rotationSnaps: this.rotationSnaps,
      rotationSnapTolerance: 10,
      centeredScaling: false,
      flipEnabled: false,
      enabledAnchors: isLocked ? [] : ['middle-left', 'middle-right'],
      resizeEnabled: !isLocked,
      boundBoxFunc: (oldBox, newBox) => {
        const MIN_WIDTH = 20;
        if (Math.abs(newBox.width) < MIN_WIDTH) {
          return oldBox;
        }

        // Keep height CONSTANT (do not resize height of the main_rect)
        return {
          ...newBox,
          height: oldBox.height,
          // y: oldBox.y // Maintain Y position
        };
      },
    });

    let initialLocalOffset = { x: 0, y: 0 };

    this.transformer.on('transformstart', () => {
      // [COMMAND PATTERN] Capture Start State
      const rect = targetNode as Konva.Rect;
      const images = facilityGroup.find('Image') as Konva.Image[];
      const childrenAttrs: { name: string, attrs: any }[] = images.map(img => ({
        name: img.name() || img.id(),
        attrs: img.toObject().attrs
      }));
      // Also include the rect (targetNode) if it's not an image
      if (rect && !(rect instanceof Konva.Image)) {
        childrenAttrs.push({
          name: rect.name() || rect.id(),
          attrs: rect.toObject().attrs
        });
      }
      // Store initial offsets for ALL images
      this.initialImageOffsets = new Map<string, { x: number, y: number }>();

      images.forEach(img => {
        const dx = img.x() - rect.x();
        const dy = img.y() - rect.y();

        const currentRotDeg = rect.rotation();
        const rad = (currentRotDeg * Math.PI) / 180;
        const cos = Math.cos(-rad);
        const sin = Math.sin(-rad);

        const localX = dx * cos - dy * sin;
        const localY = dx * sin + dy * cos;
        const scaleX = rect.scaleX();
        const scaleY = rect.scaleY();
        const safeScaleX = Math.abs(scaleX) < 0.001 ? 1 : scaleX;
        const safeScaleY = Math.abs(scaleY) < 0.001 ? 1 : scaleY;

        this.initialImageOffsets.set(img.name() || img._id.toString(), {
          x: localX / safeScaleX,
          y: localY / safeScaleY
        });
      });

      // Capture aspect ratio
      const w = rect.width() * Math.abs(rect.scaleX());
      const h = rect.height() * Math.abs(rect.scaleY());
      startAspectRatio = w / h;

      this.backupState = {
        entity: {
          position: { x: facilityGroup.x(), y: facilityGroup.y() },
          rotation: facilityGroup.rotation(),
          dimensions: {
            width: facility.width,
            height: facility.height
          },
        },
        groupAttrs: facilityGroup.toObject().attrs,
        childrenAttrs: childrenAttrs
      };
    });

    this.transformer.on('transform', () => {
      // FORCE rect height to remain constant (scaleY = 1)
      rect.scaleY(1);

      const currentScaleX = rect.scaleX();
      const currentRotDeg = rect.rotation();
      const rad = (currentRotDeg * Math.PI) / 180;

      const images = facilityGroup.find('Image') as Konva.Image[];
      images.forEach(img => {
        const imgName = img.name();
        const isFixedHeight = img.getAttr('fixedHeight');
        const imageScaleX = Math.abs(currentScaleX);

        // Determine Scale Factors
        let effectiveScaleY = 1;

        if (imgName === 'rect-group-image') {
          // Frame: Width changes, Height constant
          effectiveScaleY = 1;
        } else if (imgName === 'main-group-image') {
          // Leaf: Proportional Scale (unless fixedHeight)
          effectiveScaleY = isFixedHeight ? 1 : imageScaleX;
        } else {
          // Fallback
          // If fixedHeight is set, we want height constant -> ScaleY=1
          // If NOT set, we usually want proportional -> ScaleY = ScaleX
          effectiveScaleY = isFixedHeight ? 1 : imageScaleX;
        }

        // Retrieve initial local offset
        const initialOffset = this.initialImageOffsets?.get(imgName || img._id.toString()) || { x: 0, y: 0 };

        const scaledLocalX = initialOffset.x * currentScaleX;
        const scaledLocalY = initialOffset.y * effectiveScaleY;

        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const worldOffsetX = scaledLocalX * cos - scaledLocalY * sin;
        const worldOffsetY = scaledLocalX * sin + scaledLocalY * cos;

        img.x(rect.x() + worldOffsetX);
        img.y(rect.y() + worldOffsetY);

        img.rotation(currentRotDeg);
        img.scaleX(currentScaleX);
        img.scaleY(effectiveScaleY);
      });

      rect.getLayer()?.batchDraw();
    });

    this.transformer.on('transformend', () => {
      this.handleFittingTransformEnd(targetNode, facilityGroup, fittingEntity);
    });

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    if (layer) {
      layer.add(this.transformer);
      this.transformer.forceUpdate();
      this.transformer.moveToTop();
      layer.batchDraw();
    } else {
      console.warn('[FITTING TRANSFORMER] Layer not found, cannot add transformer');
    }
  }

  protected commitTransformCommand(
    entity: FittingEntity | WindowEntity,
    group: Konva.Group,
    targetNode: Konva.Node | null,
  ): void {
    if (!this.backupState) return;

    const newState: State = {
      entity: {
        position: entity.center,
        rotation: entity.rotation || 0,
        dimensions: { width: entity.width, height: entity.height },
      },
      groupAttrs: group.toObject().attrs,
      childrenAttrs: group.children.map(child => child.toObject().attrs)
    };

    const command = new TransformEntityCommand(
      this,
      entity,
      this.backupState,
      newState
    );
    Invoker.getInstance().addToHistory(command);
    this.backupState = null;
    this.state = null;
  }

  private handleFittingTransformEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity
  ): void {
    // Call handleRotate first to update entity transform (rotation)
    this.handleRotate(targetNode, facilityGroup, fittingEntity);

    // Then call handleResizeEnd which emits the event (so payload has updated transform)
    this.handleResizeEnd(targetNode, facilityGroup, fittingEntity);

    // [COMMAND PATTERN]
    // Use generic commit logic
    this.commitTransformCommand(fittingEntity, facilityGroup, targetNode);

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    layer?.batchDraw();
  }

  private handleResizeEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity
  ): void {
    const rect = targetNode as Konva.Rect;
    if (!rect) return;

    const scaleX = rect.scaleX();
    const scaleY = rect.scaleY();
    if (Math.abs(scaleX) <= 0.001) return;

    const r = rect.rotation();
    const rRad = (r * Math.PI) / 180;
    const rCos = Math.cos(rRad);
    const rSin = Math.sin(rRad);

    // 1. Calculate the new center in world coordinates before resetting scales
    const currentWidth = rect.width() * scaleX;
    const currentHeight = rect.height() * scaleY;
    const halfWidth = currentWidth / 2;
    const halfHeight = currentHeight / 2;
    // Local center relative to group's current position
    const localCenterX = rect.x() + (halfWidth * rCos - halfHeight * rSin);
    const localCenterY = rect.y() + (halfWidth * rSin + halfHeight * rCos);

    // CAPTURE RELATIVE POSITIONS NOW (Before modifying anything)
    const images = facilityGroup.find('Image') as Konva.Image[];
    const imageOffsets = images.map(img => ({
      node: img,
      relX: img.x() - localCenterX,
      relY: img.y() - localCenterY
    }));

    // Get world position of this new center
    const worldCenter = facilityGroup.getAbsoluteTransform().point({
      x: localCenterX,
      y: localCenterY
    });

    // 2. Update facility group position to the new center
    facilityGroup.setAbsolutePosition(worldCenter);

    const fittingIdentifier = facilityGroup.id() || fittingEntity.identifier;
    const fittingId = fittingEntity.id;

    // Find entity in data store
    const fittingInData = this.entities.items.find((f) => f.identifier === fittingIdentifier);

    const isSmallCoordSystem = rect.width() < 10;

    // Tính tỷ lệ thay đổi (chỉ lấy scaleX vì chỉ thay đổi width)
    const scaleFactor = Math.abs(scaleX);
    // Lấy dimensions gốc (trước khi resize)
    const originalWidth = fittingEntity.width;
    const originalHeight = fittingEntity.height;

    // Tính dimensions MỚI: Chỉ thay đổi width, giữ nguyên height (độ dày/chiều sâu của fitting)
    let newWidth = originalWidth * scaleFactor;
    let newHeight = originalHeight; // Keep constant

    if (isSmallCoordSystem) {
      newWidth = newWidth * 20;
    }

    // Update BOTH fittingEntity AND fittingInData
    fittingEntity.width = newWidth;
    fittingEntity.height = newHeight;

    if (fittingInData) {
      fittingInData.width = newWidth;
      fittingInData.height = newHeight;
    }

    // Update visual rect: Only width changes
    const finalRectWidth = rect.width() * scaleFactor;
    const finalRectHeight = rect.height(); // Keep height constant

    rect.width(finalRectWidth);
    rect.height(finalRectHeight);
    rect.scaleX(1);
    rect.scaleY(1);

    // 3. Center the rect at (0,0) of the group
    const newHalfWidth = finalRectWidth / 2;
    const newHalfHeight = finalRectHeight / 2;
    const newRectX = -(newHalfWidth * rCos - newHalfHeight * rSin);
    const newRectY = -(newHalfWidth * rSin + newHalfHeight * rCos);

    rect.x(newRectX);
    rect.y(newRectY);

    // UPDATE IMAGES AND RESTORE POSITIONS
    imageOffsets.forEach(({ node: img, relX, relY }) => {
      const imgName = img.name();
      const isFixedHeight = img.getAttr('fixedHeight');

      // Calculate new W/H based on Logic
      let newImgW = img.width() * scaleFactor;
      let newImgH = img.height();

      if (imgName === 'rect-group-image') {
        // Frame: Width scales, Height Constant
        newImgH = img.height(); // ScaleY was 1
      } else if (imgName === 'main-group-image') {
        // Leaf: Proportional Scale (unless fixedHeight)
        newImgH = img.height() * (isFixedHeight ? 1 : scaleFactor);
      } else {
        // Fallback
        newImgH = img.height() * (isFixedHeight ? 1 : scaleFactor);
      }

      img.width(newImgW);
      img.height(newImgH);
      img.scaleX(1);
      img.scaleY(1);
      img.rotation(rect.rotation());

      // RESTORE POSITION
      img.x(relX);
      img.y(relY);
    });

    // Use fittingInData for emit (it has updated dimensions)
    const entityToEmit = fittingInData || fittingEntity;
    entityToEmit.updateTransformAndRotation(facilityGroup);

    // Emit data update
    this.emitDataChangedEvent(fittingId, entityToEmit, false);
    this.emitResizedEvent(fittingIdentifier, entityToEmit);
  }

  protected handleRotate(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity,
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


    if (fittingEntity.isScanData) {
      fittingEntity.isScanData = false
      fittingEntity.transform.elements[12] = facilityGroup.x()
      fittingEntity.transform.elements[14] = facilityGroup.y()
    }
    const transformMatrix = fittingEntity.transform;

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

    const newTransform = new THREE.Matrix4();
    newTransform.compose(position, newQuaternion, scale);

    fittingEntity.transform.copy(newTransform);

    fittingEntity.rotation = totalRotation;
  }

  protected shouldKeepRatio(): boolean {
    return false;
  }

  protected shouldEnableRotation(): boolean {
    return false;
  }

  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    if (e.evt.button !== 2) {
      return;
    }
    const entity = facility as FittingEntity | WindowEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    const entityData = convertEntityToJson(entity);
    const roomEntity = this.getParentEntity(entity);

    // Nếu là WindowEntity, emit window events
    if (entity.category === Category.WINDOW) {
      this.eventBus?.emit('window-context-menu', {
        windowId: entity.identifier || entity.id,
        windowData: entityData,
        top: mousePos.y,
        left: mousePos.x,
        roomEntity: roomEntity || null,
      });
    } else {
      this.eventBus?.emit('fitting-context-menu', {
        fittingId: entity.identifier || entity.id,
        fittingData: entityData,
        top: mousePos.y,
        left: mousePos.x,
        roomEntity: roomEntity || null,
      });
    }
  }

  // emitSelectedEvent is now handled by FacilityHandler base class

  /**
   * Emit deselected event
   */
  protected emitDeselectedEvent(identifier: string | null): void {
    // Kiểm tra entity để xác định loại event
    if (identifier) {
      const entity = this.getEntity(identifier);
      if (entity && entity.category === Category.WINDOW) {
        this.eventBus?.emit('window-deselected', {
          windowId: identifier,
        });
        return;
      }
    }
    this.eventBus?.emit('fitting-deselected', {
      fittingId: identifier,
    });
  }

  /**
   * Emit moved event
   */
  protected emitMovedEvent(
    facilityId: string,
    x: number,
    y: number,
    rotation: number,
    facility: FacilityEntity,
    roomId: string | null
  ): void {
    const entity = facility as FittingEntity | WindowEntity;
    const entityData = convertEntityToJson(entity);
    const roomEntity = this.getParentEntity(entity);

    // Nếu là WindowEntity, emit window events
    if (entity.category === Category.WINDOW) {
      this.eventBus?.emit('window-moved', {
        id: facilityId,
        x,
        y,
        rotation,
        window: entityData,
        roomId: roomId || null,
        roomEntity: roomEntity || null,
      });
    } else {
      this.eventBus?.emit('fitting-moved', {
        id: facilityId,
        x,
        y,
        rotation,
        fitting: entityData,
        roomId: roomId || null,
        roomEntity: roomEntity || null,
      });
    }
  }

  /**
   * Get roomEntity from parent identifier
   */
  // getParentEntity is now handled by FacilityHandler base class

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const entity = facility as FittingEntity | WindowEntity;
    const entityData = convertEntityToJson(entity);
    const width = (entity as any).width || 200;
    const roomEntity = this.getParentEntity(entity);

    // Nếu là WindowEntity, emit window events
    if (entity.category === Category.WINDOW) {
      this.eventBus?.emit('window-resized', {
        id: facilityId,
        window: entityData,
        roomEntity: roomEntity || null,
      });
    } else {
      this.eventBus?.emit('fitting-resized', {
        id: facilityId,
        width,
        fitting: entityData,
        roomEntity: roomEntity || null,
      });
    }
  }

  // ============================================================================
  // Helper Methods for Rect Center Calculation
  // ============================================================================

  /**
   * Tính toán offset của rect center từ group position (đã rotate và scale)
   * @param group - Konva.Group chứa rect
   * @param rotation - Rotation để tính (optional, nếu không có thì dùng rotation của group)
   * @returns Point2D - Offset của rect center từ group position
   */
  private getRectCenterOffset(group: Konva.Group, rotation?: number): Point2D {
    // Tìm rect trong group
    let rect = group.findOne('.main_rect') as Konva.Rect;

    // Nếu không có rect, trả về offset = 0
    if (!rect) {
      return { x: 0, y: 0 };
    }

    // Vị trí local của rect center trong group
    const rectLocalX = rect.x() + rect.width() / 2;
    const rectLocalY = rect.y() + rect.height() / 2;

    // Sử dụng rotation được truyền vào hoặc rotation của group
    const targetRotation = rotation !== undefined ? rotation : group.rotation();
    const rotationRad = (targetRotation * Math.PI) / 180;
    const cos = Math.cos(rotationRad);
    const sin = Math.sin(rotationRad);

    // Rotate local position
    const rotatedX = rectLocalX * cos - rectLocalY * sin;
    const rotatedY = rectLocalX * sin + rectLocalY * cos;

    // Apply scale
    const groupScaleX = group.scaleX();
    const groupScaleY = group.scaleY();

    return {
      x: rotatedX * groupScaleX,
      y: rotatedY * groupScaleY,
    };
  }

  /**
   * Tính toán vị trí world của rect center trong group
   * @param group - Konva.Group chứa rect
   * @param rotation - Rotation để tính (optional, nếu không có thì dùng rotation của group)
   * @returns Point2D - Vị trí world của rect center, hoặc group position nếu không tìm thấy rect
   */
  getRectCenterWorldPosition(group: Konva.Group, rotation?: number): Point2D {
    const groupX = group.x();
    const groupY = group.y();
    const offset = this.getRectCenterOffset(group, rotation);

    return {
      x: groupX + offset.x,
      y: groupY + offset.y,
    };
  }

  /**
   * Tính toán vị trí group từ rect center world position
   * Dùng khi snap để điều chỉnh group position sao cho rect center nằm tại snap point
   * @param rectCenterWorld - Vị trí world của rect center (snap point)
   * @param targetRotation - Rotation mới (từ snap point)
   * @param group - Konva.Group
   * @returns Point2D - Vị trí group cần set để rect center nằm tại snap point
   */
  calculateGroupPositionFromRectCenter(
    rectCenterWorld: Point2D,
    targetRotation: number,
    group: Konva.Group
  ): Point2D {
    const offset = this.getRectCenterOffset(group, targetRotation);

    return {
      x: rectCenterWorld.x - offset.x,
      y: rectCenterWorld.y - offset.y,
    };
  }

  /**
   * Apply snap to wall for all fitting entities
   * Loop qua tất cả các fitting entities và apply snap cho mỗi một
   * Lưu ý: Children trong group (như .main_rect) có thể chưa được tạo ngay sau render,
   * nên sử dụng setTimeout để đợi children được tạo xong
   */
  private applySnapToAll(): void {
    // Sử dụng setTimeout để đợi children trong group được tạo xong
    setTimeout(() => {
      // Loop qua tất cả các fitting entities
      this.entities.items.forEach((entity) => {
        const fittingGroup = entity.group;
        if (fittingGroup) {
          this.applySnapToWallForGroup(
            fittingGroup,
            entity.parentIdentifier || null,
            false
          );
        }
      });
    }, 50);
  }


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
      // if (roomId && roomEntity.identifier == roomId) continue;
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;
      const transformData = roomEntity.transform;

      const transformedPolygon = MathUtils.applyTransform(
        roomPolygon,
        transformData || []
      );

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
   * Override renderAll to call applySnapToAll after rendering all entities
   */
  renderAll(entities?: (FittingEntity | WindowEntity)[]): void {
    super.renderAll(entities);
    // Apply snap to all fitting entities after rendering
    // this.applySnapToAll();
  }
}
