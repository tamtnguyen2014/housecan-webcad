import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import { EntityHandler } from './EntityHandler';
import { FacilityEntity } from '../Entity';
import { Point2D, MathUtils } from '../Utils';
import Konva from 'konva';
import * as THREE from 'three';
import { BaseItem, FacilityItem } from '../../Services';
import { RoomHandler } from './RoomHandler';
import { EventBus } from '../../FloorPlan/core/EventBus';
/**
 * Base Handler class cho tất cả Facility handlers (Stair, Fitting, Equipment, ...)
 * Cung cấp các hàm chung cho facility entities
 */
export abstract class FacilityHandler extends EntityHandler<FacilityEntity> {
  protected snapThreshold: number = ViewerConfig.NODE.SNAP_DISTANCE;
  private containmentState: Map<string, string | null> = new Map();
  private _cachedRoomHandler: any = null;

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

  // ============================================================================
  // Entity Management
  // ============================================================================

  /**
   * Override render để attach event handlers cho facility entity
   */
  render(entity: FacilityEntity): void {
    // Gọi parent render để thực hiện render cơ bản
    super.render(entity);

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
        
        setTimeout(() => {
          this.detectEntityContainment(entityGroup, entity);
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
      this.detectEntityContainment(facilityGroup, facility);
    });

    // Override dragend để thêm logic riêng
    facilityGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, facility);
      this.detectEntityContainment(facilityGroup, facility);
    });

    facilityGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleContextMenu(e, facility);
    });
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

    const { identifier } = facility;
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(identifier)) {
        this.clearSelection();
      }
    }
    
    if (this.selectedIds.has(identifier)) {
      this.selectedIds.delete(identifier);
      this.emitDeselectedEvent(identifier);
    } else {
      this.selectedIds.add(identifier);
      const facilityData = this.convertEntityToRawData(facility);
      this.emitSelectedEvent(identifier, facilityData);
    }
    
    // Update transformer
    this._updateTransformer();
  }

  /**
   * Handle drag start
   * Các class con có thể override để thêm logic riêng
   */
  protected handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    facility: FacilityEntity
  ): void {
    const facilityGroup = e.target as Konva.Group;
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
    // Default: không làm gì, EntityHandler đã xử lý containment detection
    // Các class con có thể override để thêm snap to wall logic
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

    // Lấy vị trí mới sau khi drag
    let newX = facilityGroup.x();
    let newY = facilityGroup.y();
    let newRotation = facilityGroup.rotation();

    // Update entity position
    facilityEntity.center = { x: newX, y: newY };

    // Update transform if exists
    if (facilityEntity.transform) {
      const position = new THREE.Vector3(newX, 0, -newY);
      if (typeof facilityEntity.transform.setPosition === 'function') {
        facilityEntity.transform.setPosition(position);
      } else if (Array.isArray(facilityEntity.transform)) {
        facilityEntity.transform[12] = newX;
        facilityEntity.transform[14] = -newY;
      } else if (facilityEntity.transform.elements) {
        facilityEntity.transform.elements[12] = newX;
        facilityEntity.transform.elements[14] = -newY;
      }
    }

    // Update rotation if entity has rotation property
    if (facilityEntity && 'rotation' in facilityEntity) {
      (facilityEntity as any).rotation = newRotation;
    }

    // Detect containment sẽ được gọi từ dragend event handler
    const position = { x: newX, y: newY };
    // Lazy load RoomHandler một cách an toàn
    const roomHandler = this.getRoomHandlerInstance();
    if (!roomHandler) {
      return;
    }
    
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    const nextContainerId = roomEntity?.identifier ?? null;

    // Emit event để notify outside
    this.emitMovedEvent(facilityId, newX, newY, newRotation, facilityEntity, nextContainerId);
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
    this.transformer = new Konva.Transformer({
      nodes: [targetNode],
      keepRatio: this.shouldKeepRatio(),
      borderDash: [3, 3],
      rotateEnabled: this.shouldEnableRotation(),
      centeredScaling: false,
      flipEnabled: false,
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
    const facilityId = facilityGroup.id() || facility.identifier;
    const facilityInData = this.entities.items.find((f) => f.identifier === facilityId);
    if (!facilityInData) {
      return;
    }

    // Update entity dimensions
    if (targetNode instanceof Konva.Rect || targetNode instanceof Konva.Image) {
      const newWidth = targetNode.width() * targetNode.scaleX();
      const newHeight = targetNode.height() * targetNode.scaleY();
      
      if (facilityInData && 'width' in facilityInData) {
        (facilityInData as any).width = newWidth;
      }
      if (facilityInData && 'height' in facilityInData) {
        (facilityInData as any).height = newHeight;
      }
      
      targetNode.scaleX(1);
      targetNode.scaleY(1);
      
      if (targetNode instanceof Konva.Rect) {
        targetNode.width(newWidth);
        targetNode.height(newHeight);
      } else if (targetNode instanceof Konva.Image) {
        targetNode.width(newWidth);
        targetNode.height(newHeight);
      }
    }

    // Emit resized event
    this.emitResizedEvent(facilityId, facilityInData);

    targetNode.getLayer()?.batchDraw();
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
   * Convert FacilityEntity to raw data format for compatibility
   */
  protected convertEntityToRawData(facility: FacilityEntity): any {
    return {
      id: facility.id,
      identifier: facility.identifier,
      name: facility.name,
      category: facility.category,
      x: facility.center?.x,
      y: facility.center?.y,
      width: (facility as any).width || 200,
      height: (facility as any).height || 300,
      imagePath: facility.imagePath,
      transform: facility.transform,
      parentIdentifier: facility.parentIdentifier,
    };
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
    // Lazy load RoomHandler một cách an toàn
    const roomHandler = this.getRoomHandlerInstance();
    if (!roomHandler || !roomHandler.entities) {
      return null;
    }
    console.log("PointX:", pointX, "PointY:", pointY);
    
    const rooms = roomHandler.entities.items;

    if (!rooms || rooms.length === 0) return null;

    let minDistance = this.snapThreshold;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    for (const roomEntity of rooms) {
      if (roomId && roomEntity.identifier !== roomId) continue;
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      const roomPolygon = roomEntity.polygon;

      // Nếu room là scan data (load từ JSON), sử dụng transform từ roomEntity.transform
      // Nếu room là vẽ mới (isScanData = false), sử dụng transform từ Konva group (transform mới nhất từ drag event)
      let roomTransform = roomEntity.transform;
      
      if (roomEntity.isScanData) {
        // Room load từ JSON: sử dụng transform từ roomEntity.transform trực tiếp
        // Không cần lấy từ Konva group vì transform đã được set đúng từ JSON
        roomTransform = roomEntity.transform;
      } else if (roomEntity.group) {
        // Room vẽ mới: lấy transform từ Konva group - đây là transform mới nhất khi room move
        console.log('[FACILITY] roomEntity.group:', roomEntity.group);
        const roomGroup = roomEntity.group as Konva.Group;
        const groupPos = roomGroup.position();
        console.log('[FACILITY] groupPos:', groupPos);
        const groupRotation = roomGroup.rotation();
        // Tạo transform matrix từ Konva group transform
        // Sử dụng cùng cách tạo transform như trong RoomHandler để đảm bảo nhất quán
        const newTransform = new THREE.Matrix4();
        newTransform.makeRotationY((groupRotation * Math.PI) / 180);
        newTransform.setPosition(groupPos.x, 0, -groupPos.y);
        roomTransform = newTransform;
      }
      
      // Extract transform data từ transform matrix
      let transformData = MathUtils.extractTransformData(
        roomTransform.toArray ? roomTransform.toArray() : roomTransform
      );
      if (roomEntity.isScanData) {
        transformData = roomEntity.transform;
      }

      // Transform polygon từ local coordinate sang world coordinate
      // Polygon là local coordinate (không đổi), transform là world coordinate transform (thay đổi khi room move)
      let transformedPolygon = roomPolygon.map((p: Point2D) => {
        const radians = (transformData.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        // Rotate point trong local coordinate
        const rotatedX = p.x * cos - p.y * sin;
        const rotatedY = p.x * sin + p.y * cos;

        // Translate sang world coordinate
        // Lưu ý: world coordinate có trục ngang là y, trục dọc là x
        // transformData.posX là x (trục dọc), transformData.posZ là y (trục ngang) nhưng đã được negate trong transform
        return {
          x: rotatedX + transformData.posX,
          y: rotatedY + transformData.posZ,
        };
      });
      if (roomEntity.isScanData) {
        transformedPolygon = MathUtils.applyTransform(
          roomPolygon,
          roomEntity.transform || []
        );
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
          const dx = endPoint.x - startPoint.x;
          const dy = endPoint.y - startPoint.y;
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
   * Clear all entities and containment state
   */
  clear(): void {
    super.clear();
    this.containmentState.clear();
  }

  // ============================================================================
  // Room Containment Detection
  // ============================================================================

  /**
   * Helper function để lazy load RoomHandler một cách an toàn
   * Tránh circular dependency và HMR issues
   */
  /**
   * Helper function để lazy load RoomHandler một cách an toàn
   * Tránh circular dependency và HMR issues
   * Sử dụng cache để tránh require nhiều lần
   */
  private getRoomHandlerInstance(): any {
    // Kiểm tra cache trước
    if (this._cachedRoomHandler && typeof this._cachedRoomHandler.findRoomContainingPoint === 'function') {
      return this._cachedRoomHandler;
    }
    
    try {
      // Lazy import với try-catch để tránh lỗi HMR
      // Dynamic require để tránh circular dependency tại compile time
      if (!RoomHandler || !RoomHandler.getInstance()) {
        return null;
      }

      
      const roomHandler = RoomHandler.getInstance();
      
      if (roomHandler && typeof roomHandler.findRoomContainingPoint === 'function') {
        // Cache instance để tránh require lại
        this._cachedRoomHandler = roomHandler;
        return roomHandler;
      }
    } catch (error) {
      // Clear cache nếu có lỗi (HMR update)
      this._cachedRoomHandler = null;
      // Silently fail để tránh spam console khi HMR update
    }
    return null;
  }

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
   * Detect room containment cho facility entity
   */
  protected detectEntityContainment(
    entityGroup: Konva.Group,
    entity: FacilityEntity
  ): void {
    const position = this.getEntityStagePosition(entityGroup, entity);
    
    // Lazy load RoomHandler một cách an toàn
    const roomHandler = this.getRoomHandlerInstance();
    if (!roomHandler) {
      return;
    }
    
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    
    const nextContainerId = roomEntity?.identifier ?? null;
    const previousContainerId = this.containmentState.get(entity.identifier) ?? null;
    
    if (previousContainerId === nextContainerId) {
      return;
    }

    this.containmentState.set(entity.identifier, nextContainerId);
    
    if (entity && 'parentIdentifier' in entity) {
      (entity as any).parentIdentifier = nextContainerId || '';
    }
    
    if (this.eventBus && roomEntity) {
      const roomMetadata = this.extractRoomMetadata(roomEntity);
      this.eventBus.emit('entity-container-detected', {
        id: entity.identifier,
        category: entity.category,
        entityName: entity.name,
        position: { x: position.x, y: position.y },
        container: roomMetadata,
      });
    }
  }

  /**
   * Lấy stage position của entity từ Konva group
   */
  private getEntityStagePosition(
    entityGroup: Konva.Group,
    entity: FacilityEntity
  ): { x: number; y: number } {
    const center = {
      x: entityGroup.x(),
      y: entityGroup.y(),
    };
    
    return {
      x: center.x,
      y: center.y,
    };
  }

  // ============================================================================
  // Abstract Methods - các class con phải implement
  // ============================================================================

  /**
   * Emit selected event
   * Abstract method - các class con phải implement với event name riêng
   */
  protected abstract emitSelectedEvent(identifier: string, facilityData: any): void;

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