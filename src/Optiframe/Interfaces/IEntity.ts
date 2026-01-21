import { Category } from "../../Services";
import { IDraw } from "../Properties";
import { MetaData } from "../Types";
export interface IEntity extends IDraw {
    identifier: string;
    id: number;
    object_id: string;
    name: string;
    metaData:MetaData;
    isRemoved: boolean;
    category: Category;
}