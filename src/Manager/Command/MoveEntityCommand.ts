import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { Point2D } from '../../Optiframe/Utils/MathUtils';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';

export class MoveEntityCommand extends Command<BaseEntity> {
    constructor(
        handler: EntityHandler<BaseEntity>,
        entity: BaseEntity,
        private oldPosition: Point2D,
        private newPosition: Point2D
    ) {
        super(handler);
        this.entity = entity;
        this.backup = null;
    }

    public execute(): void {
        if (this.entity) {
            this.entity.setPosition(this.newPosition);
        }
    }

    public undo(): void {
        if (this.entity) {
            this.entity.setPosition(this.oldPosition);
        }
    }
}
