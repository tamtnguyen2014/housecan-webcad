import { ICommand } from './ICommand';
export type { ICommand };

import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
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

    public abstract undo(): void;
}
