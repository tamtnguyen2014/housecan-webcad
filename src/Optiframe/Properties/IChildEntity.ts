import { IEntity } from "../Interfaces";

export interface IChildEntity {
    parentIdentifier: string;
    parent: IEntity | null;
}