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
    viewer: FloorPlanViewer | null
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
    viewer: FloorPlanViewer | null
  ): boolean;
}

export class DeleteService implements IRemove {
  /**
   * Xóa phòng khỏi hệ thống
   * @param roomId - ID của phòng cần xóa
   * @param floorPlan - FloorPlan instance
   * @param viewer - FloorPlanViewer instance (có thể null)
   * @param eventBus - EventBus instance
   * @returns true nếu xóa thành công
   */
  public deleteRoom(
    roomId: string,
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean {
    if (!roomId || !floorPlan) {
      console.warn('[DeleteService] Cannot remove room: missing roomId or floorPlan');
      return false;
    }

    // Lấy thông tin phòng trước khi xóa
    const roomEntity = floorPlan.getEntityByIdentifier(roomId) as any;

    if (!roomEntity) {
      console.warn(`[DeleteService] Room with id ${roomId} not found`);
      return false;
    }

    // Lưu thông tin phòng để emit event sau
    const roomName = roomEntity.name;
    const roomData = convertEntityToJson(roomEntity);

    // [ADD] Restore logic for merged room deletion
    // Logic này được chuyển từ FloorPlanViewer.deleteSelectedElement sang đây để cover mọi trường hợp xóa (UI, Context Menu, API)
    if (roomEntity.attributes?.mergedFromRooms) {
      const originalRoomIds = roomEntity.attributes.mergedFromRooms as string[];

      if (Array.isArray(originalRoomIds)) {
        originalRoomIds.forEach(id => {
          // Tìm room entity trong FloorPlan
          const originalRoom = floorPlan.getEntityByIdentifier(id) as RoomEntity;
          if (originalRoom && originalRoom.group) {
            // Restore interactivity (selection only) - User request: don't reset opacity or draggable
            // Chỉ cho phép select lại, giữ nguyên trạng thái "dimmed" của merged source
            originalRoom.group.listening(true);

            // Force redraw layer để cập nhật hit graph
            originalRoom.group.getLayer()?.batchDraw();
            console.log(`[DeleteService] Restored original room selection: ${id}`);
          }
        });
      }
    }

    // Xóa phòng khỏi RoomHandler (nó sẽ tự xóa khỏi FloorPlan)
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler.isContextReady()) {
      roomHandler.deleteRoomWithIdChange(roomId);
    } else {
      // Nếu RoomHandler chưa sẵn sàng, xóa trực tiếp từ FloorPlan
      floorPlan.deleteEntity(roomEntity);
      // Emit event room-deleted
      eventBus.emit('room-deleted', {
        identifier: roomId,
        name: roomName,
        timestamp: Date.now(),
        roomData: roomData,
      });
    }

    // Log ra console với format: item - remove room - onchange id
    console.log('item - remove room - onchange', roomId);

    // Render lại RoomHandler
    if (roomHandler.isContextReady()) {
      roomHandler.renderAll();
    }

    // Reload and render viewer
    if (viewer) {
      const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
      viewer.loadData(flattenedData as Parameters<typeof viewer.loadData>[0]);
      viewer.render(true);
    }

    return true;
  }

