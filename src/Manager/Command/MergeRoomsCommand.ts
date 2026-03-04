import { Command } from './Command';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { RoomHandler } from '../../Optiframe/Handler/RoomHandler';
import Konva from 'konva';

export class MergeRoomsCommand extends Command<RoomEntity> {
    private sourceRooms: RoomEntity[];
    private mergedRoom: RoomEntity;
    private readonly REDUCED_OPACITY = 0.3;

    constructor(
        handler: RoomHandler,
        sourceRooms: RoomEntity[],
        mergedRoom: RoomEntity
    ) {
        super(handler);
        this.sourceRooms = [...sourceRooms];
        this.mergedRoom = mergedRoom;
        this.entity = mergedRoom;
    }

    public execute(): void {
        const roomHandler = this.handler as RoomHandler;

        const floorPlan = roomHandler.getFloorPlan();

        // 1. Handle source rooms
        this.sourceRooms.forEach(room => {
            if (room.isScanData) {
                // For Scan Data: Just hide/fade, don't remove from system
                if (room.group) {
                    room.group.opacity(this.REDUCED_OPACITY);
                    room.group.listening(false);
                }
            } else {
                // For User Data: Remove completely from handler and FloorPlan
                // roomHandler.removeRoom will internally call floorPlan.removeEntity(room)
                roomHandler.removeRoom(room.identifier);
            }
        });

        // 2. Add to FloorPlan if exists (to keep model in sync)
        if (floorPlan) {
            if (this.mergedRoom.isRemoved) {
                // Fallback for redo: properly restore
                floorPlan.restoreEntity(this.mergedRoom);
            } else {
                floorPlan.addEntity(this.mergedRoom);
            }
        }

        // Clean handler's removedEntities (for redo)
        const handlerRemoved = (roomHandler as any).removedEntities;
        if (handlerRemoved) {
            handlerRemoved.remove(this.mergedRoom);
        }

        // 3. Add and render the merged room
        if (!(roomHandler as any).entities?.getByIdentifier(this.mergedRoom.identifier)) {
            roomHandler.addEntity(this.mergedRoom);
        }
        roomHandler.render(this.mergedRoom);

        // Ensure calculations are up to date
        this.mergedRoom.updateCalculatedData();

        // Bring to top and ensure draggable
        if (this.mergedRoom.group) {
            this.mergedRoom.group.moveToTop();
            this.mergedRoom.group.draggable(true);
        }
    }

    public undo(): void {
        const roomHandler = this.handler as RoomHandler;
        const floorPlan = roomHandler.getFloorPlan();

        // 1. Remove the merged room - Clear collection and destroy visual
        // We destroy the group FIRST to be absolutely sure it's gone from Stage
        if (this.mergedRoom.group) {
            this.mergedRoom.group.destroy();
            this.mergedRoom.group = null;
        }

        // Remove from FloorPlan model
        if (floorPlan) {
            floorPlan.deleteEntity(this.mergedRoom);
        }

        // Remove from Handler collection
        roomHandler.removeRoom(this.mergedRoom.identifier);

        // 2. Restore all original source rooms
        this.sourceRooms.forEach(room => {
            if (room.isScanData) {
                // For Scan Data: Restore visibility
                if (room.group) {
                    room.group.opacity(1.0);
                    room.group.listening(true);
                }
            } else {
                // For User Data: Re-add to Model and Handler
                room.isRemoved = false;
                if (floorPlan) {
                    floorPlan.restoreEntity(room);
                }

                const handlerRemoved = (roomHandler as any).removedEntities;
                if (handlerRemoved) {
                    handlerRemoved.remove(room);
                }

                if (!(roomHandler as any).entities?.getByIdentifier(room.identifier)) {
                    roomHandler.addEntity(room);
                }
                roomHandler.render(room);
            }
            room.updateCalculatedData();
        });

        // Refresh transformer if it was on the merged room
        roomHandler.refreshTransformer();
    }
}
