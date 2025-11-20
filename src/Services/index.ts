/**
 * Services Index
 * Export all types, interfaces, enums, and classes from Services folder
 */

// DataTypes
export { Category } from './DataTypes/Category';

// Interfaces
export type { RawEntity } from './Interfaces/RawEntity';
export type { BaseItem, RoomItem, ShapeItem, StairItem, Element, FittingItem, FacilityItem, ElectricalItem, VentilationItem, StructureItem, EquipmentItem, WindowItem, ObjectItem} from './Interfaces/Item';

// API
export { ServiceAPI } from './API/ServiceAPI';

// Utils
export { getLocalImageUrl } from './ImageUrlMapper';

