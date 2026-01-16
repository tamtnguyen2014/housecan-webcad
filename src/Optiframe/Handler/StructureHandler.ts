// src/Optiframe/Handler/StructureHandler.ts
import { EntityHandler } from './EntityHandler';
import { BaseEntity } from '../Entity';
import Konva from 'konva';
import { StructureItem, BaseItem } from '../../Services';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { IEntity } from '../Interfaces';

/**
 * Abstract base handler cho Structure entities (Wall, Pillar, etc.)
 * Concrete classes như WallHandler sẽ kế thừa từ class này
 */
export abstract class StructureHandler<TEntity extends IEntity> extends EntityHandler<TEntity> {
  protected constructor() {
    super();
  }

  // ============================================================================
  // Entity Management - Abstract methods
  // ============================================================================

  /**
   * Tạo entity từ position và item
   * Concrete class phải implement
   */
  abstract createFromPosition(position: Point2D, item: StructureItem): TEntity;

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

  public refreshTransformer(): void {
    // Structure entities (Walls/Pillars) might not use standard transformer interactions
    // or handle them via node dragging.
    // So this can be empty or destroy transformer to be safe.
    this.destroyTransformer();
  }
}

