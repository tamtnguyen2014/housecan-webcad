import { IEntity } from "../Interfaces/IEntity";
import { IFitting } from "../Interfaces/IFitting";
import { BaseEntity } from "./BaseEntity";
import { FittingItem} from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
export class FittingEntity extends FacilityEntity implements IFitting {
    constructor() {
        super();
    }
}