import Konva from 'konva';
import { EventBus } from '../../core/EventBus';
import { Point, BoundingBox } from '@/types';

export interface IRenderer<TData> {
    data: TData[];  // Array of data for this object type (e.g., RoomData[])
    konvaGroup: Konva.Group;  // The Konva group for rendering this type
    eventBus: EventBus;
    scale: number;

    updateData(newData: TData[]): void;  // Update internal data
    drawAll(): void;  // Render all objects of this type
    handleClick(e: Konva.KonvaEventObject<MouseEvent>, itemData: TData): void;
    handleDragStart(e: Konva.KonvaEventObject<DragEvent>, itemData: TData): void;
    handleDragMove(e: Konva.KonvaEventObject<DragEvent>): void;
    handleDragEnd(e: Konva.KonvaEventObject<DragEvent>): void;
    handleResizeEnd(e: Konva.KonvaEventObject<Event>): void;
    clearSelection(): void;
    // Add more shared methods, e.g., handleContextMenu, updatePosition
}