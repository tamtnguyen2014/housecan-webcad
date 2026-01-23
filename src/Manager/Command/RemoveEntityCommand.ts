import { Command } from './Command';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { IEntity } from '../../Optiframe/Interfaces';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class RemoveEntityCommand<T extends IEntity> extends Command<T> {
    constructor(
        handler: EntityHandler<T>,
        entity: T
    ) {
        super(handler);
        this.entity = entity;
        this.backup = this.entity;
    }

    public execute(): void {
        if (this.entity) {
            this.handler.deleteEntity(this.entity.identifier);
        }
    }
}
