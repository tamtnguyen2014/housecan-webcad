// src/Optiframe/Handler/PillarHandler.ts
import { StructureHandler } from './StructureHandler';
import { PillarEntity } from '../Entity/PillarEntity';
import Konva from 'konva';
import { Point2D } from '../Utils';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { Category, StructureItem, BaseItem } from '../../Services';
import * as THREE from 'three';

/**
 * Handler cho PillarEntity
 * Kế thừa từ StructureHandler (abstract class)
 * Xử lý tạo PillarEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class PillarHandler extends StructureHandler<PillarEntity> {
  private static instance: PillarHandler | null = null;

  private constructor() {
    super();
  }

  // ============================================================================
  // Singleton & Instance Management
  // ============================================================================

  /**
   * Get singleton instance của PillarHandler
   * @returns PillarHandler instance
   */
  static getInstance(): PillarHandler {
    if (!PillarHandler.instance) {
      PillarHandler.instance = new PillarHandler();
    }
    return PillarHandler.instance;
  }

  /**
   * Reset singleton instance (chủ yếu dùng cho testing)
   */
  static resetInstance(): void {
    if (PillarHandler.instance) {
      PillarHandler.instance.clear();
      PillarHandler.instance = null;
    }
  }

  // ============================================================================
  // Entity Management
  // ============================================================================

  /**
   * Tạo pillar entity mới
   */
  createEntity(): PillarEntity {
    const pillarEntity = new PillarEntity();
    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  /**
   * Get pillar entity by identifier
   */
  getEntity(identifier: string): PillarEntity | null {
    return this.entities.getByIdentifier(identifier) as PillarEntity | null;
  }

  /**
   * Tạo pillar từ item
   */
  createFromItem(item: BaseItem): PillarEntity {
    const pillarEntity = new PillarEntity();
    if (item.category === Category.PILLAR || item.category === Category.STRUCTURE) {
      pillarEntity.setEntityByItem(item as StructureItem);
    }
    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  /**
   * Tạo pillar từ position và structure item
   * Implement abstract method từ StructureHandler
   */
  createFromPosition(position: Point2D, item: StructureItem): PillarEntity {
    const pillarEntity = new PillarEntity();
    pillarEntity.setEntityByItem(item);
    pillarEntity.center = position;
    this.addEntity(pillarEntity);
    return pillarEntity;
  }

  /**
   * Tạo pillar từ JSON data (khi load từ file)
   * Implement abstract method từ EntityHandler
   */
  createFromJson(rawData: any, rotation: number): PillarEntity {
    const pillarEntity = new PillarEntity();
    
    // Deserialize từ rawData
    if (rawData.identifier) {
      pillarEntity.identifier = rawData.identifier;
    }
    if (rawData.name) {
      pillarEntity.name = rawData.name;
    }
    if (rawData.center) {
      pillarEntity.center = rawData.center;
    }
    if (rawData.transform) {
      if (rawData.transform instanceof THREE.Matrix4) {
        pillarEntity.transform = rawData.transform;
      } else if (Array.isArray(rawData.transform)) {
        pillarEntity.transform.fromArray(rawData.transform);
      }
    }
    if (rawData.width) {
      pillarEntity.width = rawData.width;
    }
    if (rawData.height) {
      pillarEntity.height = rawData.height;
    }
    if (rawData.color) {
      pillarEntity.color = rawData.color;
    }
    if (rawData.rotation !== undefined) {
      pillarEntity.rotation = rawData.rotation;
    }
    if (rawData.parentIdentifier) {
      pillarEntity.parentIdentifier = rawData.parentIdentifier;
    }
    if (rawData.project_room_id !== undefined) {
      pillarEntity.project_room_id = rawData.project_room_id;
    }

    this.addEntity(pillarEntity);
    
    if (this.isContextReady()) {
      this.render(pillarEntity);
    }

    return pillarEntity;
  }

  /**
   * Tạo pillar từ rectangle (2 điểm: start và end)
   * Dùng khi vẽ bằng drag mode
   * @param startPos - Điểm bắt đầu (góc trên-trái)
   * @param endPos - Điểm kết thúc (góc dưới-phải)
   * @param item - StructureItem (optional)
   * @returns PillarEntity đã được tạo
   */
  createFromRectangle(
    startPos: Point2D,
    endPos: Point2D,
    item?: StructureItem
  ): PillarEntity {
    // Tính toán center
    const centerX = (startPos.x + endPos.x) / 2;
    const centerY = (startPos.y + endPos.y) / 2;

    // Tính toán kích thước (width và height)
    const width = Math.abs(endPos.x - startPos.x);
    const height = Math.abs(endPos.y - startPos.y);

    // Lấy giá trị lớn hơn để tạo hình vuông
    const size = Math.max(width, height, 0.1); // Minimum size 0.1 meters

    // Tạo PillarEntity
    const pillarEntity = this.createEntity();
    pillarEntity.category = Category.PILLAR;
    pillarEntity.name = item?.name_ja || item?.name_en || 'Pillar';
    
    // Set properties
    pillarEntity.center = { x: centerX, y: centerY };
    pillarEntity.setSize(size);

    // Set item properties nếu có
    if (item) {
      pillarEntity.setEntityByItem(item);
      // Override size nếu item có size lớn hơn
      const itemSize = Math.max(
        item.attributes?.width || size,
        item.attributes?.height || size
      );
      pillarEntity.setSize(Math.max(size, itemSize));
    }

    // Render pillar (nếu context ready)
    if (this.isContextReady()) {
      console.log('[PILLAR] PillarHandler context ready, rendering pillar:', pillarEntity.identifier);
      this.render(pillarEntity);
    } else {
      console.warn('[PILLAR] PillarHandler context not ready, pillar will be rendered later');
    }

    return pillarEntity;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Render một pillar entity
   * Sử dụng super.render() từ EntityHandler để xử lý render cơ bản
   */
  render(entity: PillarEntity): void {
    super.render(entity);
    
    // Update entity.group reference sau khi render
    setTimeout(() => {
      const entityGroup = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
      if (entityGroup) {
        entity.group = entityGroup;
      }
    }, 0);
  }
}
