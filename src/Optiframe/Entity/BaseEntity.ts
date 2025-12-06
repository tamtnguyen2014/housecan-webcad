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
        // Đảm bảo attributes là object
        this.attributes = item.attributes || {};
        // Thêm id vào attributes nếu chưa có (id từ menu JSON, không đổi)
        if (!this.attributes.id) {
            this.attributes.id = item.id;
        }
        // Thêm identifier vào attributes (UUID mới, không đổi sau khi tạo)
        // identifier được tạo trong constructor, nên chỉ cần lưu vào attributes
        this.attributes.identifier = this.identifier;
    }
    setPosition(position: Point2D): void {
        this.center = position;
    }
}