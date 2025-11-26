import { BaseEntity } from "./BaseEntity";
import { StructureItem } from "../../Services";

export class WallEntity extends BaseEntity {
    constructor(item: StructureItem) {
        super(item);
    }
}