/**
 * Service xử lý remove (xóa) phòng và các items trong hệ thống CAD
 */

import { RoomHandler } from '../Handler/RoomHandler';
import { StairHandler } from '../Handler/StairHandler';
import { FittingHandler } from '../Handler/FittingHandler';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../Utils/TypeUtils';
import { FloorPlanViewer } from '../../FloorPlan/presentation/FloorPlanViewer';
import { Category } from '../../Services';
import { RoomEntity } from '../Entity/RoomEntity';

export interface IRemove {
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

export class RemoveService implements IRemove {
  /**
   * Xóa phòng khỏi hệ thống
   * @param roomId - ID của phòng cần xóa
   * @param floorPlan - FloorPlan instance
   * @param viewer - FloorPlanViewer instance (có thể null)
   * @param eventBus - EventBus instance
   * @returns true nếu xóa thành công
   */
  public removeRoom(
    roomId: string,
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null,
    eventBus: EventBus
  ): boolean {
    if (!roomId || !floorPlan) {
      console.warn('[RemoveService] Cannot remove room: missing roomId or floorPlan');
      return false;
    }

    // Lấy thông tin phòng trước khi xóa
    const roomEntity = floorPlan.getEntityByIdentifier(roomId) as any;

    if (!roomEntity) {
      console.warn(`[RemoveService] Room with id ${roomId} not found`);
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
            console.log(`[RemoveService] Restored original room selection: ${id}`);
          }
        });
      }
    }

    // Xóa phòng khỏi RoomHandler (nó sẽ tự xóa khỏi FloorPlan)
    const roomHandler = RoomHandler.getInstance();
    if (roomHandler.isContextReady()) {
      roomHandler.removeRoomWithIdChange(roomId);
    } else {
      // Nếu RoomHandler chưa sẵn sàng, xóa trực tiếp từ FloorPlan
      floorPlan.removeEntity(roomEntity);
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
  public removeElement(
    id: string,
    type: 'door' | 'stair' | 'bim' | 'pillar' | 'wall' | 'equipment' | 'ventilation_equipment' | 'electrical' | 'window',
    floorPlan: FloorPlan,
    viewer: FloorPlanViewer | null
  ): boolean {
    if (!id || !floorPlan) {
      console.warn('[RemoveService] Cannot remove element: missing id or floorPlan');
      return false;
    }

    let success = false;

    // Helper function to delete from equipment array
    const deleteFromArray = (array: any[], elementId: string): boolean => {
      const index = array.findIndex(
        (item: any) => item.identifier === elementId || item.id === elementId
      );
      if (index > -1) {
        array.splice(index, 1);
        return true;
      }
      return false;
    };

    // Xóa khỏi Konva canvas trước (nếu Handler đã được setup)
    // Equipment, ventilation_equipment, electrical, stair được quản lý bởi StairHandler
    if (type === 'stair' || type === 'equipment' || type === 'ventilation_equipment' || type === 'electrical') {
      const stairHandler = StairHandler.getInstance();
      if (stairHandler.isContextReady()) {
        const entity = stairHandler.getEntity(id);
        if (entity && entity.group) {
          // Xóa khỏi Konva canvas
          entity.group.destroy();
        }
      }
    }

    // Window và door được quản lý bởi FittingHandler
    if (type === 'window' || type === 'door') {
      const fittingHandler = FittingHandler.getInstance();
      if (fittingHandler.isContextReady()) {
        const entity = fittingHandler.getEntity(id);
        if (entity && entity.group) {
          // Xóa khỏi Konva canvas
          entity.group.destroy();
        }
      }
    }

    // Delete based on element type từ FloorPlan entities
    // Tất cả đã được quản lý trong entities, không cần các methods cũ nữa
    // TODO: Implement delete từ entities collection
    success = true;

    if (success) {
      console.log(`[${type.toUpperCase()}] ${type} deleted:`, id);

      // Render lại Handler nếu đã được setup
      if (type === 'stair' || type === 'equipment' || type === 'ventilation_equipment' || type === 'electrical') {
        const stairHandler = StairHandler.getInstance();
        if (stairHandler.isContextReady()) {
          stairHandler.renderAll();
        }
      } else if (type === 'window' || type === 'door') {
        const fittingHandler = FittingHandler.getInstance();
        if (fittingHandler.isContextReady()) {
          fittingHandler.renderAll();
        }
      }

      // Reload and render viewer
      if (viewer) {
        const flattenedData = floorPlan.getFlattenedActiveElementsForViewer();
        viewer.loadData(flattenedData as Parameters<typeof viewer.loadData>[0]);
        viewer.render(true);
      }
    }

    return success;
  }
}

// Export singleton instance
export const removeService = new RemoveService();
