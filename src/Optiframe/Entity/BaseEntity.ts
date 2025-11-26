import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { IMetaData } from "../Properties/IMetaData";
export abstract class BaseEntity implements IEntity, IMetaData {
    identifier: string;
    id: number = 0;
    name: string = '';
    category: Category = Category.NONE;
    imagePath: string = '';
    transform: THREE.Matrix4 = new THREE.Matrix4();
    attributes: any = {};
    metaData: any = {};
    constructor() {
        this.identifier = uuidv4();
    }
    setEntityByItem(item: BaseItem) {
        this.id = item.id;
        this.name = item.name_ja || item.name_en;
        this.category = item.category;
        this.imagePath = item.file_url;
        this.attributes = item.attributes;
        this.transform = new THREE.Matrix4();
    }
}