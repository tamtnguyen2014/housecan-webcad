// src/Optiframe/Handler/FittingHandler.ts
import { FacilityHandler } from './FacilityHandler';
import { FittingEntity, FacilityEntity, WindowEntity } from '../Entity';
import Konva from 'konva';
import * as THREE from 'three';
import { FittingItem, WindowItem } from '../../Services';
import { RoomHandler } from './RoomHandler';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { RoomEntity } from '../Entity';
import { Category } from '../../Services';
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
    // Nếu là window, tạo WindowEntity
    if (item.category === Category.WINDOW) {
      const windowEntity = new WindowEntity();
      windowEntity.setEntityByItem(item as WindowItem);
      windowEntity.setPosition(position);
      this.addEntity(windowEntity);
      return windowEntity;
    }
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(item as FittingItem);
    fittingEntity.setPosition(position);
    fittingEntity.setRotation(newRotation || 0) ;
    this.addEntity(fittingEntity);
    return fittingEntity;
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

  private applySnapToWallForGroup(
    fittingGroup: Konva.Group,
    roomId: string | null,
    isPreview: boolean = false,
    mousePosition?: { x: number; y: number }
  ): void {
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
      let groupScaleX = 0.01;
      let groupScaleY = -0.01;
      if(!isPreview){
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
      // Tính vị trí local của rect center
      const rectLocalX = rect.x() + rect.width() / 2;
      const rectLocalY = rect.y() + rect.height() / 2;
      
      // Tính lại rotation và scale
      const newRotationRad = (snapPoint.rotation * Math.PI) / 180;
      const cos = Math.cos(newRotationRad);
      const sin = Math.sin(newRotationRad);
      
      const rotatedX  =  - rectLocalX * cos + rectLocalY * sin;
      const rotatedY = rectLocalX * sin + rectLocalY * cos;
     
      // Rotate local position với rotation mới
      // const rotatedX = - rectLocalX * cos + rectLocalY * sin;
      // const rotatedY = rectLocalX * sin + rectLocalY * cos;

      
      let groupScaleX = 0.01;
      let groupScaleY = -0.01;
      if(!isPreview){
        groupScaleX = fittingGroup.scaleX();
        groupScaleY = fittingGroup.scaleY();
      }  
    
      // Điều chỉnh vị trí group để rect center nằm tại snap point
      let newGroupX = snapPoint.x - rotatedX * groupScaleX;
      let newGroupY = snapPoint.y - rotatedY * groupScaleY;
   
      if(isPreview){
        newGroupX = newGroupX *100;
        newGroupY = -newGroupY *100;
      }
      fittingGroup.position({ x: newGroupX, y: newGroupY });
      if(isPreview){
        fittingGroup.rotation(-snapPoint.rotation);
      }else{
        fittingGroup.rotation(snapPoint.rotation);
      }
      fittingGroup.getLayer()?.batchDraw();
    } else if (snapPoint) {
      // Nếu không có rect, fallback về cách cũ (snap group center)
      fittingGroup.position({ x: snapPoint.x, y: snapPoint.y });
      fittingGroup.rotation(snapPoint.rotation);
      fittingGroup.getLayer()?.batchDraw();
    }else if(mousePosition && isPreview){
      fittingGroup.position({ x: mousePosition.x *100, y: -mousePosition.y *100 });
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
  /**
   * Handle drag move with snap to wall - nhận FittingEntity trực tiếp
   */
  private handleFittingDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    fittingEntity: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    
    if (!fittingEntity) return;

    // Sử dụng logic snap to wall chung
    this.applySnapToWallForGroup(
      fittingGroup,
      fittingEntity.parentIdentifier || null,
      false
    );

    // Detect containment cho entity
    this.detectEntityContainment(fittingGroup, fittingEntity);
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

  protected findTransformerTargetNode(facilityGroup: Konva.Group): Konva.Node | null {
    let rect = facilityGroup.findOne('.opening-rect') as Konva.Rect;
    if (!rect) {
      rect = facilityGroup.findOne('.fitting-rect') as Konva.Rect;
    }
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
    
    let initialLocalOffset = { x: 0, y: 0 };

    this.transformer.on('transformstart', () => {
      if (image) {
        const dx = image.x() - rect.x();
        const dy = image.y() - rect.y();

        const currentRotDeg = rect.rotation();
        const rad = (currentRotDeg * Math.PI) / 180;
        const cos = Math.cos(-rad); 
        const sin = Math.sin(-rad);

        const localX = dx * cos - dy * sin;
        const localY = dx * sin + dy * cos;
        const scaleX = rect.scaleX();
        const safeScaleX = Math.abs(scaleX) < 0.001 ? 1 : scaleX;

        initialLocalOffset = {
          x: localX / safeScaleX,
          y: localY / safeScaleX 
        };
      }
    });

    this.transformer.on('transform', () => {
      const currentScaleX = rect.scaleX();
      const currentRotDeg = rect.rotation();
      const rad = (currentRotDeg * Math.PI) / 180;

      if (image) {
        const scaledLocalX = initialLocalOffset.x * currentScaleX;
        const scaledLocalY = initialLocalOffset.y * currentScaleX;

        const cos = Math.cos(rad);
        const sin = Math.sin(rad);

        const worldOffsetX = scaledLocalX * cos - scaledLocalY * sin;
        const worldOffsetY = scaledLocalX * sin + scaledLocalY * cos;

        image.x(rect.x() + worldOffsetX);
        image.y(rect.y() + worldOffsetY);

        image.rotation(currentRotDeg);
        image.scaleX(currentScaleX);
        image.scaleY(currentScaleX); 
      }
      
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

  private handleFittingTransformEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity
  ): void {
    this.handleResizeEnd(targetNode, facilityGroup, fittingEntity);

    this.handleRotate(targetNode, facilityGroup, fittingEntity);

    const layer = this.konvaLayer || this.konvaGroup?.getLayer();
    layer?.batchDraw();
  }

  private handleResizeEnd(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity
  ): void {
    const rect = targetNode as Konva.Rect;
    const image = facilityGroup.findOne('Image') as Konva.Image;
    if (!rect) return;

    const scaleX = rect.scaleX();
    if (Math.abs(scaleX) <= 0.001) return;

    const fittingId = facilityGroup.id() || fittingEntity.identifier;
    
    const isSmallCoordSystem = rect.width() < 10;
    const baseWidth = rect.width();
    const finalRectWidth = baseWidth * scaleX;

    if (fittingEntity) {
      let actualWidth: number;
      if (isSmallCoordSystem) {
        actualWidth = finalRectWidth * 20; 
      } else {
        actualWidth = finalRectWidth;
      }
      if ('width' in fittingEntity) {
        (fittingEntity as any).width = actualWidth;
      }
    }

    rect.width(finalRectWidth);
    rect.scaleX(1);

    if (image) {
      const newImageWidth = image.width() * scaleX;
      const newImageHeight = image.height() * scaleX;

      image.width(newImageWidth);
      image.height(newImageHeight);
      image.offsetX(newImageWidth / 2);
      image.offsetY(newImageHeight / 2);
      
      image.scaleX(1);
      image.scaleY(1);
    }
    
    this.emitResizedEvent(fittingId, fittingEntity);
  }

  private handleRotate(
    targetNode: Konva.Node,
    facilityGroup: Konva.Group,
    fittingEntity: FittingEntity,
  ) {
    const rect = targetNode as Konva.Rect;
    
    const currentRotation = rect.rotation();
    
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

    const newRotationRad = (currentRotation * Math.PI) / 180;
    
    const newQuaternion = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0), 
      newRotationRad 
    );

    const newTransform = new THREE.Matrix4();
    newTransform.compose(position, newQuaternion, scale);
    
    fittingEntity.transform.copy(newTransform);
    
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
    const roomEntity = this.getRoomEntityFromParent(entity);
    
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

  /**
   * Emit selected event
   */
  protected emitSelectedEvent(identifier: string, facilityData: any): void {
    const entity = this.getEntity(identifier);
    const entityJson = entity ? convertEntityToJson(entity) : facilityData;
    const roomEntity = entity ? this.getRoomEntityFromParent(entity) : null;
    
    // Nếu là WindowEntity, emit window events
    if (entity && entity.category === Category.WINDOW) {
      this.eventBus?.emit('window-selected', {
        windowId: identifier,
        windowData: entityJson,
        roomEntity: roomEntity || null,
      });
    } else {
      this.eventBus?.emit('fitting-selected', {
        fittingId: identifier,
        fittingData: entityJson,
        roomEntity: roomEntity || null,
      });
    }
  }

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
    const roomEntity = this.getRoomEntityFromParent(entity);
    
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
  private getRoomEntityFromParent(facility: FacilityEntity): RoomEntity | null {
    if (!facility.parentIdentifier) {
      return null;
    }
    const roomHandler = RoomHandler.getInstance();
    return roomHandler.getEntity(facility.parentIdentifier) || null;
  }

  /**
   * Emit resized event
   */
  protected emitResizedEvent(facilityId: string, facility: FacilityEntity): void {
    const entity = facility as FittingEntity | WindowEntity;
    const entityData = convertEntityToJson(entity);
    const width = (entity as any).width || 200;
    const roomEntity = this.getRoomEntityFromParent(entity);
    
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
}
