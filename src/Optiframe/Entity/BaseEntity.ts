import { BaseItem, Category } from "../../Services";
import { IEntity } from "../Interfaces";
import { v4 as uuidv4 } from 'uuid';
import * as THREE from 'three';
import Konva from 'konva';
import { MetaData, DEFAULT_METADATA } from "../Types";
import { Point2D } from "../Utils";
import { IMetaData } from "../Properties";
export abstract class BaseEntity implements IEntity, IMetaData {
    identifier: string;
    id: number = 0;
    object_id: string = '';
    name: string = '';
    category: Category = Category.NONE;
    imagePath: string = '';
    attributes: any = {};
    metaData: MetaData = { ...DEFAULT_METADATA };
    center: Point2D = { x: 0, y: 0 };
    isScanData: boolean = false;
    locked: boolean = false;
    isRemoved: boolean = false;
    constructor() {
        this.identifier = uuidv4();
    }
    abstract render(scale: number): Konva.Group | null;
    abstract createGroup(scale: number): void;
    setEntityByItem(item: BaseItem) {
        this.id = item.id;
        this.object_id = uuidv4();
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