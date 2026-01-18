import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { Invoker } from './Invoker';

export class RotateEntityCommand extends Command<BaseEntity> {
    constructor(
        handler: EntityHandler<BaseEntity>,
        entity: BaseEntity,
        private oldRotation: number,
        private newRotation: number
    ) {
        super(handler);
        this.entity = entity;
        // Create a shallow copy with the old rotation state
        this.backup = Object.assign(Object.create(Object.getPrototypeOf(this.entity)), this.entity);
        if (this.backup) {
            if ('setRotation' in this.backup && typeof (this.backup as any).setRotation === 'function') {
                (this.backup as any).setRotation(this.oldRotation);
            } else {
                (this.backup as any).rotation = this.oldRotation;
            }
        }
    }

    public execute(): void {
        if (!this.entity) return;
        // cast to any since base entity might not have rotation explicitly defined in abstract
        if ('setRotation' in this.entity && typeof (this.entity as any).setRotation === 'function') {
            (this.entity as any).setRotation(this.newRotation);
        } else {
            (this.entity as any).rotation = this.newRotation;
        }
    }
}
