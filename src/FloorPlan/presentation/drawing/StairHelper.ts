/**
 * StairHelper.ts
 * Stair drawing helper - sử dụng PlaceableDrawingHelper
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { PlaceableDrawingHelper } from './PlaceableDrawingHelper';
import { PlaceableConfig } from '../../types';
import { Point } from '../../types';

export interface StairType {
  name: string;
  imagePath?: string;
  width: number;
  height: number;
}

export class StairHelper {
  private stage: Konva.Stage;
  private layer: Konva.Layer;
  private drawGroup: Konva.Group;
  private eventBus: EventBus;
  private scale: number;

  // Composition: sử dụng PlaceableDrawingHelper
  private placeableHelper: PlaceableDrawingHelper;

  // Stair types - mỗi loại có konvaGroup riêng
  public static readonly STAIR_GROUP_1 = new Konva.Group({ name: 'stair-1' });
  public static readonly STAIR_GROUP_2 = new Konva.Group({ name: 'stair-2' });
  public static readonly STAIR_GROUP_3 = new Konva.Group({ name: 'stair-3' });
  public static readonly STAIR_GROUP_4 = new Konva.Group({ name: 'stair-4' });
  public static readonly STAIR_GROUP_5 = new Konva.Group({ name: 'stair-5' });
  public static readonly STAIR_GROUP_6 = new Konva.Group({ name: 'stair-6' });

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.stage = stage;
    this.layer = layer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;

    // Initialize PlaceableDrawingHelper
    this.placeableHelper = new PlaceableDrawingHelper(
      stage,
      layer,
      drawGroup,
      eventBus,
      scale
    );
  }

  /**
   * Enable stair drawing with stair type
   */
  enable(stairType: StairType): void {
    const config: PlaceableConfig = {
      name: stairType.name,
      imagePath: stairType.imagePath,
      width: stairType.width / 100, // Convert pixels to meters
      height: stairType.height / 100,
      eventName: 'stair-created',
      createDataCallback: (pos: Point) => ({
        identifier: `stair_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: stairType.name,
        type: 'stair',
        width: stairType.width / 100,
        height: stairType.height / 100,
        x: pos.x,
        y: pos.y,
        imagePath: stairType.imagePath,
        transform: this.createTransform(pos),
      }),
    };

    this.placeableHelper.enable(config);
  }

  /**
   * Disable stair drawing
   */
  disable(): void {
    this.placeableHelper.disable();
  }

  /**
   * Check if currently drawing
   */
  isDrawing(): boolean {
    return (this.placeableHelper as any).isEnabled || false;
  }

  /**
   * Create transform matrix for stair
   */
  private createTransform(pos: Point): number[] {
    // Convert Point to transform matrix (Three.js Matrix4)
    const THREE = require('three');
    return new THREE.Matrix4().setPosition(pos.x, 0, pos.y).toArray();
  }

  /**
   * Get stair group by type
   */
  static getStairGroup(stairNumber: string): Konva.Group {
    switch (stairNumber) {
      case '1':
        return this.STAIR_GROUP_1;
      case '2':
        return this.STAIR_GROUP_2;
      case '3':
        return this.STAIR_GROUP_3;
      case '4':
        return this.STAIR_GROUP_4;
      case '5':
        return this.STAIR_GROUP_5;
      case '6':
        return this.STAIR_GROUP_6;
      default:
        return this.STAIR_GROUP_1;
    }
  }

  /**
   * Get all stair groups
   */
  static getAllStairGroups(): Konva.Group[] {
    return [
      this.STAIR_GROUP_1,
      this.STAIR_GROUP_2,
      this.STAIR_GROUP_3,
      this.STAIR_GROUP_4,
      this.STAIR_GROUP_5,
      this.STAIR_GROUP_6,
    ];
  }
}
