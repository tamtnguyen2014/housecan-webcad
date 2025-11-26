import { BaseEntity } from "./BaseEntity";
import { StructureItem, StructureKey } from "../../Services";
import { IWall } from "../Interfaces/IWall";
import { IEntity } from "../Interfaces/IEntity";
import { WallType } from "../Types/WallTypes";
import { Point2D } from "../Utils/MathUtils";

export class WallEntity extends BaseEntity implements IWall {
    wallType: WallType = WallType.INTERNAL;
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    startPoint: Point2D = { x: 0, y: 0 };
    endPoint: Point2D = { x: 0, y: 0 };
    constructor() {
        super();
    }
    setWallType(wallType: WallType) {
        this.wallType = wallType;
    }
}