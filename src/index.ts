/**
 * WebCad - 2D Floor Plan Viewer and Editor
 * Main entry point for the WebCad package
 */

// Export main FloorPlanViewer class
export { FloorPlanViewer } from './FloorPlan/FloorPlanViewer';

// Export types
export * from './types';

// Export FloorPlan components
export { EventBus } from './FloorPlan/core/EventBus';
export { EventManager } from './FloorPlan/core/EventManager';
export { Stage } from './FloorPlan/core/Stage';

// Export helpers
export { DimensionHelper } from './FloorPlan/helpers/DimensionHelper';
export { GridHelper } from './FloorPlan/helpers/GridHelper';
export { RoomDrawHelper, DrawMode } from './FloorPlan/helpers/RoomDrawHelper';

// Export renderers
export { BaseRenderer } from './FloorPlan/renderers/BaseRenderer';
export { DoorRenderer } from './FloorPlan/renderers/DoorRenderer';
export { FurnitureRenderer } from './FloorPlan/renderers/FurnitureRenderer';
export { OpeningRenderer } from './FloorPlan/renderers/OpeningRenderer';
export { RoomRenderer } from './FloorPlan/renderers/RoomRenderer';
export { WallRenderer } from './FloorPlan/renderers/WallRenderer';
export { WindowRenderer } from './FloorPlan/renderers/WindowRenderer';

// Export models
export { ArchitecturalElement } from './FloorPlan/models/ArchitecturalElement';
export { FloorPlan } from './FloorPlan/models/FloorPlan';
export { Room } from './FloorPlan/models/Room';
export { Wall, Door, Window, Opening, Furniture, Floor } from './FloorPlan/models/RoomElements';

// Export managers
// export { ObjectManager } from './FloorPlan/managers/ObjectManager';

// Export store
export { DataManager } from './FloorPlan/store/DataManager';

// Export utils
export { MathUtils } from './FloorPlan/utils/MathUtils';

// Export constants
export { ViewerConfig } from './FloorPlan/constants/ViewerConfig';

// Export factories
// export { RendererFactory } from './FloorPlan/factories/RendererFactory';

// Re-export types for convenience
export type { CreatedRoomPayload } from './FloorPlan/helpers/RoomDrawHelper';
