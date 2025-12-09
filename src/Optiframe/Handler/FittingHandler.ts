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
    const image = facilityGroup.findOne('Image');
    if (!rect) return;

    this.transformer = new Konva.Transformer({
      nodes: [rect],
      keepRatio: false,
      borderDash: [3, 3],
      rotateEnabled: true,
      centeredScaling: false,
      flipEnabled: false,
      enabledAnchors: ['middle-left', 'middle-right'],
      boundBoxFunc: (oldBox, newBox) => {
        const MIN_WIDTH = 20;
        if (Math.abs(newBox.width) < MIN_WIDTH) {
          return oldBox;
        }
        return newBox;
      },
    });
    
    // Handle transform event for arc updates
    let imageY=0;
    if(image){
      imageY=image.y();
    }
    let initialYOffset = 0;

    this.transformer.on('transformstart', () => {
      if (image) {
        // Capture the gap before any resizing happens
        initialYOffset = image.y() - rect.y();
      }
    });
    this.transformer.on('transform', () => {
      const scaleX = rect.scaleX();
      
      if (image) {
        image.x(rect.x());
        image.y(rect.y()+(initialYOffset * scaleX))
        
        image.scaleX(scaleX); 
        image.scaleY(scaleX); 
        image.rotate(rect.rotation())
      }
      
      rect.getLayer()?.batchDraw();
    });

    // Handle transformend event
    this.transformer.on('transformend', () => {
      this.handleFittingTransformEnd(targetNode, facilityGroup, fittingEntity, initialYOffset);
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
    fittingEntity: FittingEntity,
    startYOffset: number // Receive the initial offset
  ): void {
    this.handleResizeEnd(targetNode,facilityGroup,fittingEntity,startYOffset);
    this.handleRotate(targetNode,facilityGroup,fittingEntity)
    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    layer?.batchDraw();
  }
  private handleResizeEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity,
    startYOffset: number 
  ): void {
    const rect = targetNode as Konva.Rect;
    const image = facilityGroup.findOne('Image') as Konva.Image;
    if (!rect) return;

    const scaleX = rect.scaleX();
    if (scaleX <= 0.001) return;

    const fittingId = facilityGroup.id() || fittingEntity.identifier;
    const fittingInData = this.entities.items.find((f) => f.identifier === fittingId) as FittingEntity;
    
    // --- 1. Dimensions ---
    const isSmallCoordSystem = rect.width() < 10;
    const baseWidth = rect.width();
    const finalRectWidth = baseWidth * scaleX;

    // --- 2. Update Entity ---
    if (fittingInData) {
      let actualWidth: number;
      if (isSmallCoordSystem) {
        actualWidth = finalRectWidth * 20; 
      } else {
        actualWidth = finalRectWidth;
      }
      if ('width' in fittingInData) {
        (fittingInData as any).width = actualWidth;
      }
    }

    // --- 3. Commit Rect ---
    rect.width(finalRectWidth);
    rect.scaleX(1);

    // --- 4. Commit Image ---
    if (image) {
      const newImageWidth = image.width() * scaleX;
      const newImageHeight = image.height() * scaleX;

      image.width(newImageWidth);
      image.height(newImageHeight);
      
      image.x(rect.x());
      // Apply the Scaled Offset Logic permanently
      image.y(rect.y() + (startYOffset * scaleX));
      
      image.scaleX(1);
      image.scaleY(1);
    }
    
    this.emitResizedEvent(fittingId, fittingInData);
  }

  private handleRotate(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity,
  ){
    const rect = targetNode as Konva.Rect;
    const image= facilityGroup.findOne('Image');
    const initialRotation = (rect as any)._initialRotation || 0;
    const currentRotation = rect.rotation();
    const rotationDelta = currentRotation - initialRotation;
    image?.rotate(currentRotation);
    if (Math.abs(rotationDelta) > 0.01) {
      const transformMatrix = fittingEntity.transform
      
      // Decompose transform to preserve position and scale
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      transformMatrix.decompose(position, quaternion, scale);

      // Get current rotation and add rotation delta
      const currentRotationRad = Math.atan2(
        transformMatrix.elements[8],
        transformMatrix.elements[10]
      );
      const newRotationRad =
        currentRotationRad + (rotationDelta * Math.PI) / 180;

      // Compose new transform with preserved position and scale, new rotation
      const newQuaternion = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0), // Y axis (for 2D rotation)
        newRotationRad
      );

      const newTransform = new THREE.Matrix4();
      newTransform.compose(position, newQuaternion, scale);

      fittingEntity.transform.copy(newTransform);
      targetNode.rotation(0);

    // Cập nhật initial rotation cho lần sau
      (facilityGroup as any)._initialRotation = 0;
    } else {
      // Reset rotation về 0 nếu không có rotation
      rect.rotation(0);
    }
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
