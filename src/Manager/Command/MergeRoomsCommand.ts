import { Command } from './Command';
import { RoomEntity } from '../../Optiframe/Entity/RoomEntity';
import { RoomHandler } from '../../Optiframe/Handler/RoomHandler';
import { IEntity } from '../../Optiframe/Interfaces';
import { Category } from '../../Services';
import { WallType } from '../../Optiframe/Types';
import * as THREE from 'three';

interface ChildState {
    parentIdentifier: string;
    parent: any;
    project_room_id: string | null;
    metaData_project_room_id?: string | null;
    attributes_project_room_id?: string | null;
    isScanData: boolean;
    transform: THREE.Matrix4;
    center?: { x: number, y: number };
    rotation?: number;
}

export class MergeRoomsCommand extends Command<RoomEntity> {
    private sourceRooms: RoomEntity[];
    private mergedRoom: RoomEntity;
    private childStates: Map<string, ChildState> = new Map();
    private sourceRoomOriginalProjectIds: Map<string, string | null> = new Map();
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

        // Capture original state of children before merge
        this.captureChildrenState();
    }

    private captureChildrenState(): void {
        const roomHandler = this.handler as RoomHandler;
        const floorPlan = roomHandler.getFloorPlan();
        if (!floorPlan) return;

        const sourceRoomIds = this.sourceRooms.map(r => r.identifier);

        floorPlan.entities.items.forEach((entity: IEntity) => {
            if (entity.category === Category.ROOM) return;
            if (entity.category === Category.WALL && (entity as any).wallType === WallType.EXTERNAL) return;

            const entityAny = entity as any;
            const currentParentId = entityAny.parentIdentifier || entityAny.parent?.identifier;

            if (currentParentId && sourceRoomIds.includes(currentParentId)) {
                this.childStates.set(entity.identifier, {
                    parentIdentifier: entityAny.parentIdentifier,
                    parent: entityAny.parent,
                    project_room_id: entityAny.project_room_id,
                    metaData_project_room_id: entityAny.metaData?.project_room_id,
                    attributes_project_room_id: entityAny.attributes?.project_room_id,
                    isScanData: !!entityAny.isScanData,
                    transform: entityAny.transform ? entityAny.transform.clone() : new THREE.Matrix4(),
                    center: entityAny.center ? { ...entityAny.center } : undefined,
                    rotation: entityAny.rotation
                });
            }
        });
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

                // Lưu lại project_room_id cũ và set về null để tránh việc loader load thiết bị vào cả phòng cũ và phòng mới
                if (!this.sourceRoomOriginalProjectIds.has(room.identifier)) {
                    this.sourceRoomOriginalProjectIds.set(room.identifier, room.metaData.project_room_id);
                }
                room.metaData.project_room_id = null;
                if (room.attributes) room.attributes.project_room_id = null;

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

        // 4. Update children to new parent (mergedRoom)
        this.updateChildrenState(true);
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

                // Khôi phục lại project_room_id cho scan data
                if (room.isScanData) {
                    const originalId = this.sourceRoomOriginalProjectIds.get(room.identifier);
                    if (originalId !== undefined) {
                        room.metaData.project_room_id = originalId;
                        if (room.attributes) room.attributes.project_room_id = originalId;
                    }
                }

                roomHandler.render(room);
            }
            room.updateCalculatedData();
        });

        // 3. Restore children state
        this.updateChildrenState(false);

        // Refresh transformer if it was on the merged room
        roomHandler.refreshTransformer();
    }

    /**
     * Cập nhật hoặc khôi phục trạng thái cho các thực thể con (Facility, Wall, ...)
     * @param toMerged Nếu true: chuyển sang mergedRoom. Nếu false: khôi phục về sourceRooms ban đầu.
     */
    private updateChildrenState(toMerged: boolean): void {
        const roomHandler = this.handler as RoomHandler;
        const floorPlan = roomHandler.getFloorPlan();
        if (!floorPlan) return;

        const newProjectId = this.mergedRoom.attributes?.project_room_id?.toString() ||
            this.mergedRoom.metaData?.project_room_id?.toString() || null;

        this.childStates.forEach((state, entityId) => {
            const entity = floorPlan.entities.items.find((e: IEntity) => e.identifier === entityId);
            if (entity) {
                const entityAny = entity as any;
                if (toMerged) {
                    // Cập nhật sang phòng mới (Merge)
                    entityAny.parentIdentifier = this.mergedRoom.identifier;
                    entityAny.parent = this.mergedRoom;
                    entityAny.project_room_id = newProjectId;
                    if (entityAny.metaData) entityAny.metaData.project_room_id = newProjectId;
                    if (entityAny.attributes) entityAny.attributes.project_room_id = newProjectId;

                    if (entityAny.isScanData) {
                        // Chỉ đảo dấu X của transform và center cho scan data
                        if (entityAny.transform && entityAny.transform.elements) {
                            entityAny.transform.elements[12] *= -1;

                            // Đảo dấu element 8 và 10 để sửa lỗi rotation khi chuyển thành user data
                            entityAny.transform.elements[8] *= -1;
                            entityAny.transform.elements[10] *= -1;
                        }

                        entityAny.isScanData = false;
                    }

                    // Di chuyển entity khỏi Room cũ sang Room mới
                    const sourceRoom = this.sourceRooms.find(r => r.identifier === state.parentIdentifier);
                    if (sourceRoom) {
                        sourceRoom.entities.remove(entity);
                    }
                    this.mergedRoom.entities.add(entity);
                } else {
                    // Khôi phục về phòng cũ (Undo)
                    entityAny.parentIdentifier = state.parentIdentifier;
                    entityAny.parent = state.parent;
                    entityAny.project_room_id = state.project_room_id;
                    if (entityAny.metaData) entityAny.metaData.project_room_id = state.metaData_project_room_id;
                    if (entityAny.attributes) entityAny.attributes.project_room_id = state.attributes_project_room_id;

                    // Khôi phục transform, center, rotation
                    if (entityAny.transform && state.transform) {
                        entityAny.transform.copy(state.transform);
                    }
                    if (state.center) {
                        entityAny.center = { ...state.center };
                    }
                    if (state.rotation !== undefined) {
                        entityAny.rotation = state.rotation;
                    }

                    entityAny.isScanData = state.isScanData;

                    // Khôi phục entity về Room cũ
                    this.mergedRoom.entities.remove(entity);
                    const sourceRoom = this.sourceRooms.find(r => r.identifier === state.parentIdentifier);
                    if (sourceRoom) {
                        sourceRoom.entities.add(entity);
                    }
                }
            }
        });
    }
}
