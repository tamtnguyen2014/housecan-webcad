/**
 * Services Index
 * Export all types, interfaces, enums, and classes from Services folder
 */

// DataTypes
export { Category, StructureKey, DrawMethod, RoomKey, StairKey, FittingKey, EquipmentKey, ElectricalKey, VentilationEquipmentKey, WindowKey, ShapeKey, ObjectKey } from './DataTypes';

// Interfaces
export type { BaseItem, RoomItem, ShapeItem, StairItem, Element, FittingItem, FacilityItem, ElectricalItem, VentilationItem, StructureItem, EquipmentItem, WindowItem, ObjectItem, RoomNameInfo, DraftItem } from './Interfaces';
// Re-export ROOM_ID_MAP từ Optiframe/Utils để backward compatibility
export { ROOM_ID_MAP } from './Interfaces';

// API
export { ServiceAPI } from './API/ServiceAPI';

// Utils - Re-export from Optiframe/Utils for backward compatibility
export { getLocalImageUrl, getCloudImageUrl } from '../Optiframe/Utils/ImageUrlMapper';

