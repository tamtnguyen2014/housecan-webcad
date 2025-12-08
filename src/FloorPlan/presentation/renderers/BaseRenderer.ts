import { IRenderer } from './IRenderer';
import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { IBaseData } from '../../types/Data';

export abstract class BaseRenderer<TData extends IBaseData>
  implements IRenderer<TData>
{
  data: TData[] = [];
  konvaGroup: Konva.Group;
  eventBus: EventBus;
  scale: number;
  protected selectedIds: Set<string> = new Set();
  protected transformer: Konva.Transformer | null = null;

  constructor(
    initialData: TData[],
    konvaGroup: Konva.Group,
    eventBus: EventBus,
    scale: number
  ) {
    this.data = initialData;
    this.konvaGroup = konvaGroup;
    this.eventBus = eventBus || EventBus.getInstance();
    this.scale = scale;
  }

  updateData(newData: TData[]): void {
    this.data = newData;
  }

  abstract drawAll(): void;
  handleClick(e: Konva.KonvaEventObject<MouseEvent>, itemData: TData): void {
    // Shared selection toggle logic
    const identifier = itemData.identifier;
    if (this.selectedIds.has(identifier)) {
      this.selectedIds.delete(identifier);
      this.removeHighlight(identifier);
    } else {
      this.selectedIds.add(identifier);
      this.applyHighlight(identifier);
    }
    this.updateTransformer();
    this.eventBus.emit(
      `${this.getType()}-selection-changed`,
      Array.from(this.selectedIds)
    );
  }

  // Shared drag handlers (similar to your RoomRenderer)
  handleDragStart(e: Konva.KonvaEventObject<DragEvent>, itemData: TData): void {
    /* ... */
  }
  handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void {
    /* Move selected together */
  }
  handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void {
    /* Calculate delta, update data, emit event */
  }

  handleResizeEnd(e: Konva.KonvaEventObject<Event>): void {
    /* Shared resize logic, emit event */
  }

  clearSelection(): void {
    this.selectedIds.forEach((id) => this.removeHighlight(id));
    this.selectedIds.clear();
    this.eventBus.emit(`${this.getType()}-selection-changed`, []);
  }

  protected abstract getType(): string; // e.g., 'room', 'wall' for event names

  protected applyHighlight(id: string): void {
    /* Shared highlight logic */
  }
  protected removeHighlight(id: string): void {
    /* ... */
  }
  protected updateTransformer(): void {
    /* Create/destroy Konva.Transformer */
  }

  // Utility methods, e.g., getBbox(point: Point[]): BoundingBox { /* ... */ }
}
