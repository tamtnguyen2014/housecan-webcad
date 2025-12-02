import { IFacility } from "../Interfaces/IFacility";
import { BaseEntity } from "./BaseEntity";
import { IEntity } from "../Interfaces/IEntity";
import { FacilityItem } from "@/src/Services";
import { IGroupEntity } from "../Properties/IGroupEntity";
import { Point2D } from "../Utils/MathUtils";
import Konva from "konva";
import * as THREE from 'three';
export abstract class FacilityEntity extends BaseEntity implements IFacility, IGroupEntity {
    center: Point2D = { x: 0, y: 0 };
    group: Konva.Group | null = null;
    transform: THREE.Matrix4 = new THREE.Matrix4();
    rotation: number | null = null;
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    width: number = 0;
    height: number = 0;
    constructor() {
        super();
    }
    setEntityByItem(item: FacilityItem) {
        super.setEntityByItem(item);
        this.width = item.width;
        this.height = item.height;
    }
}