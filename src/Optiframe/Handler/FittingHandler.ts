// src/Optiframe/Handler/FittingHandler.ts
import { EntityHandler } from './EntityHandler';
import { FittingEntity } from '../Entity/FittingEntity';
import { FittingItem, BaseItem, Category } from '../../Services';
import { Point2D, MathUtils } from '../Utils/MathUtils';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import * as THREE from 'three';

/**
 * Handler cho FittingEntity
 * Xử lý tạo FittingEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FittingHandler extends EntityHandler<FittingEntity> {
  private static instance: FittingHandler | null = null;
  protected transformer: Konva.Transformer | null = null;
  protected selectedIds: Set<string> = new Set();
  private snapThreshold: number = ViewerConfig.NODE.SNAP_DISTANCE;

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

  /**
   * Override render để attach event handlers cho fitting
   */
  render(entity: FittingEntity): void {
    // Gọi parent render để thực hiện render cơ bản
    super.render(entity);

    // Attach event handlers cho fitting group sau khi đã được add vào konvaGroup
    // Sử dụng setTimeout để đảm bảo group đã được add vào konvaGroup
    setTimeout(() => {
      const entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (entityGroup) {
        this.setupFittingEventHandlers(entityGroup, entity);
      }
    }, 0);
  }

  // ============================================================================
  // Room Interaction Events
  // ============================================================================

  /**
   * Setup event handlers cho fitting group
   * Note: EntityHandler đã attach dragmove và dragend cho containment detection
   * Ta sẽ override dragmove và dragend để thêm logic riêng cho fitting (snap to wall)
   */
  private setupFittingEventHandlers(
    fittingGroup: Konva.Group,
    fitting: FittingEntity
  ): void {
    // Remove existing handlers to avoid duplicates
    fittingGroup.off('click');
    fittingGroup.off('dragstart');
    fittingGroup.off('dragmove');
    fittingGroup.off('dragend');
    fittingGroup.off('contextmenu');

    fittingGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, fitting);
    });

    fittingGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, fitting);
    });

    // Override dragmove để thêm snap to wall logic
    fittingGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, fitting);
    });

    // Override dragend để thêm logic riêng cho fitting
    fittingGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, fitting);
    });

    fittingGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleFittingContextMenu(e, fitting);
    });
  }

  private handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    fitting: FittingEntity
  ): void {
    e.cancelBubble = true;

    const { identifier } = fitting;
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(identifier)) {
        this.clearSelection();
      }
    }
    if (this.selectedIds.has(identifier)) {
      this.selectedIds.delete(identifier);
      this.eventBus?.emit('fitting-deselected', { fittingId: identifier });
    } else {
      this.selectedIds.add(identifier);
      // Convert FittingEntity to RawOpening-like format for compatibility
      const fittingData = this.convertEntityToRawData(fitting);
      this.eventBus?.emit('fitting-selected', { fittingId: identifier, fittingData: fittingData });
    }
    
    // Update transformer
    this._updateTransformer();
  }

  private handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    fitting: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    fittingGroup.setAttr('startPos', { x: fittingGroup.x(), y: fittingGroup.y() });
  }

  private handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    fitting: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    const fittingId = fittingGroup.id() || fitting.identifier;
    const fittingEntity = this.entities.items.find((f) => f.identifier === fittingId);
    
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

  private handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    fitting: FittingEntity
  ): void {
    const fittingGroup = e.target as Konva.Group;
    const fittingId = fittingGroup.id() || fitting.identifier;
    const fittingEntity = this.entities.items.find((f) => f.identifier === fittingId);
    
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

    // Detect containment và update parentIdentifier
    const position = { x: newX, y: newY };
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
    this.eventBus?.emit('fitting-moved', {
      id: fittingId,
      x: newX,
      y: newY,
      rotation: newRotation,
      fitting: this.convertEntityToRawData(fittingEntity),
      roomId: nextContainerId || null,
    });
  }

  // ============================================================================
  // Selection & Transformer
  // ============================================================================

  /**
   * Clear all selections
   */
  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear();
      this.eventBus?.emit('fitting-deselected', { fittingId: null });
      this._destroyTransformer();
    }
  }

  /**
   * Update transformer for selected fitting
   */
  private _updateTransformer(): void {
    this._destroyTransformer();
    if (this.selectedIds.size === 1) {
      const fittingId = this.selectedIds.values().next().value;
      if (!fittingId) {
        return;
      }
      const fittingExists = this.entities.items.find((f) => f.identifier === fittingId);
      if (!fittingExists) {
        this.selectedIds.delete(fittingId);
        return;
      }

      const fittingGroup = this.konvaGroup?.findOne(`#${fittingId}`) as Konva.Group;

      if (fittingGroup) {
        // Tìm rect với tên .opening-rect hoặc .fitting-rect để tương thích
        let rect = fittingGroup.findOne('.opening-rect') as Konva.Rect;
        if (!rect) {
          rect = fittingGroup.findOne('.fitting-rect') as Konva.Rect;
        }

        if (rect) {
          this.transformer = new Konva.Transformer({
            nodes: [rect],
            keepRatio: false,
            borderDash: [3, 3],
            rotateEnabled: false,
            centeredScaling: false,
            flipEnabled: false,
            enabledAnchors: ['middle-left', 'middle-right'],
          });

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

          // Add transformend event to persist size changes
          this.transformer.on('transformend', () => {
            const currentScaleX = rect.scaleX();

            if (currentScaleX <= 0) return;

            const fittingId = fittingGroup.id() || fittingExists.identifier;

            // VALIDATION: Check if fitting still exists in data
            const fittingInData = this.entities.items.find((f) => f.identifier === fittingId);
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

            // Step 3: Normalize Konva properties to prevent accumulation
            rect.scaleX(1);
            rect.width(isSmallCoordSystem ? finalWidth : actualWidth);

            // Step 4: Emit event for external listeners
            this.eventBus?.emit('fitting-resized', {
              id: fittingId,
              width: actualWidth,
              fitting: this.convertEntityToRawData(fittingInData),
            });

            rect.getLayer()?.batchDraw();
          });
          this.konvaGroup?.getLayer()?.add(this.transformer);
        }
      }
    }

    // Trigger redraw after transformer update
    this.konvaGroup?.getLayer()?.batchDraw();
  }

  /**
   * Destroy current transformer
   */
  private _destroyTransformer(): void {
    if (this.transformer) {
      this.transformer.destroy();
      this.transformer = null;
    }
  }

  // ============================================================================
  // Snap to Wall
  // ============================================================================

  /**
   * Tìm điểm snap gần nhất trên wall
   * @param pointX - X coordinate của fitting
   * @param pointY - Y coordinate của fitting
   * @param roomId - ID của room chứa fitting (optional)
   * @returns Snap point với position và rotation hoặc null
   */
  private findNearestWallSnapPoint(
    pointX: number,
    pointY: number,
    roomId: string | null
  ): { x: number; y: number; rotation: number } | null {
    // Lấy RoomHandler để access rooms
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const rooms = roomHandler.entities.items;

    if (!rooms || rooms.length === 0) return null;

    let minDistance = this.snapThreshold;
    let snapPoint: { x: number; y: number; rotation: number } | null = null;

    // Duyệt qua tất cả các rooms
    for (const roomEntity of rooms) {
      // Nếu có roomId, chỉ tìm trong room đó
      if (roomId && roomEntity.identifier !== roomId) continue;
      
      if (roomEntity.status !== 'active' || !roomEntity.polygon || roomEntity.polygon.length < 3) continue;

      // Lấy polygon của phòng và transform
      const roomPolygon = roomEntity.polygon;
      const roomTransform = roomEntity.transform;
      const transformData = MathUtils.extractTransformData(
        roomTransform.toArray ? roomTransform.toArray() : roomTransform
      );

      // Áp dụng transform để chuyển polygon sang world coordinates
      const transformedPolygon = roomPolygon.map((p: Point2D) => {
        const radians = (transformData.rotation * Math.PI) / 180;
        const cos = Math.cos(radians);
        const sin = Math.sin(radians);

        const rotatedX = p.x * cos - p.y * sin;
        const rotatedY = p.x * sin + p.y * cos;

        return {
          x: rotatedX + transformData.posX,
          y: rotatedY + transformData.posZ,
        };
      });

      // Tìm wall gần nhất trong room này
      for (let i = 0; i < transformedPolygon.length; i++) {
        const startPoint = transformedPolygon[i];
        const endPoint = transformedPolygon[(i + 1) % transformedPolygon.length];

        // Tính khoảng cách từ point đến wall line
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
          // Tính góc của wall (từ startPoint đến endPoint)
          const dx = endPoint.x - startPoint.x;
          const dy = endPoint.y - startPoint.y;
          // Tính góc theo độ (0° = hướng phải, tăng ngược chiều kim đồng hồ)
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

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Handle context menu
   */
  private handleFittingContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    fitting: FittingEntity
  ): void {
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
      fittingId: fitting.identifier || fitting.id,
      fittingData: this.convertEntityToRawData(fitting),
      top: mousePos.y,
      left: mousePos.x,
    });
  }

  /**
   * Convert FittingEntity to RawOpening-like format for compatibility
   */
  private convertEntityToRawData(fitting: FittingEntity): any {
    return {
      id: fitting.id,
      identifier: fitting.identifier,
      name: fitting.name,
      category: fitting.category,
      x: fitting.center?.x,
      y: fitting.center?.y,
      width: (fitting as any).width || 200,
      height: (fitting as any).height || 300,
      imagePath: fitting.imagePath,
      transform: fitting.transform,
      parentIdentifier: fitting.parentIdentifier,
    };
  }
  
}