  /**
   * Xóa element (door, stair, equipment) khỏi hệ thống
   * @param id - ID của element cần xóa
   * @param type - Loại element ('door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window')
   * @param floorPlan - FloorPlan instance
   * @param viewer - FloorPlanViewer instance (có thể null)
   * @returns true nếu xóa thành công
   */
  public deleteElement(
    id: string,
    type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window',
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null
  ): boolean {
    if (!id || !floorPlan) {
      console.warn('[DeleteService] Cannot remove element: missing id or floorPlan');
      return false;
    }

    let success = false;

    // 1. Xóa entity từ FloorPlan trước
    const entityInFloorPlan = floorPlan.getEntityByIdentifier(id);
    if (entityInFloorPlan) {
      floorPlan.deleteEntity(entityInFloorPlan);
      console.log(`[DeleteService] Entity removed from FloorPlan: ${id}`);
    }

    // 2. Xóa entity từ handler tương ứng (bao gồm cả Konva group và entities collection)
    if (type === 'stair') {
      const stairHandler = StairHandler.getInstance();
      if (stairHandler.isContextReady()) {
        success = stairHandler.deleteEntity(id);
      }
    } else if (type === 'equipment') {
      const equipmentHandler = EquipmentHandler.getInstance();
      if (equipmentHandler.isContextReady()) {
        success = equipmentHandler.deleteEntity(id);
      }
    } else if (type === 'ventilation_equipment') {
      const ventilationHandler = VentilationEquipmentHandler.getInstance();
      if (ventilationHandler.isContextReady()) {
        success = ventilationHandler.deleteEntity(id);
      }
    } else if (type === 'electrical') {
      const electricalHandler = ElectricalHandler.getInstance();
      if (electricalHandler.isContextReady()) {
        success = electricalHandler.deleteEntity(id);
      }
    } else if (type === 'window' || type === 'door') {
      const fittingHandler = FittingHandler.getInstance();
      if (fittingHandler.isContextReady()) {
        success = fittingHandler.deleteEntity(id);
      }
    }

    // Coi như thành công nếu đã xóa từ FloorPlan
    if (entityInFloorPlan) {
      success = true;
    }

    if (success) {
      console.log(`[${type.toUpperCase()}] ${type} deleted successfully:`, id);

      // Không cần gọi viewer.loadData() và viewer.render() vì điều đó sẽ tạo lại entity
      // Handler đã xóa visual (Konva group) và entity đã bị xóa khỏi FloorPlan
      // Chỉ cần redraw layer đã được thực hiện trong deleteEntity()
    } else {
      console.warn(`[${type.toUpperCase()}] Failed to delete ${type}:`, id);
    }

    return success;
  }
  public removeRoom(
    roomId: string,
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean {
    if (!roomId || !floorPlan) {
      console.warn('[DeleteService] Cannot remove room: missing roomId or floorPlan');
      return false;
    }

    // Lấy thông tin phòng trước khi xóa
    const roomEntity = floorPlan.getEntityByIdentifier(roomId) as any;

    if (!roomEntity) {
      console.warn(`[DeleteService] Room with id ${roomId} not found`);
      return false;
    }

    // Lưu thông tin phòng để emit event sau
    const roomName = roomEntity.name;
    const roomData = convertEntityToJson(roomEntity);

    // [ADD] Restore logic for merged room deletion
    // Logic này được chuyển từ FloorPlanViewer.deleteSelectedElement sang đây để cover mọi trường hợp xóa (UI, Context Menu, API)
    if (roomEntity.attributes?.mergedFromRooms) {
      const originalRoomIds = roomEntity.attributes.mergedFromRooms as string[];

      if (Array.isArray(originalRoomIds)) {
        originalRoomIds.forEach(id => {
          // Tìm room entity trong FloorPlan
          const originalRoom = floorPlan.getEntityByIdentifier(id) as RoomEntity;
          if (originalRoom && originalRoom.group) {
            // Restore interactivity (selection only) - User request: don't reset opacity or draggable
            // Chỉ cho phép select lại, giữ nguyên trạng thái "dimmed" của merged source
            originalRoom.group.listening(true);

            // Force redraw layer để cập nhật hit graph
            originalRoom.group.getLayer()?.batchDraw();
            console.log(`[DeleteService] Restored original room selection: ${id}`);
          }
        });
      }
    }

    // Xóa phòng khỏi RoomHandler (nó sẽ tự xóa khỏi FloorPlan)
    const roomHandler = RoomHandler.getInstance();
    const wallHandler = WallHandler.getInstance();
    roomEntity.wallEntities.map((wall:WallEntity) => {
      wallHandler.removeEntity(wall.identifier)
      floorPlan.removeEntity(wall)
    });
    if (roomHandler.isContextReady()) {
      
      roomHandler.removeRoomWithIdChange(roomId);
    } else {
      // Nếu RoomHandler chưa sẵn sàng, xóa trực tiếp từ FloorPlan
      
      floorPlan.removeEntity(roomEntity);
      // Emit event room-removed
      eventBus.emit('room-removed', {
        identifier: roomId,
        name: roomName,
        timestamp: Date.now(),
        roomData: roomData,
      });
    }

    // Log ra console với format: item - remove room - onchange id
    console.log('item - remove room - onchange', roomId);

    // Render lại RoomHandler
    if (roomHandler.isContextReady()) {
      roomHandler.renderAll();
    }

    // Reload and render viewer
    if (viewer) {
      const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
      viewer.loadData(flattenedData as Parameters<typeof viewer.loadData>[0]);
      viewer.render(true);
    }

    return true;
  }

  /**
   * Xóa element (door, stair, equipment) khỏi hệ thống
   * @param id - ID của element cần xóa
   * @param type - Loại element ('door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window')
   * @param floorPlan - FloorPlan instance
   * @param viewer - FloorPlanViewer instance (có thể null)
   * @returns true nếu xóa thành công
   */
  public removeElement(
    id: string,
    type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window',
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null
  ): boolean {
    if (!id || !floorPlan) {
      console.warn('[DeleteService] Cannot remove element: missing id or floorPlan');
      return false;
    }

    let success = false;

    // 1. Xóa entity từ FloorPlan trước
    const entityInFloorPlan = floorPlan.getEntityByIdentifier(id);
    if (entityInFloorPlan) {
      floorPlan.removeEntity(entityInFloorPlan);
      console.log(`[DeleteService] Entity removed from FloorPlan: ${id}`);
    }

    // 2. Xóa entity từ handler tương ứng (bao gồm cả Konva group và entities collection)
    if (type === 'stair') {
      const stairHandler = StairHandler.getInstance();
      if (stairHandler.isContextReady()) {
        success = stairHandler.removeEntity(id);
      }
    } else if (type === 'equipment') {
      const equipmentHandler = EquipmentHandler.getInstance();
      if (equipmentHandler.isContextReady()) {
        success = equipmentHandler.removeEntity(id);
      }
    } else if (type === 'ventilation_equipment') {
      const ventilationHandler = VentilationEquipmentHandler.getInstance();
      if (ventilationHandler.isContextReady()) {
        success = ventilationHandler.removeEntity(id);
      }
    } else if (type === 'electrical') {
      const electricalHandler = ElectricalHandler.getInstance();
      if (electricalHandler.isContextReady()) {
        success = electricalHandler.removeEntity(id);
      }
    } else if (type === 'window' || type === 'door') {
      const fittingHandler = FittingHandler.getInstance();
      if (fittingHandler.isContextReady()) {
        success = fittingHandler.removeEntity(id);
      }
    } else if (type === 'wall' ) {
      const wallHandler = WallHandler.getInstance();
      if (wallHandler.isContextReady()) {
        success = wallHandler.removeEntity(id);
      }
    }



    // Coi như thành công nếu đã xóa từ FloorPlan
    if (entityInFloorPlan) {
      success = true;
    }

    if (success) {
      console.log(`[${type.toUpperCase()}] ${type} removed successfully:`, id);

      // Không cần gọi viewer.loadData() và viewer.render() vì điều đó sẽ tạo lại entity
      // Handler đã xóa visual (Konva group) và entity đã bị xóa khỏi FloorPlan
      // Chỉ cần redraw layer đã được thực hiện trong deleteEntity()
    } else {
      console.warn(`[${type.toUpperCase()}] Failed to delete ${type}:`, id);
    }

    return success;
  }
}

// Export singleton instance
export const deleteService = new DeleteService();
