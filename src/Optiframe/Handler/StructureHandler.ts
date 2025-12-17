// src/Optiframe/Handler/StructureHandler.ts
import { EntityHandler } from './EntityHandler';
import { StructureEntity, BaseEntity } from '../Entity';
import Konva from 'konva';
import { StructureItem } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';

/**
 * Handler cho StructureEntity
 * Xử lý tạo StructureEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class StructureHandler extends EntityHandler<StructureEntity> {
  private static instance: StructureHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của StructureHandler
   * @returns StructureHandler instance
   */
  static getInstance(): StructureHandler {
    if (!StructureHandler.instance) {
      StructureHandler.instance = new StructureHandler();
    }
    return StructureHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (StructureHandler.instance) {
      StructureHandler.instance.clear();
      StructureHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  createEntity(): StructureEntity {
    const structureEntity = new StructureEntity();
    this.addEntity(structureEntity);
    return structureEntity;
  }

  getEntity(identifier: string): StructureEntity | null {
    return this.entities.getByIdentifier(identifier) as StructureEntity | null;
  }

  createFromJson(rawData: any, rotation: number): StructureEntity {
    const structureEntity = new StructureEntity();
    structureEntity.setEntityByItem(rawData);
    return structureEntity;
  }

  createFromPosition(position: Point2D, item: StructureItem): StructureEntity {
    const structureEntity = new StructureEntity();
    structureEntity.setEntityByItem(item as StructureItem);
    structureEntity.setPosition(position);
    this.addEntity(structureEntity);
    return structureEntity;
  }
  
  createFromItem(item: StructureItem): StructureEntity {
    const structureEntity = new StructureEntity();
    structureEntity.setEntityByItem(item as StructureItem);
    return structureEntity;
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

    // Setup click listener riêng cho StructureHandler
    const stage = konvaLayer.getStage();
    if (stage) {
      const eventName = 'click.clearStructureSelection';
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
    // Clear selectedIds
    this.selectedIds.clear();
    
    // Destroy transformer
    this.destroyTransformer();
    
    // Batch draw để update UI
    this.konvaLayer?.batchDraw();
    
    // Emit event để notify UI
    this.eventBus?.emit('entity-deselected', {
      entityId: null,
    });
  }
}

