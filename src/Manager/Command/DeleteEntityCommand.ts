import { Command } from './Command';
import { IEntity } from '../../Optiframe/Interfaces';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';

export class DeleteEntityCommand<T extends IEntity> extends Command<T> {
    /** Snapshot of child entities (e.g. room.entities.items) taken BEFORE deletion */
    private childEntitiesSnapshot: IEntity[] = [];

    constructor(
        handler: EntityHandler<T>,
        entity: T
    ) {
        super(handler);
        this.entity = entity;
        this.backup = this.entity;

        // Snapshot child entities before the delete happens
        const entities = (entity as any).entities;
        if (entities && Array.isArray(entities.items)) {
            this.childEntitiesSnapshot = [...entities.items];
        }
    }

    public execute(): void {
        if (this.entity) {
            this.handler.deleteEntity(this.entity.identifier);
        }
    }

    public undo(): void {
        if (this.backup) {
            // Restore child entities snapshot onto the entity before adding back
            const entities = (this.backup as any).entities;
            if (entities && typeof entities.clear === 'function') {
                entities.clear();
                this.childEntitiesSnapshot.forEach((child: IEntity) => {
                    entities.add(child);
                });
            }
            this.handler.restoreEntity(this.backup);
            this.handler.render(this.backup);
        }
    }
}
