import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import type { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { State } from '../../Optiframe/Properties/IUndo';



export class TransformEntityCommand extends Command<BaseEntity> {
    constructor(
        handler: EntityHandler<BaseEntity>,
        entity: BaseEntity,
        private oldState: State,
        private newState: State
    ) {
        super(handler);
        this.entity = entity;
    }

    public execute(): void {
        if (!this.entity || !this.handler) return;

        // Delegate to handler
        this.handler.restoreState(this.entity, this.newState);
    }

    public undo(): void {
        if (!this.entity || !this.handler) return;

        // Delegate to handler
        this.handler.restoreState(this.entity, this.oldState);
    }
}
