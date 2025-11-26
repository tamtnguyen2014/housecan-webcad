import { IFacility } from "../Interfaces/IFacility";
import { BaseEntity } from "./BaseEntity";
import { IEntity } from "../Interfaces/IEntity";
import { FacilityItem } from "@/src/Services";

export abstract class FacilityEntity extends BaseEntity implements IFacility {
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