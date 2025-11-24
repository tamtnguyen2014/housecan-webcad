import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { v4 as uuidv4 } from 'uuid';
export abstract class BaseEntity implements IEntity {
    identifier: string;
    id: number;
    name: string;
    category: Category;
    imagePath: string;
    attributes: any;
    constructor(item: BaseItem) {
        this.identifier = uuidv4();
        this.id = item.id;
        this.name = item.name_ja || item.name_en;
        this.category = item.category;
        this.imagePath = item.file_url;
        this.attributes = item.attributes;
    }
}