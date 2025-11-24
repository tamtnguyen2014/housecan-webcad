import { Category } from "@/src/Services";
import { BaseEntity } from "./BaseEntity";
import { IRoom } from "../Interfaces/IRoom";
import { IEntityCollection } from "../Interfaces/IEntityCollection";
import { IEntity } from "../Interfaces/IEntity";
import { RoomItem } from "@/src/Services";
import { EntityCollection } from "./EntityCollection";
import { Point2D } from "../Utils/MathUtils";
export class RoomEntity extends BaseEntity implements IRoom{
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    wallColor: string;
    backgroundColor: string;
    entities: IEntityCollection<IEntity>;
    polygon: Point2D[];
    constructor(item: RoomItem) {
        super(item);
        this.wallColor = item.wall_color || '';
        this.backgroundColor = item.background_color || '';
        this.entities = new EntityCollection<IEntity>();
        this.category = Category.ROOM;
        this.polygon = [];
    }
}