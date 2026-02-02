import { Command } from './Command';
import { IEntity } from '../../Optiframe/Interfaces';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';

export class DeleteEntityCommand<T extends IEntity> extends Command<T> {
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

    public undo(): void {
        if (this.backup) {
            this.handler.addEntity(this.backup);
            this.handler.render(this.backup);
        }
    }
}
