import { IEntity } from "../Interfaces/IEntity";
import { IFitting } from "../Interfaces/IFitting";
import { BaseEntity } from "./BaseEntity";
import { FittingItem } from "@/src/Services";
import { Category } from "@/src/Services";
export class FittingEntity extends BaseEntity implements IFitting {
    width: number;
    height: number;
    parentIdentifier: string = '';
    parent: IEntity | null = null;
    constructor(item: FittingItem) {
        super(item);
        this.width = item.width || 0;
        this.height = item.height || 0;
    }
}