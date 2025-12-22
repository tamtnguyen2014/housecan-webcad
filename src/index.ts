/**
 * WebCad - 2D Floor Plan Viewer and Editor
 * Main entry point for the WebCad package
 */

// Export main FloorPlanViewer class
export { FloorPlanViewer, DrawMode } from './FloorPlan/presentation/FloorPlanViewer';
export { FloorPlan } from './FloorPlan/domain/models/FloorPlan';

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
export { Category, StructureKey, DrawMode as ServiceDrawMode, RoomKey, StairKey, FittingKey, EquipmentKey, ElectricalKey, VentilationEquipmentKey, WindowKey, ShapeType as ServiceShapeType, ObjectType } from './Services/DataTypes';
export type { BaseItem, RoomItem, ShapeItem, StairItem, Element, FittingItem, FacilityItem, ElectricalItem, VentilationItem, StructureItem, EquipmentItem, WindowItem, ObjectItem, RoomNameInfo } from './Services/Interfaces';
export { ROOM_ID_MAP } from './Services/Interfaces';
export { ServiceAPI } from './Services/API/ServiceAPI';
export { getLocalImageUrl, getCloudImageUrl } from './Optiframe/Utils/ImageUrlMapper';
