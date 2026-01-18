import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { Point2D } from '../../Optiframe/Utils/MathUtils';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class MoveEntityCommand extends Command<BaseEntity> {
    constructor(
        handler: EntityHandler<BaseEntity>,
        entity: BaseEntity,
        private oldPosition: Point2D,
        private newPosition: Point2D
    ) {
        super(handler);
        this.entity = entity;
        this.backup = Object.assign(Object.create(Object.getPrototypeOf(this.entity)), this.entity);
        if (this.backup) {
            this.backup.setPosition(this.oldPosition);
        }
    }

    public execute(): void {
        if (this.entity) {
            this.entity.setPosition(this.newPosition);
        }
    }
}
