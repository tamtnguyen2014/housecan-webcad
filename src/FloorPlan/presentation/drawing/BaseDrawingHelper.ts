/**
 * BaseDrawingHelper.ts
 * Base class chứa common utilities cho tất cả drawing helpers
 */

import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Point } from '../../types';
import { MetaData } from '../../types/Data';
import { GridHelper } from '../helpers/GridHelper';
import { SnapHandler } from '../../../Optiframe/Handler/SnapHandler';

export abstract class BaseDrawingHelper {
  protected stage: Konva.Stage;
  protected layer: Konva.Layer;
  protected drawGroup: Konva.Group;
  protected eventBus: EventBus;
  protected scale: number;
  protected gridHelper?: GridHelper;
  protected snapHandler: SnapHandler;

  protected isEnabled: boolean = false;

  constructor(
    stage: Konva.Stage,
    layer: Konva.Layer,
    drawGroup: Konva.Group,
    eventBus: EventBus,
    scale: number,
    gridHelper?: GridHelper
  ) {
    this.stage = stage;
    this.layer = layer;
    this.drawGroup = drawGroup;
    this.eventBus = eventBus;
    this.scale = scale;
    this.gridHelper = gridHelper;
    this.snapHandler = new SnapHandler(eventBus);

    // Setup SnapHelper if GridHelper is provided
    if (gridHelper) {
      this.snapHandler.setSnapHelper(gridHelper.getSnapHelper());
    }
  }

  /**
   * Common utilities - shared by all helpers
   */

  protected getCurrentMousePosition(): Point | null {
    // Fix Konva warning: set pointer position manually if not registered
    const pointer = this.stage.getPointerPosition();
    if (!pointer) {
      // Try to get from last known position or return null
      return null;
    }

    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point(pointer);

    return { x: localPos.x, y: localPos.y };
  }

  protected getCanvasPosition(e: MouseEvent): Point {
    // Lấy tọa độ từ event trực tiếp thay vì dùng stage.getPointerPosition()
    const rect = this.stage.container().getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Transform về coordinate system của drawGroup
    const transform = this.drawGroup.getAbsoluteTransform().copy().invert();
    const localPos = transform.point({ x, y });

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
    if (this.stage && this.stage.container()) {
      const container = this.stage.container();
      if (container) {
        container.style.cursor = cursor;
        console.log('[BaseDrawingHelper] Cursor set to:', cursor);
      }
    }
  }

  protected restoreCursor(): void {
    console.log('[BaseDrawingHelper] Restoring cursor to default');
    // Force restore cursor về default một cách mạnh mẽ
    if (this.stage && this.stage.container()) {
      const container = this.stage.container() as HTMLElement;
      if (container) {
        // Remove any inline cursor style
        container.style.cursor = '';
        // Set to default explicitly
        container.style.cursor = 'default';
        // Also try setting on document body if needed
        if (document.body) {
          document.body.style.cursor = 'default';
        }
        console.log(
          '[BaseDrawingHelper] Cursor restored to default, current style:',
          container.style.cursor
        );
      }
    }
  }

  protected stopEvent(e: Konva.KonvaEventObject<MouseEvent>): void {
    e.evt.stopPropagation();
    e.evt.preventDefault();
  }

  /**
   * Apply snap to position if snap is active
   * @param pos - Position to snap
   * @returns Snapped position or original position
   */
  protected applySnap(pos: Point): Point {
    return this.snapHandler.applySnap(pos) as Point;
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
