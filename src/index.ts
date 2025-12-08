/**
 * WebCad - 2D Floor Plan Viewer and Editor
 * Main entry point for the WebCad package
 */

// Export main FloorPlanViewer class
export { FloorPlanViewer, DrawMode } from './FloorPlan/presentation/FloorPlanViewer';
export type { CreatedRoomPayload } from './FloorPlan/presentation/FloorPlanViewer';
export { FloorPlan, Room } from './FloorPlan/domain/models/FloorPlan';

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
export type { EquipmentType, FittingType } from './FloorPlan/types';
// export type { DoorType } from './FloorPlan/types/DoorType';
export { ServiceAPI } from './Services/API/ServiceAPI';
export { Category } from './Services/DataTypes/Category';
export { RoomHandler } from './Optiframe/Handler/RoomHandler';
export type { FurnitureData, NewFormatItem } from './FloorPlan/types/Data';
export type { ShapeType as FloorPlanShapeType } from './FloorPlan/types/ShapeData';
export type { RoomType } from './FloorPlan/types';
export { StructureKey } from './Services/DataTypes/Category';
export type { RoomData } from './FloorPlan/types';
export { FittingHandler } from './Optiframe/Handler/FittingHandler';
export { StairHandler } from './Optiframe/Handler/StairHandler';
export { convertEntityToJson } from './Optiframe/Utils/TypeUtils';
export { RoomEntity } from './Optiframe/Entity/RoomEntity';
