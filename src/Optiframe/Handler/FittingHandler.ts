// src/Optiframe/Handler/FittingHandler.ts
import { EntityHandler } from './EntityHandler';
import { FittingEntity } from '../Entity/FittingEntity';
import { FittingItem, BaseItem, Category } from '../../Services';
import { Point2D, MathUtils } from '../Utils/MathUtils';
import Konva from 'konva';
import { EventBus } from '../../FloorPlan/core/EventBus';

/**
 * Handler cho FittingEntity
 * Xử lý tạo FittingEntity từ các nguồn khác nhau VÀ render lên Konva
 * Singleton pattern - chỉ có 1 instance duy nhất
 */
export class FittingHandler extends EntityHandler<FittingEntity> {
  // ========== SINGLETON PATTERN ==========
  private static instance: FittingHandler | null = null;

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

  /**
   * Private constructor để đảm bảo chỉ có thể tạo instance qua getInstance()
   */
  private constructor() {
    super();
  }

  // ========== FITTING-SPECIFIC METHODS ==========

  createFromJson(rawData: any, rotation: number): FittingEntity {
    const fittingEntity = new FittingEntity();
    fittingEntity.setEntityByItem(rawData);
    return fittingEntity;
  } 
  
}

