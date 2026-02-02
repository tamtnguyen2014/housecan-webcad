import { Command } from './Command';
import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
import { FloorPlan } from '../../FloorPlan/domain/models/FloorPlan';
import Konva from 'konva';

export type ChangeOrderAction = 'bringForward' | 'sendBackward';

export class ChangeOrderCommand<T extends BaseEntity> extends Command<T> {
    private floorPlan: FloorPlan;
    private action: ChangeOrderAction;

    constructor(
        handler: EntityHandler<T>,
        entity: T,
        floorPlan: FloorPlan,
        action: ChangeOrderAction
    ) {
        super(handler);
        this.entity = entity;
        this.floorPlan = floorPlan;
        this.action = action;
    }

    public execute(): void {
        if (!this.entity || !this.floorPlan) return;

        if (this.action === 'bringForward') {
            const success = this.floorPlan.bringForward(this.entity.identifier);
            if (success) {
                this.updateVisualOrder('up');
            }
        } else {
            const success = this.floorPlan.sendBackward(this.entity.identifier);
            if (success) {
                this.updateVisualOrder('down');
            }
        }
    }

    public undo(): void {
        if (!this.entity || !this.floorPlan) return;

        // Reverse action
        if (this.action === 'bringForward') {
            // Undo 'bringForward' -> 'sendBackward'
            const success = this.floorPlan.sendBackward(this.entity.identifier);
            if (success) {
                this.updateVisualOrder('down');
            }
        } else {
            // Undo 'sendBackward' -> 'bringForward'
            const success = this.floorPlan.bringForward(this.entity.identifier);
            if (success) {
                this.updateVisualOrder('up');
            }
        }
    }

    private updateVisualOrder(direction: 'up' | 'down'): void {
        if (!this.entity) return;

        // We need to access the group. 
        // Note: EntityHandler doesn't expose a generic method to get the group easily 
        // but BaseEntity or specific entities usually have a 'group' property or we can find it via ID.
        // However, the Command has access to 'this.entity' which IS the entity instance.

        // Check if entity has a group property (as IGroupEntity)
        const entityany = this.entity as any;
        let group: Konva.Group | null = null;

        if (entityany.group && entityany.group instanceof Konva.Group) {
            group = entityany.group;
        }

        // Fallback: try to find it via identifier if handler exposes layer/stage logic? 
        // The handler.render() might give clues, but usually the entity instance holds the group.

        if (group) {
            if (direction === 'up') {
                group.moveUp();
                console.log(`[ChangeOrderCommand] Entity ${this.entity.identifier} moved UP`);
            } else {
                group.moveDown();
                console.log(`[ChangeOrderCommand] Entity ${this.entity.identifier} moved DOWN`);
            }
            group.getLayer()?.batchDraw();
        } else {
            console.warn(`[ChangeOrderCommand] Could not find Konva Group for entity ${this.entity.identifier}`);
        }
    }
}
