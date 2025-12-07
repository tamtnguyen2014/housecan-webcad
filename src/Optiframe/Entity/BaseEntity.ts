import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import { IMetaData } from "../Properties/IMetaData";
import Konva from 'konva';
import { Point2D } from "../Utils/MathUtils";
export abstract class BaseEntity implements IEntity, IMetaData {
    identifier: string;
    id: number = 0;
    name: string = '';
    category: Category = Category.NONE;
    imagePath: string = '';
    attributes: any = {};
    metaData: any = {};
    center: Point2D = { x: 0, y: 0 };
    constructor() {
        this.identifier = uuidv4();
    }
    abstract render(scale: number): Konva.Group | null;   
    abstract createGroup(scale: number): void;
    setEntityByItem(item: BaseItem) {
        this.id = item.id;
        this.name = item.name_ja || item.name_en;
        this.category = item.category;
        this.imagePath = item.file_url;
        // Nếu item có attributes thì dùng, nếu không thì để {}
        this.attributes = item.attributes || {};
    }
    setPosition(position: Point2D): void {
        this.center = position;
    }
}