import { StructureKey } from "../../Services";
import { IEntity } from "./IEntity";
import { IChildEntity } from "../Properties";

export interface IStructureEntity extends IEntity, IChildEntity {    
    // type: StructureKey;  
}