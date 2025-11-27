import { IStructureEntity } from "./IStructureEntity";
import { WallType } from "../Types/WallTypes";
import { Point2D } from "../Utils/MathUtils";

export interface IWall extends IStructureEntity {
    wallType: WallType;
    startPoint: Point2D;
    endPoint: Point2D;
    thickness: number;
    length: number;
}