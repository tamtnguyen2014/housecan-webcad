import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  WallHandler,
  PillarHandler,
} from '../../Optiframe/Handler';
import { convertToWallData } from './DrawingUtils';
import { Category, FacilityItem, FittingItem, StairItem, EquipmentItem, ElectricalItem, WindowItem, VentilationItem, StructureItem } from '../../Services';
import { Point2D } from './MathUtils';
import { BaseEntity } from '../Entity';
import { DragConfig } from '../../FloorPlan/presentation/drawing/DragDrawingHelper';
import { PointConfig } from '../../FloorPlan/presentation/drawing/PointDrawingHelper';
import { DrawMode } from '../../FloorPlan/presentation/FloorPlanViewer';
import { StructureKey } from '../../Services';

export function createFacilityConfig(facilityItem: FacilityItem) {
  // Use default dimensions if width/height not provided
  const defaultWidth = 200;
  const defaultHeight = 300;

  return {
    id: facilityItem.id,
    category: facilityItem.category,
    name: facilityItem.name_en || facilityItem.name_ja || '', // Dùng name_en hoặc name_ja
    imagePath: facilityItem.file_url, // Dùng file_url thay vì imagePath
    width: facilityItem.width || defaultWidth,
    height: facilityItem.height || defaultHeight,
    createDataCallback: (pos: Point2D, newRotation?: number) => {
      // ⚠️ LƯU Ý: pos chỉ có được SAU KHI user click vào canvas
      // Preview shape chỉ di chuyển theo mouse, chưa tạo entity
      // Tạo entity từ position (tự động add vào collection)
      const position2D: Point2D = { x: pos.x, y: pos.y };
      let entity: BaseEntity | null = null;
      switch (facilityItem.category) {
        case Category.FITTING:
          let fittingHandler = FittingHandler.getInstance();
          entity = fittingHandler.createFromPosition(
            position2D,
            facilityItem as FittingItem,
            newRotation
          );
          break;
        case Category.STAIR:
          let stairHandler = StairHandler.getInstance();
          entity = stairHandler.createFromPosition(
            position2D,
            facilityItem as StairItem
          );
          break;
        case Category.EQUIPMENT:
          const equipmentHandler = EquipmentHandler.getInstance();
          entity = equipmentHandler.createFromPosition(
            position2D,
            facilityItem as EquipmentItem
          );
          break;
        case Category.ELECTRICAL:
          const electricalHandler = ElectricalHandler.getInstance();
          entity = electricalHandler.createFromPosition(
            position2D,
            facilityItem as ElectricalItem
          );
          break;
        case Category.VENTILATION_EQUIPMENT:
          const ventilationEquipmentHandler =
            VentilationEquipmentHandler.getInstance();
          entity = ventilationEquipmentHandler.createFromPosition(
            position2D,
            facilityItem as VentilationItem
          );
          break;
        case Category.WINDOW:
          let windowHandler = FittingHandler.getInstance();
          entity = windowHandler.createFromPosition(
            position2D,
            facilityItem as WindowItem
          );
          break;
        default:
          throw new Error(`Unsupported category: ${facilityItem.category}`);
      }
      if (entity) {
        console.log('[✅ FLOW MỚI] Entity created and added to handler:', {
          identifier: entity.identifier,
          name: entity.name,
          position: entity.center,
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
 * Create drag config for pillar drawing
 * Used by DragDrawingHelper
 */
export function createDragPillarConfig(structureItem?: StructureItem): DragConfig {
  return {
    eventName: 'pillar-drawn',
    minWidth: 0.1, // Minimum width 0.1 meters
    minHeight: 0.1, // Minimum height 0.1 meters
    forceSquarePreview: true, // Preview luôn là hình vuông
    createDataCallback: ({ startPos, endPos }) => {
      const startPoint2D: Point2D = { x: startPos.x, y: startPos.y };
      const endPoint2D: Point2D = { x: endPos.x, y: endPos.y };
      
      const pillarHandler = PillarHandler.getInstance();
      const pillarEntity = pillarHandler.createFromRectangle(
        startPoint2D,
        endPoint2D,
        structureItem
      );
      
      console.log(
        '[PILLAR PREVIEW] startPos:',
        startPos,
        'endPos:',
        endPos,
        'pillarEntity:',
        pillarEntity
      );
      
      return {
        mode: DrawMode.DRAG,
        pillarEntity,
        element: pillarEntity,
      };
    },
  };
}

/**
 * Create point config for wall drawing using PointDrawingHelper
 * Wall cần 2 điểm (start và end point)
 */
export function createPointWallConfig(wallOptions?: {
  thickness?: number;
  height?: number;
  color?: string;
  wallType?: any;
}): PointConfig {
  return {
    minPoints: 2, // Wall cần đúng 2 điểm
    eventName: 'wall-drawn',
    createDataCallback: (points: Point2D[]) => {
      if (points.length < 2) {
        console.warn('[WALL] Need at least 2 points for wall');
        return null;
      }

      // Lấy 2 điểm đầu tiên (start và end)
      const startPoint = points[0];
      const endPoint = points[1];

      // Tạo wall bằng WallHandler
      const wallHandler = WallHandler.getInstance();
      const wallEntity = wallHandler.createWall(startPoint, endPoint, wallOptions);

      console.log('[WALL] Created wall from points:', {
        startPoint,
        endPoint,
        wallId: wallEntity.identifier,
      });

      return {
        wallEntity,
        startPoint,
        endPoint,
        wallData: {
          identifier: wallEntity.identifier,
          name: wallEntity.name,
          center: wallEntity.center,
          startPoint: wallEntity.startPoint,
          endPoint: wallEntity.endPoint,
          length: wallEntity.length,
          thickness: wallEntity.thickness,
          height: wallEntity.height,
        },
      };
    },
  };
}