import { IEntity } from "../Interfaces/IEntity";

export interface IChildEntity {
    parentIdentifier: string;
    parent: IEntity | null;
}