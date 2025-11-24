import { IContainerEntity } from "../Properties/IContainerEntity";
import { IChildEntity } from "../Properties/IChildEntity";
import { IEntity } from "./IEntity";
import { Category } from "../../Services";
import { Point2D } from "../Utils/MathUtils";
export interface IRoom extends IEntity, IContainerEntity, IChildEntity {
    wallColor: string;
    backgroundColor: string;
    polygon: Point2D[];    
}