import { IEntity } from "../Interfaces/IEntity";
import { IEntityCollection } from "../Interfaces/IEntityCollection";
export interface IContainerEntity extends IEntity {
    entities: IEntityCollection<IEntity>;
}