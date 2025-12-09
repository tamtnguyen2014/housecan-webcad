// src/Optiframe/Handler/FittingHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { FittingEntity, FacilityEntity } from '../Entity';
import Konva from 'konva';
import * as THREE from 'three';
import { FittingItem } from '../../Services';
import { Point2D } from '../Utils';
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

  createEntity(): FittingEntity {
    const fittingEntity = new FittingEntity();
    this.addEntity(fittingEntity);
    return fittingEntity;
  }

  getEntity(identifier: string): FittingEntity | null {
    return this.entities.getByIdentifier(identifier) as FittingEntity | null;
  }

  createFromJson(rawData: any, rotation: number): FittingEntity {
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(rawData);
    return fittingEntity;
  }

  createFromPosition(position: Point2D, item: FittingItem): FittingEntity {
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(item as FittingItem);
    fittingEntity.setPosition(position);
    this.addEntity(fittingEntity);
    return fittingEntity;
  }
  
  createFromItem(item: FittingItem): FittingEntity {
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(item as FittingItem);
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

    // Lấy vị trí hiện tại của group
    const currentGroupX = fittingGroup.x();
    const currentGroupY = fittingGroup.y();
    
    // Tìm rect trong group để lấy vị trí local của rect
    let rect = fittingGroup.findOne('.opening-rect') as Konva.Rect;
    if (!rect) {
      rect = fittingGroup.findOne('.fitting-rect') as Konva.Rect;
    }
    
    // Tính vị trí world của rect center
    let rectCenterWorldX = currentGroupX;
    let rectCenterWorldY = currentGroupY;
    
    if (rect) {
      // Vị trí local của rect center trong group (local coordinate)
      const rectLocalX = rect.x() + rect.width() / 2;
      const rectLocalY = rect.y() + rect.height() / 2;
      
      // Chuyển từ local coordinate sang world coordinate
      // Lưu ý: world coordinate có trục ngang là y, trục dọc là x
      // Và cần scale về giá trị 0->10 thay vì 100->1000
      const groupScaleX = fittingGroup.scaleX();
      const groupScaleY = fittingGroup.scaleY();
      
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
    
    // console.log('[FITTING] handleDragMove:', {
    //   groupPos: { x: currentGroupX, y: currentGroupY },
    //   rectCenterWorld: { x: rectCenterWorldX, y: rectCenterWorldY },
    //   hasRect: !!rect
    // });
    
    // Tìm wall gần nhất để snap - sử dụng rect center thay vì group center
    const snapPoint = this.findNearestWallSnapPoint(
      rectCenterWorldX,
      rectCenterWorldY,
      fittingEntity.parentIdentifier || null
    );

    if (snapPoint && rect) {
      // Tính vị trí local của rect center
      const rectLocalX = rect.x() + rect.width() / 2;
      const rectLocalY = rect.y() + rect.height() / 2;
      
      // Tính lại rotation và scale
      const newRotationRad = (snapPoint.rotation * Math.PI) / 180;
      const cos = Math.cos(newRotationRad);
      const sin = Math.sin(newRotationRad);
      
      // Rotate local position với rotation mới
      const rotatedX = - rectLocalX * cos + rectLocalY * sin;
      const rotatedY = rectLocalX * sin + rectLocalY * cos;
      
      const groupScaleX = fittingGroup.scaleX();
      const groupScaleY = fittingGroup.scaleY();
      
      // Điều chỉnh vị trí group để rect center nằm tại snap point
      const newGroupX = snapPoint.x - rotatedX * groupScaleX;
      const newGroupY = snapPoint.y - rotatedY * groupScaleY;
      
      fittingGroup.position({ x: newGroupX, y: newGroupY });
      fittingGroup.rotation(snapPoint.rotation);
      fittingGroup.getLayer()?.batchDraw();
    } else if (snapPoint) {
      // Nếu không có rect, fallback về cách cũ (snap group center)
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
    const fittingId =  fittingEntity.identifier;
    
    
    if (!fittingEntity) return;

    // Lấy vị trí mới sau khi drag của group
    let newGroupX = fittingGroup.x();
    let newGroupY = fittingGroup.y();
    let newRotation = fittingGroup.rotation();

    // Tìm rect trong group để lấy vị trí local của rect
    let rect = fittingGroup.findOne('.opening-rect') as Konva.Rect;
    if (!rect) {
      rect = fittingGroup.findOne('.fitting-rect') as Konva.Rect;
    }

    // Tính vị trí world của rect center
    let rectCenterWorldX = newGroupX;
    let rectCenterWorldY = newGroupY;
    
    if (rect) {
      // Vị trí local của rect center trong group
      const rectLocalX = rect.x() + rect.width() / 2;
      const rectLocalY = rect.y() + rect.height() / 2;
      
      // Chuyển từ local coordinate sang world coordinate
      const groupScaleX = fittingGroup.scaleX();
      const groupScaleY = fittingGroup.scaleY();
      const rotationRad = (newRotation * Math.PI) / 180;
      const cos = Math.cos(rotationRad);
      const sin = Math.sin(rotationRad);
      
      // Rotate local position
      const rotatedX = rectLocalX * cos - rectLocalY * sin;
      const rotatedY = rectLocalX * sin + rectLocalY * cos;
      
      // Apply scale và add to group position
      rectCenterWorldX = newGroupX + rotatedX * groupScaleX;
      rectCenterWorldY = newGroupY + rotatedY * groupScaleY;
    }

    // console.log('[FITTING] Fitting dragged to new position:', { 
    //   groupPos: { x: newGroupX, y: newGroupY },
    //   rectCenterWorld: { x: rectCenterWorldX, y: rectCenterWorldY }
    // });

    // Snap về wall gần nhất nếu có parentIdentifier (room)
    if (fittingEntity.parentIdentifier && rect) {
      const snapPoint = this.findNearestWallSnapPoint(
        rectCenterWorldX,
        rectCenterWorldY,
        fittingEntity.parentIdentifier
      );

      if (snapPoint) {
        // Tính vị trí local của rect center
        const rectLocalX = rect.x() + rect.width() / 2;
        const rectLocalY = rect.y() + rect.height() / 2;
        
        // Tính lại rotation và scale
        const newRotationRad = (snapPoint.rotation * Math.PI) / 180;
        const cos = Math.cos(newRotationRad);
        const sin = Math.sin(newRotationRad);
        
        // Rotate local position với rotation mới
        const rotatedX = rectLocalX * cos - rectLocalY * sin;
        const rotatedY = rectLocalX * sin + rectLocalY * cos;
        
        const groupScaleX = fittingGroup.scaleX();
        const groupScaleY = fittingGroup.scaleY();
        
        // Điều chỉnh vị trí group để rect center nằm tại snap point
        newGroupX = snapPoint.x - rotatedX * groupScaleX;
        newGroupY = snapPoint.y - rotatedY * groupScaleY;
        newRotation = snapPoint.rotation;
        
        fittingGroup.position({ x: newGroupX, y: newGroupY });
        fittingGroup.rotation(newRotation);
      }
    } else if (fittingEntity.parentIdentifier) {
      // Fallback: nếu không có rect, snap group center
      const snapPoint = this.findNearestWallSnapPoint(
        newGroupX,
        newGroupY,
        fittingEntity.parentIdentifier
      );

      if (snapPoint) {
        newGroupX = snapPoint.x;
        newGroupY = snapPoint.y;
        newRotation = snapPoint.rotation;
        fittingGroup.position({ x: newGroupX, y: newGroupY });
        fittingGroup.rotation(newRotation);
      }
    }

    // Update entity position - lưu vị trí group (không phải rect center)
    // Vì trong render, group được đặt tại center này
    fittingEntity.center = { x: newGroupX, y: newGroupY };

    // Update transform if exists
    if (fittingEntity.transform) {
      const position = new THREE.Vector3(newGroupX, 0, -newGroupY);
      if (typeof fittingEntity.transform.setPosition === 'function') {
        fittingEntity.transform.setPosition(position);
      } else if (Array.isArray(fittingEntity.transform)) {
        fittingEntity.transform[12] = newGroupX;
        fittingEntity.transform[14] = -newGroupY;
      } else if (fittingEntity.transform.elements) {
        fittingEntity.transform.elements[12] = newGroupX;
        fittingEntity.transform.elements[14] = -newGroupY;
      }
    }

    // Update rotation if entity has rotation property
    if (fittingEntity && 'rotation' in fittingEntity) {
      (fittingEntity as any).rotation = newRotation;
    }

    // Detect containment và update parentIdentifier
    const position = { x: newGroupX, y: newGroupY };
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    const nextContainerId = roomEntity?.identifier ?? null;
    
    if (fittingEntity && 'parentIdentifier' in fittingEntity) {
      (fittingEntity as any).parentIdentifier = nextContainerId || '';
    }

    // Emit containment event nếu có room container
    if (this.eventBus && roomEntity) {
      const roomMetadata = (this as any).extractRoomMetadata(roomEntity);
      this.eventBus.emit('entity-container-detected', {
        id: fittingEntity.identifier,
        category: fittingEntity.category,
        entityName: fittingEntity.name,
        position: position,
        container: roomMetadata,
      });
    }

    // Emit event để notify outside
    // this.eventBus?.emit('fitting-moved', {
    //   id: fittingId,
    //   x: newGroupX,
    //   y: newGroupY,
    //   rotation: newRotation,
    //   fitting: this.convertEntityToRawData(fittingEntity),
    //   roomId: nextContainerId || null,
    // });
    this.emitMovedEvent(fittingId, newGroupX, newGroupY, newRotation, fittingEntity, nextContainerId);
  }

  // this.emitMovedEvent(fittingId, newX, newY, newRotation, fittingEntity, nextContainerId);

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
