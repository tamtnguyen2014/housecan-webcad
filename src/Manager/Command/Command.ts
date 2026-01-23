export interface ICommand {
    execute(): void;
    undo(): void;
}

import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { IEntity } from '../../Optiframe/Interfaces';

export abstract class Command<T extends IEntity> implements ICommand {
    protected handler: EntityHandler<T>;
    protected entity: T | null = null;
    protected backup: T | null = null;

    constructor(handler: EntityHandler<T>) {
        this.handler = handler;
    }

    public abstract execute(): void;

    public getEntityIdentifier(): string {
        return this.entity ? this.entity.identifier : '';
    }

    public undo(): void {
        const entityId = this.getEntityIdentifier();

        if (entityId) {
            this.handler.deleteEntity(entityId);
        }

        if (this.backup) {
            this.handler.addEntity(this.backup);
            this.handler.render(this.backup);
        }
    }
}
