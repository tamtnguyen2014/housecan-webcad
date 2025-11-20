import { Category } from "../../Services";

export interface EntityType {
    id: string;
    category: Category;
    name: string;
    imagePath: string;
}