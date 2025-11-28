/**
 * WebCad - 2D Floor Plan Viewer and Editor
 * Main entry point for the WebCad package
 */

// Export main FloorPlanViewer class
export { FloorPlanViewer, DrawMode } from './FloorPlan/presentation/FloorPlanViewer';
export { FloorPlan, Room } from './FloorPlan/domain/models/FloorPlan';

// Export types
export type { CreatedRoomPayload } from './FloorPlan/presentation/helpers/RoomDrawHelper';

// Export EventBus for UI integration
export { EventBus } from './FloorPlan/core/EventBus';
export type {
  EventListener,
  EventData,
  EventBusConfig,
  EventCallback,
  EventOptions,
  EmitOptions,
} from './FloorPlan/core/EventBus';
export type { StairType } from './FloorPlan/types/StairType';
export type { EquipmentType } from './FloorPlan/types/EquipmentData';
// export type { DoorType } from './FloorPlan/types/DoorType';