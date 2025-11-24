import { BaseEntity } from "./BaseEntity";
import { IStair } from "../Interfaces/IStair";
import { StairItem } from "../../Services";
import { IEntity } from "../Interfaces/IEntity";
export class StairEntity extends BaseEntity implements IStair {
    width: number;
    height: number;
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    constructor(item: StairItem) {
        super(item);
        this.width = item.width || 0;
        this.height = item.height || 0;
    }
}