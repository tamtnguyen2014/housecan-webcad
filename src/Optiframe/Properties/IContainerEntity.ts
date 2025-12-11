import { IEntity, IEntityCollection } from "../Interfaces";
export interface IContainerEntity extends IEntity {
    entities: IEntityCollection<IEntity>;
}