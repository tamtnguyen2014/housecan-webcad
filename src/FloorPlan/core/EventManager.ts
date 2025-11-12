import { ViewerConfig } from '../constants/ViewerConfig';
import { EventBus } from './EventBus';
import Konva from 'konva';

// Types for Konva events
export interface KonvaEvent {
  evt: Event;
  target: Konva.Node;
  currentTarget: Konva.Node;
  type: string;
}

export interface KonvaWheelEvent extends KonvaEvent {
  evt: WheelEvent;
}

export interface Position {
  x: number;
  y: number;
}

export interface Scale {
  x: number;
  y: number;
}

export class EventManager {
  private eventBus: EventBus;
  private stage: Konva.Stage;

  constructor(stage: Konva.Stage) {
    this.eventBus = EventBus.getInstance();
    this.stage = stage;
    this.init();
  }

  private init(): void {
    this.bindStageEvents();
  }

  private bindStageEvents(): void {
    // Xử lý wheel event cho zoom
    this.bindWheelEvent();

    // Xử lý drag events cho pan
    this.bindDragEvents();
  }

  private bindWheelEvent(): void {
    this.stage.on('wheel', (e: KonvaWheelEvent) => {
      e.evt.preventDefault();
      this.handleZoom(e);
    });
  }

  private bindDragEvents(): void {
    // Sử dụng stage draggable hoặc custom drag implementation
    this.stage.on('dragmove', (e: KonvaEvent) => {
      this.eventBus.emit('stage:dragmove', e);
    });
  }

  private handleZoom(e: KonvaWheelEvent): void {
    e.evt.preventDefault();
    const oldScale = this.stage.scaleX();
    const pointer = this.stage.getPointerPosition();

    if (!pointer) return;

    const mousePointTo: Position = {
      x: (pointer.x - this.stage.x()) / oldScale,
      y: (pointer.y - this.stage.y()) / oldScale,
    };

    // Calculate new scale with limits
    const direction = e.evt.deltaY > 0 ? -1 : 1;
    const newScale = Math.max(
      ViewerConfig.ZOOM.MIN_SCALE,
      Math.min(
        ViewerConfig.ZOOM.MAX_SCALE,
        oldScale * (1 + direction * ViewerConfig.ZOOM.SPEED)
      )
    );

    // Update stage scale
    const scale: Scale = { x: newScale, y: newScale };
    this.stage.scale(scale);

    // Calculate new position
    const newPos: Position = {
      x: pointer.x - mousePointTo.x * newScale,
      y: pointer.y - mousePointTo.y * newScale,
    };
    this.stage.position(newPos);
    this.stage.batchDraw();

    // Update grid
    this.eventBus.emit('stage:wheel', e);
  }

  public cacheLayersForDrag(): void {
    // Cache layers để tối ưu performance khi drag
    this.stage.getLayers().forEach((layer: Konva.Layer) => {
      layer.cache();
    });
  }

  public clearLayerCache(): void {
    this.stage.getLayers().forEach((layer: Konva.Layer) => {
      layer.clearCache();
    });
  }
}
