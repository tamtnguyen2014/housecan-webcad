// src/Optiframe/Handler/StructureHandler.ts
import { EntityHandler } from './EntityHandler';
import { StructureEntity, BaseEntity } from '../Entity';
import Konva from 'konva';
import { StructureItem } from '../../Services';
import { Point2D } from '../Utils';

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
}

