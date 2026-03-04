import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  WallHandler,
  PillarHandler,
  ObjectHandler,
} from '../../Optiframe/Handler';
import { convertToWallData } from './DrawingUtils';
import { Category, FacilityItem, FittingItem, StairItem, EquipmentItem, ElectricalItem, WindowItem, VentilationItem, StructureItem } from '../../Services';
import { Point2D } from './MathUtils';
import { BaseEntity } from '../Entity';
import { DragConfig } from '../../FloorPlan/presentation/drawing/DragDrawingHelper';
import { PlaceableConfig } from '../../FloorPlan/presentation/drawing/PlaceableDrawingHelper';
import { PointConfig } from '../../FloorPlan/presentation/drawing/PointDrawingHelper';
import { DrawMode } from '../../FloorPlan/presentation/helpers/RoomDrawHelper';
import { CreateEntityCommand } from '../../Manager/Command/CreateEntityCommand';
import { Invoker } from '../../Manager/Command/Invoker';
import { StructureKey } from '../../Services';

export function createFacilityConfig(facilityItem: FacilityItem): PlaceableConfig {
  // Use default dimensions if width/height not provided
  const defaultWidth = 200;
  const defaultHeight = 300;

  return {
    // Basic properties mapping
    category: facilityItem.category,
    name: facilityItem.name_en || facilityItem.name_ja || '',
    imagePath: facilityItem.file_url,
    width: facilityItem.width || defaultWidth,
    height: facilityItem.height || defaultHeight,

    // Config properties
    eventName: 'facility-drawn',
    centerPreview: true,

    createDataCallback: (pos: Point2D, newRotation?: number) => {
      // ⚠️ LƯU Ý: pos chỉ có được SAU KHI user click vào canvas
      // Preview shape chỉ di chuyển theo mouse, chưa tạo entity
      // Tạo entity từ position (tự động add vào collection)
      const position2D: Point2D = { x: pos.x, y: pos.y };

      const params = { position: position2D, item: facilityItem, rotation: newRotation };
      let handler: any = null;

      switch (facilityItem.category) {
        case Category.FITTING:
          handler = FittingHandler.getInstance();
          break;
        case Category.STAIR:
          handler = StairHandler.getInstance();
          break;
        case Category.EQUIPMENT:
          handler = EquipmentHandler.getInstance();
          break;
        case Category.ELECTRICAL:
          handler = ElectricalHandler.getInstance();
          break;
        case Category.VENTILATION_EQUIPMENT:
          handler = VentilationEquipmentHandler.getInstance();
          break;
        case Category.WINDOW:
          handler = FittingHandler.getInstance(); // Window uses FittingHandler logic
          break;
        case Category.OBJECT:
          handler = ObjectHandler.getInstance();
          break;
        default:
          throw new Error(`Unsupported category: ${facilityItem.category}`);
      }

      if (!handler) return null;

      // Create Command
      const command = new CreateEntityCommand(
        handler,
        params,
        (h: any, p) => h.createFromPosition(p.position, p.item, p.rotation)
      );

      // Execute via Invoker
      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();

      const entity = command.getEntity();

      if (entity) {
        console.log('[✅ COMMAND PATTERN] Entity created via Invoker:', {
          identifier: entity.identifier,
          name: entity.name,
          position: (entity as any).center,
          category: entity.category,
        });
      }
      // Return payload với cả hai
      return {
        entity, // ✅ Flow mới (có position từ click)
        element: entity,
      };
    },
  };
}

/**
 * Create placeable config for pillar drawing (Click to place)
 * Used by PlaceableDrawingHelper
 */
export function createPlaceablePillarConfig(structureItem?: StructureItem): PlaceableConfig {
  const defaultSize = 50; // Default size 50 units (e.g. 0.5m if scale implies it, or pixels)

  return {
    category: Category.PILLAR,
    name: structureItem?.name_en || 'Pillar',
    width: defaultSize,
    height: defaultSize,
    centerPreview: true,
    eventName: 'pillar-drawn',
    autoDisable: true,

    createDataCallback: (pos: Point2D) => {
      const handler = PillarHandler.getInstance();

      // Use createFromPosition (single click)
      const params = { position: pos, item: structureItem };

      const command = new CreateEntityCommand(
        handler,
        params,
        (h: any, p) => h.createFromPosition(p.position, p.item)
      );

      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();

      const pillarEntity = command.getEntity();

      console.log('[PILLAR] created via Invoker (Placeable):', pillarEntity);

      return pillarEntity;
    },
  };
}

/**
 * Create point config for wall drawing using PointDrawingHelper
 * Wall cần 2 điểm (start và end point)
 */
export function createPointWallConfig(structureItem?: StructureItem): PointConfig {
  return {
    minPoints: 2, // Wall cần đúng 2 điểm
    eventName: 'wall-drawn',
    autoDisable: true,
    /**
     * Returns all existing standalone wall segments (startPoint → endPoint) from WallHandler.
     * Coordinates are in floorPlanGroup local space (meters).
     * Used by PointDrawingHelper to snap to the nearest point on any wall line within 0.4m.
     */
    getWallSegments: () => {
      const wallHandler = WallHandler.getInstance();
      const walls = wallHandler.getAllEntities();
      return walls
        .filter((wall) => wall.startPoint && wall.endPoint)
        .map((wall) => ({
          start: { x: wall.startPoint.x, y: wall.startPoint.y },
          end: { x: wall.endPoint.x, y: wall.endPoint.y },
        }));
    },
    createDataCallback: (points: Point2D[]) => {
      if (points.length < 2) {
        console.warn('[WALL] Need at least 2 points for wall');
        return null;
      }

      // Lấy 2 điểm đầu tiên (start và end)
      const startPoint = points[0];
      const endPoint = points[1];

      // Tạo wall bằng WallHandler
      const handler = WallHandler.getInstance();
      const params = { start: startPoint, end: endPoint, item: structureItem };

      const command = new CreateEntityCommand(
        handler,
        params,
        (h: any, p) => h.createWall(p.start, p.end, p.item)
      );

      Invoker.getInstance().setCommand(command);
      Invoker.getInstance().executeCommand();

      const wallEntity: any = command.getEntity();

      console.log('[WALL] Created wall via Invoker:', {
        wallId: wallEntity?.identifier
      });

      return wallEntity;
    },
  };
}