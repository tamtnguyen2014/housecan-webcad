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
export type { StairType } from './FloorPlan/types';
export type { EquipmentType } from './FloorPlan/types';
export type { FittingType } from './FloorPlan/types';
export type { RoomType } from './FloorPlan/types';
export type { StructureType } from './FloorPlan/types';
export type { FacilityType } from './FloorPlan/types';
export type { FurnitureData, NewFormatItem } from './FloorPlan/types/Data';
export type { ShapeType as FloorPlanShapeType } from './FloorPlan/types/ShapeData';
export * from './Optiframe/Utils';
export * from './Optiframe/Entity';
export * from './Optiframe/Handler';
export * from './Optiframe/Interfaces';
export * from './Optiframe/Properties';
export * from './Optiframe/Properties/IRemove';
export * from './Optiframe/Types';
export * from './Services';

// Export SimpleFloorPlanViewer - simplified version for basic Wall and Room rendering
export { SimpleFloorPlanViewer } from './SimpleFloorPlan/SimpleFloorPlanViewer';
export { SimpleFloorPlan3DViewer } from './SimpleFloorPlan/SimpleFloorPlan3DViewer';
export type { FloorPlanDataItem, SimpleFloorPlanData, WallItem, RoomItem, Point2D, CountingObjectItem, FacilityItem } from './SimpleFloorPlan/types';
