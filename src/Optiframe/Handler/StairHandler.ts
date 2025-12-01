// src/Optiframe/Handler/StairHandler.ts
import { EntityHandler } from './EntityHandler';
import { StairEntity } from '../Entity/StairEntity';
import { StairItem, BaseItem, Category } from '../../Services';
import { Point2D, MathUtils } from '../Utils/MathUtils';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { ViewerConfig } from '../../FloorPlan/constants/ViewerConfig';
import * as THREE from 'three';

/**
 * Handler cho StairEntity
 * Xử lý tạo StairEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class StairHandler extends EntityHandler<StairEntity> {
  // ========== SINGLETON PATTERN ==========
  private static instance: StairHandler | null = null;

  // ========== SELECTION & TRANSFORMER ==========
  protected transformer: Konva.Transformer | null = null;
  protected selectedIds: Set<string> = new Set();

  /**
   * Get singleton instance của StairHandler
   * @returns StairHandler instance
   */
  static getInstance(): StairHandler {
    if (!StairHandler.instance) {
      StairHandler.instance = new StairHandler();
    }
    return StairHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (StairHandler.instance) {
      StairHandler.instance.clear();
      StairHandler.instance = null;
    }
  }

  /**
   * Private constructor để đảm bảo chỉ có thể tạo instance qua getInstance()
   */
  private constructor() {
    super();
  }

  // ========== STAIR-SPECIFIC METHODS ==========

  createFromJson(rawData: any, rotation: number): StairEntity {
    const stairEntity = new StairEntity();
    stairEntity.setEntityByItem(rawData);
    return stairEntity;
  }

  /**
   * Override render để attach event handlers cho stair
   */
  render(entity: StairEntity): void {
    // Gọi parent render để thực hiện render cơ bản
    super.render(entity);

    // Attach event handlers cho stair group sau khi đã được add vào konvaGroup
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
        this.setupStairEventHandlers(entityGroup, entity);
      } else {
        console.warn('[STAIR HANDLER] Cannot find stair group after render:', {
          identifier: entity.identifier,
          id: entity.id,
          konvaGroupChildren: this.konvaGroup?.getChildren().length || 0
        });
      }
    }, 0);
  }

  /**
   * Setup event handlers cho stair group
   * Note: EntityHandler đã attach dragmove và dragend cho containment detection
   * Ta sẽ override dragmove và dragend để thêm logic riêng cho stair
   */
  private setupStairEventHandlers(
    stairGroup: Konva.Group,
    stair: StairEntity
  ): void {
    // Remove existing handlers to avoid duplicates
    stairGroup.off('click');
    stairGroup.off('dragstart');
    stairGroup.off('dragmove');
    stairGroup.off('dragend');
    stairGroup.off('contextmenu');

    // Attach click handler to group
    stairGroup.on('click', (e: Konva.KonvaEventObject<MouseEvent>) => {
      this.handleClick(e, stair);
    });

    // ✅ Đảm bảo image trong group có thể trigger click event lên group
    // addFacilityGroup đã có click handler trên image, nó sẽ fire event lên group
    // Ta chỉ cần đảm bảo group handler được gọi đúng
    // Không cần attach thêm handler vào image vì addFacilityGroup đã làm việc đó

    stairGroup.on('dragstart', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragStart(e, stair);
    });

    // Override dragmove để thêm snap to wall logic
    stairGroup.on('dragmove', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragMove(e, stair);
    });

    // Override dragend để thêm logic riêng cho stair
    stairGroup.on('dragend', (e: Konva.KonvaEventObject<DragEvent>) => {
      this.handleDragEnd(e, stair);
    });

    stairGroup.on('contextmenu', (e: Konva.KonvaEventObject<PointerEvent>) => {
      this.handleStairContextMenu(e, stair);
    });
  }

  /**
   * Handle click event
   */
  public handleClick(
    e: Konva.KonvaEventObject<MouseEvent>,
    stair: StairEntity
  ): void {
    e.cancelBubble = true;

    const { identifier } = stair;
    const isCtrlPressed = e.evt.ctrlKey || e.evt.metaKey;

    console.log('[STAIR HANDLER] handleClick called:', {
      identifier,
      isCtrlPressed,
      currentSelectedIds: Array.from(this.selectedIds),
      hasGroup: !!stair.group
    });

    if (!isCtrlPressed) {
      if (this.selectedIds.size !== 1 || !this.selectedIds.has(identifier)) {
        this.clearSelection();
      }
    }
    if (this.selectedIds.has(identifier)) {
      this.selectedIds.delete(identifier);
      this.eventBus?.emit('stair-deselected', { stairId: identifier });
      console.log('[STAIR HANDLER] Stair deselected');
    } else {
      this.selectedIds.add(identifier);
      // Convert StairEntity to RawOpening-like format for compatibility
      const stairData = this.convertEntityToRawData(stair);
      this.eventBus?.emit('stair-selected', { stairId: identifier, stairData: stairData });
      console.log('[STAIR HANDLER] Stair selected, updating transformer');
    }
    
    // Update transformer
    this._updateTransformer();
  }

  /**
   * Handle drag start
   */
  public handleDragStart(
    e: Konva.KonvaEventObject<DragEvent>,
    stair: StairEntity
  ): void {
    const stairGroup = e.target as Konva.Group;
    stairGroup.setAttr('startPos', { x: stairGroup.x(), y: stairGroup.y() });
  }

  /**
   * Handle drag move - stair không snap to wall, chỉ drag tự do
   */
  public handleDragMove(
    e: Konva.KonvaEventObject<DragEvent>,
    stair: StairEntity
  ): void {
    // Stair không cần snap to wall, chỉ drag tự do
    // EntityHandler đã xử lý containment detection
  }

  /**
   * Handle drag end - update position (không snap to wall)
   */
  public handleDragEnd(
    e: Konva.KonvaEventObject<DragEvent>,
    stair: StairEntity
  ): void {
    const stairGroup = e.target as Konva.Group;
    const stairId = stairGroup.id() || stair.identifier;
    const stairEntity = this.entities.items.find((s) => s.identifier === stairId);
    
    if (!stairEntity) return;

    // Lấy vị trí mới sau khi drag (không snap)
    const newX = stairGroup.x();
    const newY = stairGroup.y();
    const newRotation = stairGroup.rotation();

    console.log('[STAIR] Stair dragged to new position:', { x: newX, y: newY });

    // Update entity position
    stairEntity.center = { x: newX, y: newY };

    // Update transform if exists
    if (stairEntity.transform) {
      const position = new THREE.Vector3(newX, 0, -newY);
      if (typeof stairEntity.transform.setPosition === 'function') {
        stairEntity.transform.setPosition(position);
      } else if (Array.isArray(stairEntity.transform)) {
        stairEntity.transform[12] = newX;
        stairEntity.transform[14] = -newY;
      } else if (stairEntity.transform.elements) {
        stairEntity.transform.elements[12] = newX;
        stairEntity.transform.elements[14] = -newY;
      }
    }

    // Update rotation if entity has rotation property
    if (stairEntity && 'rotation' in stairEntity) {
      (stairEntity as any).rotation = newRotation;
    }

    // Detect containment và update parentIdentifier
    const position = { x: newX, y: newY };
    const { RoomHandler } = require('./RoomHandler');
    const roomHandler = RoomHandler.getInstance();
    const roomEntity = roomHandler.findRoomContainingPoint(position.x, position.y);
    const nextContainerId = roomEntity?.identifier ?? null;
    
    if (stairEntity && 'parentIdentifier' in stairEntity) {
      (stairEntity as any).parentIdentifier = nextContainerId || '';
    }

    // Emit containment event nếu có room container
    if (this.eventBus && roomEntity) {
      const roomMetadata = (this as any).extractRoomMetadata(roomEntity);
      this.eventBus.emit('entity-container-detected', {
        id: stairEntity.identifier,
        category: stairEntity.category,
        entityName: stairEntity.name,
        position: position,
        container: roomMetadata,
      });
    }

    // Emit event để notify outside
    this.eventBus?.emit('stair-moved', {
      id: stairId,
      x: newX,
      y: newY,
      rotation: newRotation,
      stair: this.convertEntityToRawData(stairEntity),
      roomId: nextContainerId || null,
    });
  }

  /**
   * Clear all selections
   */
  public clearSelection(): void {
    if (this.selectedIds.size > 0) {
      this.selectedIds.clear();
      this.eventBus?.emit('stair-deselected', { stairId: null });
      this._destroyTransformer();
    }
  }

  /**
   * Update transformer for selected stair
   */
  private _updateTransformer(): void {
    this._destroyTransformer();
    if (this.selectedIds.size === 1) {
      const stairId = this.selectedIds.values().next().value;
      if (!stairId) {
        return;
      }
      const stairExists = this.entities.items.find((s) => s.identifier === stairId);
      if (!stairExists) {
        this.selectedIds.delete(stairId);
        return;
      }

      // Tìm group bằng nhiều cách
      let stairGroup = this.konvaGroup?.findOne(`#${stairId}`) as Konva.Group;
      if (!stairGroup && stairExists.group) {
        stairGroup = stairExists.group;
      }
      if (!stairGroup && stairExists.id) {
        stairGroup = this.konvaGroup?.findOne(`#${stairExists.id}`) as Konva.Group;
      }
      // Fallback: tìm bằng cách duyệt qua children
      if (!stairGroup && this.konvaGroup) {
        const children = this.konvaGroup.getChildren();
        stairGroup = children.find((child) => {
          if (child instanceof Konva.Group) {
            return child.id() === stairId || child.id() === String(stairExists.id);
          }
          return false;
        }) as Konva.Group;
      }

      if (stairGroup) {
        console.log('[STAIR TRANSFORMER] Found stair group:', {
          id: stairGroup.id(),
          name: stairGroup.name(),
          children: stairGroup.getChildren().map(c => ({ type: c.className, name: c.name(), id: c.id() }))
        });

        // Tìm rect hoặc image trong stair group
        // addFacilityGroup tạo image với name: 'facility-image'
        let targetNode: Konva.Rect | Konva.Image | null = null;
        targetNode = stairGroup.findOne('.facility-image') as Konva.Image | null;
        if (!targetNode) {
          targetNode = stairGroup.findOne('Image') as Konva.Image | null;
        }
        if (!targetNode) {
          // Fallback: tìm bất kỳ node nào có thể transform
          const children = stairGroup.getChildren();
          const found = children.find((child) => 
            child instanceof Konva.Rect || child instanceof Konva.Image
          );
          if (found) {
            targetNode = found as Konva.Rect | Konva.Image;
          }
        }

        console.log('[STAIR TRANSFORMER] Target node found:', {
          hasTargetNode: !!targetNode,
          targetNodeType: targetNode?.className,
          targetNodeName: targetNode?.name()
        });

        if (targetNode) {
          this.transformer = new Konva.Transformer({
            nodes: [targetNode],
            keepRatio: true, // Stair thường giữ tỷ lệ
            borderDash: [3, 3],
            rotateEnabled: true,
            centeredScaling: false,
            flipEnabled: false,
          });

          this.transformer.on('transformend', () => {
            const stairId = stairGroup.id() || stairExists.identifier;
            const stairInData = this.entities.items.find((s) => s.identifier === stairId);
            if (!stairInData) {
              return;
            }

            // Update entity dimensions
            if (targetNode instanceof Konva.Rect) {
              const newWidth = targetNode.width() * targetNode.scaleX();
              const newHeight = targetNode.height() * targetNode.scaleY();
              if (stairInData && 'width' in stairInData) {
                (stairInData as any).width = newWidth;
              }
              if (stairInData && 'height' in stairInData) {
                (stairInData as any).height = newHeight;
              }
              targetNode.scaleX(1);
              targetNode.scaleY(1);
              targetNode.width(newWidth);
              targetNode.height(newHeight);
            } else if (targetNode instanceof Konva.Image) {
              const newWidth = targetNode.width() * targetNode.scaleX();
              const newHeight = targetNode.height() * targetNode.scaleY();
              if (stairInData && 'width' in stairInData) {
                (stairInData as any).width = newWidth;
              }
              if (stairInData && 'height' in stairInData) {
                (stairInData as any).height = newHeight;
              }
              targetNode.scaleX(1);
              targetNode.scaleY(1);
              targetNode.width(newWidth);
              targetNode.height(newHeight);
            }

            // Emit event for external listeners
            this.eventBus?.emit('stair-resized', {
              id: stairId,
              stair: this.convertEntityToRawData(stairInData),
            });

            targetNode.getLayer()?.batchDraw();
          });
          
          // Dùng konvaLayer thay vì konvaGroup?.getLayer() để đảm bảo transformer được add đúng
          const layer = this.konvaLayer || this.konvaGroup?.getLayer();
          if (layer) {
            layer.add(this.transformer);
            this.transformer.forceUpdate();
            this.transformer.moveToTop();
            layer.batchDraw();
            console.log('[STAIR TRANSFORMER] Transformer added to layer successfully', {
              layerName: layer.name(),
              transformerNodes: this.transformer.nodes().length
            });
          } else {
            console.warn('[STAIR TRANSFORMER] Layer not found, cannot add transformer', {
              hasKonvaLayer: !!this.konvaLayer,
              hasKonvaGroup: !!this.konvaGroup,
              konvaGroupLayer: !!this.konvaGroup?.getLayer()
            });
          }
        } else {
          console.warn('[STAIR TRANSFORMER] Target node not found in stair group');
        }
      } else {
        console.warn('[STAIR TRANSFORMER] Stair group not found:', {
          stairId,
          identifier: stairExists.identifier,
          id: stairExists.id,
          konvaGroupChildren: this.konvaGroup?.getChildren().length || 0
        });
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

  /**
   * Handle context menu
   */
  private handleStairContextMenu(
    e: Konva.KonvaEventObject<PointerEvent>,
    stair: StairEntity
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

    this.eventBus?.emit('stair-context-menu', {
      stairId: stair.identifier || stair.id,
      stairData: this.convertEntityToRawData(stair),
      top: mousePos.y,
      left: mousePos.x,
    });
  }


  /**
   * Convert StairEntity to RawOpening-like format for compatibility
   */
  private convertEntityToRawData(stair: StairEntity): any {
    return {
      id: stair.id,
      identifier: stair.identifier,
      name: stair.name,
      category: stair.category,
      x: stair.center?.x,
      y: stair.center?.y,
      width: (stair as any).width || 200,
      height: (stair as any).height || 300,
      imagePath: stair.imagePath,
      transform: stair.transform,
      parentIdentifier: stair.parentIdentifier,
    };
  }
}