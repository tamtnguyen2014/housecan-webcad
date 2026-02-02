import { IContainerEntity, IChildEntity } from "../Properties";
import { IEntity } from "./IEntity";
import { Category } from "../../Services";
import { Point2D } from "../Utils";
export interface RoomNode {
    id: string;
    point: Point2D;
    wallIds: string[]; // Danh sách wall IDs kết nối với node này
}

export interface IRoom extends IEntity, IContainerEntity, IChildEntity {
    wallColor: string;
    backgroundColor: string;
    polygon: Point2D[];
    nodes?: RoomNode[];
}