import { Command } from './Command';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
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
            // Check if entity already exists to avoid duplicates during Redo
            const existing = this.handler.getEntity(this.entity.identifier);
            if (!existing) {
                this.handler.addEntity(this.entity);
                this.handler.render(this.entity);
            }
        }
    }

    public undo(): void {
        if (this.entity) {
            this.handler.removeEntity(this.entity.identifier);
        }
    }
}
