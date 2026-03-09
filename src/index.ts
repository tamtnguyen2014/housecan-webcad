/**
 * WebCad - 2D Floor Plan Viewer and Editor
 * Main entry point for the WebCad package
 */

// Export main FloorPlanViewer class
export { FloorPlanViewer, DrawMode } from './FloorPlan/presentation/FloorPlanViewer';
export type { CreatedRoomPayload } from './FloorPlan/presentation/FloorPlanViewer';
export { FloorPlan } from './FloorPlan/domain/models/FloorPlan';

// Export InspectionIconLayer for inspection data visualization
export { InspectionIconLayer, SitescanLayer, RoofLayer } from './FloorPlan/presentation/layers';
export type { InspectionIconLayerConfig, SitescanLayerConfig, RoofLayerConfig, RoofPolygonData, RoofStyle } from './FloorPlan/presentation/layers';
export type {
  InspectionData,
  InspectionApiResponse,
  InspectionIconAnnotation,
  InspectionResultChecklistItem,
  ParsedInspectionIcon,
} from './FloorPlan/types/InspectionData';
export { parseAnnotation, extractIconAnnotations } from './FloorPlan/types/InspectionData';

// Export ObjectDetectLayer for object detection data visualization
export { ObjectDetectLayer } from './FloorPlan/presentation/layers';
export type { ObjectDetectLayerConfig, FloorPlanDataItem } from './FloorPlan/presentation/layers';
export type {
  ObjectDetectItem,
  ParsedObjectDetect,
  ObjectDetectAnnotation,
} from './FloorPlan/types/ObjectDetectData';
export { parseObjectDetectData, groupObjectsByLabel, groupObjectsByRoom } from './FloorPlan/types/ObjectDetectData';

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
export { EditMode } from './FloorPlan/types';
export type { ShapeType as FloorPlanShapeType } from './FloorPlan/types/ShapeData';
export * from './Optiframe/Utils';
export * from './Optiframe/Entity';
export * from './Optiframe/Handler';
export * from './Optiframe/Interfaces';
export * from './Optiframe/Properties';
export * from './Optiframe/Properties/IRemove';
export * from './Optiframe/Types';
export * from './Services';
export { Invoker } from './Manager/Command/Invoker';
export { CreateEntityCommand } from './Manager/Command/CreateEntityCommand';
export { ChangeOrderCommand } from './Manager/Command/ChangeOrderCommand';
export { TransformEntityCommand } from './Manager/Command/TransformEntityCommand';
export { DuplicateEntityCommand } from './Manager/Command/DuplicateEntityCommand';
export { PointDrawingRoofHelper } from './FloorPlan/presentation/drawing/PointDrawingRoofHelper';
export type { PointRoofConfig } from './FloorPlan/presentation/drawing/PointDrawingRoofHelper';
export { HipLineController } from './FloorPlan/presentation/roof/HipLineController';
export type { HipLine, RidgeLine, RoofFace } from './FloorPlan/presentation/roof/HipLineController';
