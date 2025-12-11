import { Category } from "../../Services";
import { IDraw } from "../Properties";
export interface IEntity extends IDraw {
    identifier: string;
    id: number;
    name: string;
    category: Category;
}