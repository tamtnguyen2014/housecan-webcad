import { Command } from './Command';
import { IEntity } from '../../Optiframe/Interfaces';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';

export class RestoreEntityCommand<T extends IEntity> extends Command<T> {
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
            this.handler.restoreEntity(this.entity);
            this.handler.render(this.entity);
        }
    }

    public undo(): void {
        if (this.backup) {
            this.handler.removeEntity(this.backup.identifier);
        }
    }
}
