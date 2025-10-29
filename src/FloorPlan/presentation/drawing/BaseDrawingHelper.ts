/**
 * BaseDrawingHelper.ts
 * Base class chứa common utilities cho tất cả drawing helpers
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';

/**
 * Point interface - shared by all drawing helpers
 */
export interface Point {
  x: number;
  y: number;
}

export abstract class BaseDrawingHelper {
  protected stage: Konva.Stage;
  protected layer: Konva.Layer;
  protected drawGroup: Konva.Group;
  protected eventBus: EventBus;
  protected scale: number;

  protected isEnabled: boolean = false;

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
  }

  /**
   * Common utilities - shared by all helpers
   */

  protected getCurrentMousePosition(): Point | null {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) return null;

    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  protected getCanvasPosition(e: MouseEvent): Point {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) return { x: 0, y: 0 };

    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  protected getStagePosition(): Point | null {
    const pointer = this.stage.getPointerPosition();
    if (!pointer) return null;

    const transform = this.stage.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  protected setCursor(cursor: string): void {
    if (this.stage.container()) {
      this.stage.container().style.cursor = cursor;
    }
  }

  protected restoreCursor(): void {
    this.setCursor('default');
  }

  protected stopEvent(e: Konva.KonvaEventObject<MouseEvent>): void {
    e.evt.stopPropagation();
    e.evt.preventDefault();
  }

  /**
   * Abstract methods - implement by subclasses
   */

  abstract enable(config?: any): void;
  abstract disable(): void;

  abstract handleMouseDown(e: Konva.KonvaEventObject<MouseEvent>): void;
  abstract handleMouseMove(e: Konva.KonvaEventObject<MouseEvent>): void;
  abstract handleMouseUp?(e: Konva.KonvaEventObject<MouseEvent>): void;
  abstract handleDblClick?(e: Konva.KonvaEventObject<MouseEvent>): void;
}
