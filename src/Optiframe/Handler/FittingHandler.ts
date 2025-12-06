// src/Optiframe/Handler/FittingHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { FittingEntity } from '../Entity/FittingEntity';
import { FacilityEntity } from '../Entity/FacilityEntity';
import Konva from 'konva';
import * as THREE from 'three';

/**
 * Handler cho FittingEntity
 * Xử lý tạo FittingEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FittingHandler extends FacilityHandler {
  private static instance: FittingHandler | null = null;

  private constructor() {
    super();
  }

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

  // ============================================================================
  // Entity Management
  // ============================================================================

  createFromJson(rawData: any, rotation: number): FittingEntity {
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(rawData);
    return fittingEntity;
  }

  // ============================================================================
  // Override Setup Event Handlers to Pass Specific Entity Type
  // ============================================================================

  /**
   * Override setupFacilityEventHandlers để truyền FittingEntity cụ thể
   */
  protected setupFacilityEventHandlers(
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    
    // Remove existing handlers to avoid duplicates
    facilityGroup.off('click');
    facilityGroup.off('dragstart');
    facilityGroup.off('dragmove');
    facilityGroup.off('dragend');
    facilityGroup.off('contextmenu');

    // Attach click handler to group
    facilityGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, fittingEntity);
    });

    facilityGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, fittingEntity);
    });

    // Override dragmove để thêm snap to wall logic
    facilityGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleFittingDragMove(e, fittingEntity);
      this.detectEntityContainment(facilityGroup, fittingEntity);
    });

    // Override dragend để thêm logic riêng cho fitting
    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleFittingDragEnd(e, fittingEntity);
      this.detectEntityContainment(facilityGroup, fittingEntity);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, fittingEntity);
    });
  }

  // ============================================================================
  // Fitting-Specific Drag Handlers (nhận FittingEntity trực tiếp)
  // ============================================================================

  /**
   * Handle drag move with snap to wall - nhận FittingEntity trực tiếp
   */
  private handleFittingDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    fittingEntity: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    
    if (!fittingEntity) return;

    // Lấy vị trí hiện tại
    const currentX = fittingGroup.x();
    const currentY = fittingGroup.y();

    // Tìm wall gần nhất để snap
    const snapPoint = this.findNearestWallSnapPoint(
      currentX,
      currentY,
      fittingEntity.parentIdentifier || null
    );

    if (snapPoint) {
      // Snap đến wall gần nhất
      fittingGroup.position({ x: snapPoint.x, y: snapPoint.y });
      fittingGroup.rotation(snapPoint.rotation);
      fittingGroup.getLayer()?.batchDraw();
    }
  }

  /**
   * Handle drag end with snap to wall - nhận FittingEntity trực tiếp
   */
  private handleFittingDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    fittingEntity: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    const fittingId = fittingGroup.id() || fittingEntity.identifier;
    
    if (!fittingEntity) return;

    // Lấy vị trí mới sau khi drag
    let newX = fittingGroup.x();
    let newY = fittingGroup.y();
    let newRotation = fittingGroup.rotation();

    // Snap về wall gần nhất nếu có parentIdentifier (room)
    if (fittingEntity.parentIdentifier) {
      const snapPoint = this.findNearestWallSnapPoint(
        newX,
        newY,
        fittingEntity.parentIdentifier
      );

      if (snapPoint) {
        // Cập nhật vị trí với snap point
        newX = snapPoint.x;
        newY = snapPoint.y;
        newRotation = snapPoint.rotation;
        fittingGroup.position({ x: newX, y: newY });
        fittingGroup.rotation(newRotation);
      }
    }

    // Update entity position
    fittingEntity.center = { x: newX, y: newY };

    // Update transform if exists
    if (fittingEntity.transform) {
      const position = new THREE.Vector3(newX, 0, -newY);
      if (typeof fittingEntity.transform.setPosition === 'function') {
        fittingEntity.transform.setPosition(position);
      } else if (Array.isArray(fittingEntity.transform)) {
        fittingEntity.transform[12] = newX;
        fittingEntity.transform[14] = -newY;
      } else if (fittingEntity.transform.elements) {
        fittingEntity.transform.elements[12] = newX;
        fittingEntity.transform.elements[14] = -newY;
      }
    }

    // Update rotation if entity has rotation property
    if (fittingEntity && 'rotation' in fittingEntity) {
      (fittingEntity as any).rotation = newRotation;
    }

    // Detect containment sẽ được gọi từ parent class
    const position = { x: newX, y: newY };
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    const nextContainerId = roomEntity?.identifier ?? null;

    // Emit event để notify outside
    this.emitMovedEvent(fittingId, newX, newY, newRotation, fittingEntity, nextContainerId);
  }

  // ============================================================================
  // Override Transformer Methods for Custom Fitting Logic
  // ============================================================================

  /**
   * Find target node for transformer - tìm .opening-rect hoặc .fitting-rect
   */
  protected findTransformerTargetNode(facilityGroup: Konva.Group): Konva.Node | null {
    let rect = facilityGroup.findOne('.opening-rect') as Konva.Rect;
    if (!rect) {
      rect = facilityGroup.findOne('.fitting-rect') as Konva.Rect;
    }
    return rect;
  }

  /**
   * Create transformer with custom config for fitting
   */
  protected createTransformer(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    const rect = targetNode as Konva.Rect;
    if (!rect) return;

    this.transformer = new Konva.Transformer({
      nodes: [rect],
      keepRatio: false,
      borderDash: [3, 3],
      rotateEnabled: false,
      centeredScaling: false,
      flipEnabled: false,
      enabledAnchors: ['middle-left', 'middle-right'],
    });

    // Handle transform event for arc updates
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

      const arc2 = rect.getAttr('arcRef2') as Konva.Arc;
      if (arc2) {
        const halfWidth = newWidth / 2;
        if (isSmallCoordSystem) {
          arc.outerRadius(halfWidth - 0.01);
          arc.x(halfWidth + 0.01);
          arc2.outerRadius(halfWidth - 0.01);
          arc2.x(0.01);
        } else {
          // UI door coordinate system
          arc.outerRadius(halfWidth);
          arc.x(newWidth);
          arc2.outerRadius(halfWidth);
          arc2.x(0);
        }
      }

      rect.getLayer()?.batchDraw();
    });

    // Handle transformend event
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

  /**
   * Handle transform end with custom logic for fitting - nhận FittingEntity trực tiếp
   */
  private handleFittingTransformEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity
  ): void {
    const rect = targetNode as Konva.Rect;
    if (!rect) return;

    const currentScaleX = rect.scaleX();
    if (currentScaleX <= 0) return;

    const fittingId = facilityGroup.id() || fittingEntity.identifier;
    const fittingInData = this.entities.items.find((f) => f.identifier === fittingId) as FittingEntity;
    if (!fittingInData) {
      return;
    }

    const isSmallCoordSystem = rect.width() < 10;
    const baseWidth = rect.width();
    const finalWidth = baseWidth * currentScaleX;

    // Calculate actual dimensions based on coordinate system
    let actualWidth: number;
    if (isSmallCoordSystem) {
      // JSON door coordinate system - convert back to original units
      actualWidth = finalWidth * 20; // Reverse the /20 division
    } else {
      // UI door coordinate system - use as-is
      actualWidth = finalWidth;
    }

    // Update entity width
    if (fittingInData && 'width' in fittingInData) {
      (fittingInData as any).width = actualWidth;
    }

    // Normalize Konva properties to prevent accumulation
    rect.scaleX(1);
    rect.width(isSmallCoordSystem ? finalWidth : actualWidth);

    // Emit resized event
    this.emitResizedEvent(fittingId, fittingInData);

    rect.getLayer()?.batchDraw();
  }

  // ============================================================================
  // Override Transformer Settings
  // ============================================================================

  /**
   * Fitting không giữ tỷ lệ khi transform
   */
  protected shouldKeepRatio(): boolean {
    return false;
  }

  /**
   * Fitting không cho phép xoay khi transform
   */
  protected shouldEnableRotation(): boolean {
    return false;
  }

  // ============================================================================
  // Abstract Methods Implementation
  // ============================================================================

  /**
   * Handle context menu
   */
  protected handleContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    facility: FacilityEntity
  ): void {
    const fittingEntity = facility as FittingEntity;
    e.evt.preventDefault();
    e.cancelBubble = true;

    const stage = this.konvaGroup?.getStage();
    if (!stage) return;

    const containerRect = stage.container().getBoundingClientRect();
    const mousePos = {
      x: e.evt.clientX - containerRect.left,
      y: e.evt.clientY - containerRect.top,
    };

    this.eventBus?.emit('fitting-context-menu', {
      fittingId: fittingEntity.identifier || fittingEntity.id,
      fittingData: this.convertEntityToRawData(fittingEntity),
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  /**
   * Emit selected event
   */
  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    this.eventBus?.emit('fitting-selected', {
      fittingId: identifier,
      fittingData: facilityData,
    });
  }

  /**
   * Emit deselected event
   */
  protected emitDeselectedEvent(identifier: string | null): void {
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
    const fittingEntity = facility as FittingEntity;
    this.eventBus?.emit('fitting-moved', {
      id: facilityId,
      x,
      y,
      rotation,
      fitting: this.convertEntityToRawData(fittingEntity),
      roomId: roomId || null,
    });
  }

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const fittingEntity = facility as FittingEntity;
    const fittingData = this.convertEntityToRawData(fittingEntity);
    const width = (fittingEntity as any).width || 200;
    
    this.eventBus?.emit('fitting-resized', {
      id: facilityId,
      width,
      fitting: fittingData,
    });
  }
}
