import {
  FittingHandler,
  StairHandler,
  EquipmentHandler,
  ElectricalHandler,
  VentilationEquipmentHandler,
  WindowHandler,
} from '../../Optiframe/Handler';
import { Category, FacilityItem, FittingItem, StairItem, EquipmentItem, ElectricalItem, WindowItem, VentilationItem } from '../../Services';
import { Point2D } from './MathUtils';
import { BaseEntity } from '../Entity';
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
    createDataCallback: (pos: Point2D) => {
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
            facilityItem as FittingItem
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
          const windowHandler = WindowHandler.getInstance();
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