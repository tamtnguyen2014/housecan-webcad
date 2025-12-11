import { IEntity } from "./IEntity";
import { IChildEntity } from "../Properties";

export interface IFacility extends IEntity, IChildEntity {
    width: number;
    height: number;
}