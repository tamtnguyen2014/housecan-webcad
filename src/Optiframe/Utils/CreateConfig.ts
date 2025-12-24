import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  WallHandler,
} from '../../Optiframe/Handler';
import { convertToWallData,convertToPillarData,convertToPillarDataFromPoint } from './DrawingUtils';
import { Category, FacilityItem, FittingItem, StairItem, EquipmentItem, ElectricalItem, WindowItem, VentilationItem } from '../../Services';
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

export function createDragStructureConfig(structureType?: any): DragConfig {
  return {
    eventName: 'structure-drawn',
    createDataCallback: ({ startPos, endPos }) => {
      // Check structure type to determine if it's wall or pillar
      const structureId =
        structureType?.id?.toString() || structureType?.type?.toString() || '';
      const isWall =
        structureId === StructureKey.WALL || structureId === '10023';
      const isPillar =
        structureId === StructureKey.PILLAR || structureId === '10022';

      let structureData;
      if (isWall) {
        // For wall, create a line between 2 points
        structureData = convertToWallData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW] Wall - startPos:',
          startPos,
          'endPos:',
          endPos,
          'wallData:',
          structureData
        );
      } else if (isPillar) {
        // For pillar, create a square/rectangle from 2 points
        structureData = convertToPillarData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW] Pillar - startPos:',
          startPos,
          'endPos:',
          endPos,
          'pillarData:',
          structureData
        );
      } else {
        // Default to wall if type is unknown
        console.warn(
          '[STRUCTURE] Unknown structure type, defaulting to wall. structureType:',
          structureType
        );
        structureData = convertToWallData(startPos, endPos, structureType);
      }

      return {
        mode: DrawMode.DRAG,
        structureData: structureData,
        element: structureData,
      };
    },
  };
}

/**
 * Create point config for structure (wall/pillar) drawing
 * Used by PointDrawingHelper
 */
export function createPointStructureConfig(structureType?: any): PointConfig {
  // Check structure type to determine minPoints
  const structureId =
    structureType?.id?.toString() || structureType?.type?.toString() || '';
  const isWall = structureId === StructureKey.WALL || structureId === '10023';
  const isPillar =
    structureId === StructureKey.PILLAR || structureId === '10022';

  // Wall needs 2 points, pillar can use 1 or 2 points
  const minPoints = isPillar ? 1 : 2;

  return {
    minPoints,
    eventName: 'structure-drawn',
    createDataCallback: (points: Point2D[]) => {
      if (points.length < minPoints) {
        console.warn(
          `[STRUCTURE] Need at least ${minPoints} point(s) for ${isPillar ? 'pillar' : 'wall'}`
        );
        return null;
      }

      let structureData;
      if (isWall) {
        // For wall, use first 2 points
        const startPos = points[0];
        const endPos = points[1];
        structureData = convertToWallData(startPos, endPos, structureType);
        console.log(
          '[STRUCTURE PREVIEW POINT] Wall - points:',
          points,
          'wallData:',
          structureData
        );
      } else if (isPillar) {
        // For pillar, if 1 point use it as center, if 2 points create rectangle
        if (points.length === 1) {
          structureData = convertToPillarDataFromPoint(
            points[0],
            structureType
          );
        } else {
          structureData = convertToPillarData(
            points[0],
            points[1],
            structureType
          );
        }
        console.log(
          '[STRUCTURE PREVIEW POINT] Pillar - points:',
          points,
          'pillarData:',
          structureData
        );
      } else {
        // Default to wall if type is unknown
        console.warn(
          '[STRUCTURE] Unknown structure type, defaulting to wall. structureType:',
          structureType
        );
        const startPos = points[0];
        const endPos = points[1] || points[0]; // Fallback to same point if only 1 point
        structureData = convertToWallData(startPos, endPos, structureType);
      }

      return {
        mode: DrawMode.POINT,
        structureData: structureData,
        element: structureData,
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