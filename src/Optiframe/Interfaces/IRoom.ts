import { IContainerEntity } from "../Properties/IContainerEntity";
import { IChildEntity } from "../Properties/IChildEntity";
import { IEntity } from "./IEntity";
import { Category } from "../../Services";
export interface IRoom extends IEntity, IContainerEntity, IChildEntity {
    wallColor: string;
    backgroundColor: string;
}