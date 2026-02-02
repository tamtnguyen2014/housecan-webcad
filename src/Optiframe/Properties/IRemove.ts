/**
 * Service xử lý remove (xóa) phòng và các items trong hệ thống CAD
 */

import { RoomHandler } from '../Handler/RoomHandler';
import { StairHandler } from '../Handler/StairHandler';
import { FittingHandler } from '../Handler/FittingHandler';
import { EquipmentHandler } from '../Handler/EquipmentHandler';
import { ElectricalHandler } from '../Handler/ElectricalHandler';
import { VentilationEquipmentHandler } from '../Handler/VentilationEquipmentHandler';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { FloorPlanViewer } from '../../FloorPlan/presentation/FloorPlanViewer';
import { Category } from '../../Services';
import { RoomEntity } from '../Entity/RoomEntity';
import { WallEntity } from '../Entity';
import { IEntity } from '../Interfaces';
import { WallHandler } from '../Handler';

export interface IRemove {
  deleteRoom(
    roomId: string,
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean;

  deleteElement(
    id: string,
    type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window',
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus,
  ): boolean;
  removeRoom(
    roomId: string,
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean;

  removeElement(
    id: string,
    type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window',
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean;
}


