import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class ResizeEntityCommand extends Command<BaseEntity> {
    constructor(
        handler: EntityHandler<BaseEntity>,
        entity: BaseEntity,
        private oldSize: { width: number, height: number, depth?: number },
        private newSize: { width: number, height: number, depth?: number }
    ) {
        super(handler);
        this.entity = entity;
        this.backup = Object.assign(Object.create(Object.getPrototypeOf(this.entity)), this.entity);
        if (this.backup) {
            if ('setSize' in this.backup && typeof (this.backup as any).setSize === 'function') {
                (this.backup as any).setSize(this.oldSize.width, this.oldSize.height, this.oldSize.depth);
            } else {
                (this.backup as any).width = this.oldSize.width;
                (this.backup as any).height = this.oldSize.height;
                if (this.oldSize.depth) (this.backup as any).depth = this.oldSize.depth;
            }
        }
    }

    public execute(): void {
        if (!this.entity) return;
        if ('setSize' in this.entity && typeof (this.entity as any).setSize === 'function') {
            (this.entity as any).setSize(this.newSize.width, this.newSize.height, this.newSize.depth);
        } else {
            // Fallback
            (this.entity as any).width = this.newSize.width;
            (this.entity as any).height = this.newSize.height;
            if (this.newSize.depth) (this.entity as any).depth = this.newSize.depth;
        }
    }
}
