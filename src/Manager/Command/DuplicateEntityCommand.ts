import { Command } from './Command';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class DuplicateEntityCommand<T extends BaseEntity> extends Command<T> {
    constructor(
        handler: EntityHandler<T>,
        clone: T
    ) {
        super(handler);
        this.entity = clone;
        this.backup = null;
    }

    public execute(): void {
        if (this.entity) {
            this.handler.addEntity(this.entity);
        }
    }
}
