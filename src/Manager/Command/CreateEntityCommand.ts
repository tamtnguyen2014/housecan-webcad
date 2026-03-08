import { Command } from './Command';
import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
import { IEntity } from '../../Optiframe/Interfaces';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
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
            // Initial creation
            this.entity = this.creatorFunc(this.handler, this.params);
        } else {
            // Redo: Re-add existing entity
            // We assume the handler has logic to handle re-adding an existing entity ID
            // or we might need to ensure it doesn't conflict. 
            // Usually addEntity handles checking or we might need to remove first if it somehow exists (unlikely in Redo).
            const floorPlan = (this.handler as any).getFloorPlan?.();
            if (floorPlan) {
                // If the entity was fully deleted during undo, it might not be in removedEntities,
                // but if it is, restoreEntity handles it. Otherwise addEntity works.
                if (this.entity.isRemoved) {
                    floorPlan.restoreEntity(this.entity);
                } else {
                    floorPlan.addEntity(this.entity);
                }
            }
            this.handler.addEntity(this.entity);

            // Force render
            this.handler.render(this.entity);
        }
    }

    public getEntity(): T | null {
        return this.entity;
    }

    public undo(): void {
        if (this.entity) {
            this.handler.deleteEntity(this.entity.identifier);
        }
    }
}
