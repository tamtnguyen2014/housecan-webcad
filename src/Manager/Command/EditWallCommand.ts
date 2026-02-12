import { Command } from './Command';
import { IEntity } from '../../Optiframe/Interfaces';
import { WallEntity } from '../../Optiframe/Entity';
import { RoomHandler } from '../../Optiframe/Handler';
import { EditMode } from '../../FloorPlan/types';
import { RoofEntity } from '@/src/Optiframe/Utils/3DGeometryUtils';
import { RoomEntity } from '@/src/Optiframe/Entity';
import { Point2D } from '../../Optiframe/Utils/MathUtils';

export class EditWallCommand extends Command<RoomEntity> {
    private wallEntity: WallEntity;
    private mode: EditMode;
    private currentRoom: RoomEntity;
    private isVisible: boolean;
    private point: { x: number, y: number };
    private callback: () => void;
    constructor(wallEntity: WallEntity, currentRoom: RoomEntity, handler: RoomHandler, mode?: EditMode) {
        super(handler);
        this.wallEntity = wallEntity;
        this.mode = mode || EditMode.OFF;
        this.currentRoom = currentRoom;
        this.isVisible = wallEntity.isVisible;
        this.point = { x: 0, y: 0 };
        this.callback = () => { };
    }
    execute(): void {
        if (this.mode === EditMode.REMOVE) {
            if (!this.isVisible) return;
            this.wallEntity.setVisible(false);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                false,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
        } else if (this.mode === EditMode.ADD) {
            if (this.isVisible) return;
            this.wallEntity.setVisible(true);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                true,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
        } else if (this.mode === EditMode.ADD_POINT) {
            (this.handler as RoomHandler).createNewPointForPolygon(
                this.point,
                this.wallEntity.identifier,
                this.currentRoom
            );
        }
    }
    undo(): void {
        if (this.mode === EditMode.REMOVE) {
            if (!this.isVisible) return;
            this.wallEntity.setVisible(true);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                true,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
            this.callback();
        } else if (this.mode === EditMode.ADD) {
            if (this.isVisible) return;
            this.wallEntity.setVisible(false);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                false,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
            this.callback();
        } else if (this.mode === EditMode.ADD_POINT) {
            // this.wallEntity.setVisible(true);
            // (this.handler as RoomHandler).setVisibleRoomNodes(
            //     true,
            //     this.wallEntity.identifier,
            //     this.currentRoom.identifier
            //   );
            (this.handler as RoomHandler).removePointFromPolygon(
                this.point,
                this.wallEntity.identifier,
                this.currentRoom
            );
        }
    }
    redo(): void {
        if (this.mode === EditMode.REMOVE) {
            if (!this.isVisible) return;
            this.wallEntity.setVisible(false);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                false,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
            this.callback();
        } else if (this.mode === EditMode.ADD) {
            if (this.isVisible) return;
            this.wallEntity.setVisible(true);
            (this.handler as RoomHandler).setVisibleRoomNodes(
                true,
                this.wallEntity.identifier,
                this.currentRoom.identifier
            );
            this.callback();
        } else if (this.mode === EditMode.ADD_POINT) {
            // this.wallEntity.setVisible(true);
            // (this.handler as RoomHandler).setVisibleRoomNodes(
            //     true,
            //     this.wallEntity.identifier,
            //     this.currentRoom.identifier
            //   );
            (this.handler as RoomHandler).createNewPointForPolygon(
                this.point,
                this.wallEntity.identifier,
                this.currentRoom
            );
        }
    }

    setMode(mode: EditMode) {
        this.mode = mode;
    }

    setPoint(point: Point2D) {
        this.point = point;
    }

    setCallback(callback: () => void) {
        this.callback = callback;
    }

}