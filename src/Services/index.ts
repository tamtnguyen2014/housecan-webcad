/**
 * Services Index
 * Export all types, interfaces, enums, and classes from Services folder
 */

// DataTypes
export { Category, StructureKey, DrawMode, RoomKey, StairKey, FittingKey, EquipmentKey, ElectricalKey, VentilationEquipmentKey, WindowKey, ShapeType, ObjectType } from './DataTypes';

// Interfaces
export type { BaseItem, RoomItem, ShapeItem, StairItem, Element, FittingItem, FacilityItem, ElectricalItem, VentilationItem, StructureItem, EquipmentItem, WindowItem, ObjectItem, RoomNameInfo } from './Interfaces';
// Re-export ROOM_ID_MAP từ Optiframe/Utils để backward compatibility
export { ROOM_ID_MAP } from './Interfaces';

// API
export { ServiceAPI } from './API/ServiceAPI';

// Utils - Re-export from Optiframe/Utils for backward compatibility
export { getLocalImageUrl, getCloudImageUrl } from '../Optiframe/Utils/ImageUrlMapper';

