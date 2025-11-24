import { IEntity } from "./IEntity";
import { IChildEntity } from "../Properties/IChildEntity";

export interface IFacility extends IEntity, IChildEntity {
    width: number;
    height: number;
}