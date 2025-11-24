import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { IMetaData } from "../Properties/IMetaData";
export abstract class BaseEntity implements IEntity, IMetaData {
    identifier: string;
    id: number;
    name: string;
    category: Category;
    imagePath: string;
    transform: THREE.Matrix4;
    attributes: any;
    metaData: any;
    constructor(item: BaseItem) {
        this.identifier = uuidv4();
        this.id = item.id;
        this.name = item.name_ja || item.name_en;
        this.category = item.category;
        this.imagePath = item.file_url;
        this.attributes = item.attributes;
        this.transform = new THREE.Matrix4();
    }
}