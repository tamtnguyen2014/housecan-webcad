import { IStructureEntity } from "./IStructureEntity";
import { WallType } from "../Types";
import { Point2D } from "../Utils";

export interface IWall extends IStructureEntity {
    wallType: WallType;
    startPoint: Point2D;
    endPoint: Point2D;
    thickness: number;
    length: number;
}