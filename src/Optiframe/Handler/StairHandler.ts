import { StairEntity } from "../Entity/StairEntity";
import { EntityHandler } from "./EntityHandler";

export class StairHandler extends EntityHandler<StairEntity> {
  private static instance: StairHandler | null = null;

  static getInstance(): StairHandler {
    if (!StairHandler.instance) {
      StairHandler.instance = new StairHandler();
    }
    return StairHandler.instance;
  }

  private constructor() {
    super();
  }

  createFromJson(rawData: any, rotation: number): StairEntity {
    const stairEntity = new StairEntity();
    stairEntity.setEntityByItem(rawData);
    return stairEntity;
  }
}