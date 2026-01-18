import { Command } from './Command';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { IEntity } from '../../Optiframe/Interfaces';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class CreateEntityCommand<T extends IEntity> extends Command<T> {
    constructor(
        handler: EntityHandler<T>,
        private params: any,
        private creatorFunc: (handler: EntityHandler<T>, params: any) => T
    ) {
        super(handler);
        this.backup = null;
    }

    public execute(): void {
        if (!this.entity) {
            this.entity = this.creatorFunc(this.handler, this.params);
        }
    }
}
