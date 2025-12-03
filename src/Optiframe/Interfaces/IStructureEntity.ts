import { StructureKey } from "../../Services/DataTypes/Category";
import { IEntity } from "./IEntity";
import { IChildEntity } from "../Properties/IChildEntity";

export interface IStructureEntity extends IEntity, IChildEntity {    
    // type: StructureKey;  
}