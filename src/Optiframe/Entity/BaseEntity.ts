import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { IMetaData } from "../Properties/IMetaData";
import Konva from 'konva';
export abstract class BaseEntity implements IEntity, IMetaData {
    identifier: string;
    id: number = 0;
    name: string = '';
    category: Category = Category.NONE;
    imagePath: string = '';
    attributes: any = {};
    metaData: any = {};
    constructor() {
        this.identifier = uuidv4();
    }
    render(scale: number): Konva.Group | null {
        return null;
    }
    setEntityByItem(item: BaseItem) {
        this.id = item.id;
        this.name = item.name_ja || item.name_en;
        this.category = item.category;
        this.imagePath = item.file_url;
        this.attributes = item.attributes;
    }
}