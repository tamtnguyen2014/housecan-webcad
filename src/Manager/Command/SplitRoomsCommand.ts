import { Command } from './Command';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { RoomHandler } from '../../Optiframe/Handler/RoomHandler';

export class SplitRoomsCommand extends Command<RoomEntity> {
    private sourceRooms: RoomEntity[];
    private resultRooms: RoomEntity[];
    private readonly REDUCED_OPACITY = 0.3;

    constructor(
        handler: RoomHandler,
        sourceRooms: RoomEntity[],
        resultRooms: RoomEntity[]
    ) {
        super(handler);
        this.sourceRooms = [...sourceRooms];
        this.resultRooms = [...resultRooms];
        // Use first result room as the "entity" for the command
        this.entity = resultRooms[0];
    }

    public execute(): void {
        const roomHandler = this.handler as RoomHandler;

        const room1Id = this.sourceRooms.length > 0 ? this.sourceRooms[0].identifier : null;
        const room1HasRemainingParts = this.resultRooms.some(
            r => r.attributes?.splitFromRooms?.[0] === room1Id && r.attributes?.splitPart === 'difference1'
        );

        const floorPlan = roomHandler.getFloorPlan();

        // 1. Handle source rooms (2 phòng gốc)
        this.sourceRooms.forEach((room, index) => {
            const isRoom1 = index === 0;
            const fullyCovered = isRoom1 && !room1HasRemainingParts;

            if (room.isScanData || fullyCovered) {
                // For Scan Data or fully covered User Data: Just hide/fade, don't remove from system
                if (room.group) {
                    room.group.opacity(this.REDUCED_OPACITY);
                    room.group.listening(false);
                }
            } else {
                // For User Data: Remove completely from handler and FloorPlan
                // roomHandler.removeRoom internally calls floorPlan.removeEntity(room)
                roomHandler.removeRoom(room.identifier);
            }
        });

        // 2. Add result rooms (N phòng kết quả sau split)
        this.resultRooms.forEach(room => {
            // Add to FloorPlan if exists
            if (floorPlan) {
                if (room.isRemoved) {
                    floorPlan.restoreEntity(room);
                } else {
                    floorPlan.addEntity(room);
                }
            }

            // Clean handler's removedEntities (for redo)
            const handlerRemoved = (roomHandler as any).removedEntities;
            if (handlerRemoved) {
                handlerRemoved.remove(room);
            }

            // Add and render
            if (!(roomHandler as any).entities?.getByIdentifier(room.identifier)) {
                roomHandler.addEntity(room);
            }
            roomHandler.render(room);

            // Ensure calculations are up to date
            room.updateCalculatedData();

            // Bring to top and ensure draggable
            if (room.group) {
                room.group.moveToTop();
                room.group.draggable(true);
            }
        });
    }

    public undo(): void {
        const roomHandler = this.handler as RoomHandler;
        const floorPlan = roomHandler.getFloorPlan();

        // 1. Remove all result rooms
        this.resultRooms.forEach(room => {
            if (room.group) {
                room.group.destroy();
                room.group = null;
            }

            if (floorPlan) {
                floorPlan.deleteEntity(room);
            }

            roomHandler.removeRoom(room.identifier);
        });

        const room1Id = this.sourceRooms.length > 0 ? this.sourceRooms[0].identifier : null;
        const room1HasRemainingParts = this.resultRooms.some(
            r => r.attributes?.splitFromRooms?.[0] === room1Id && r.attributes?.splitPart === 'difference1'
        );

        // 2. Restore all original source rooms
        this.sourceRooms.forEach((room, index) => {
            const isRoom1 = index === 0;
            const fullyCovered = isRoom1 && !room1HasRemainingParts;

            if (room.isScanData || fullyCovered) {
                // For Scan Data or fully covered User Data: Restore visibility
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

        // Refresh transformer
        roomHandler.refreshTransformer();
    }
}
