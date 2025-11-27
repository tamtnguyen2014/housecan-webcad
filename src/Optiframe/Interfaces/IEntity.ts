import { Category } from "../../Services";
import { IDraw } from "../Properties/IDraw";
export interface IEntity extends IDraw {
    identifier: string;
    id: number;
    name: string;
    category: Category;
}