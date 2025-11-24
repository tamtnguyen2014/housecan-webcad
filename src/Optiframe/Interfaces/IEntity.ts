import { Category } from "../../Services";
export interface IEntity {
    identifier: string;
    id: number;
    name: string;
    category: Category;
}