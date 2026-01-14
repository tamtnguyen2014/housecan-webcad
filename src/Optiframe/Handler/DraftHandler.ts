import { EntityHandler } from './EntityHandler';
import { DraftEntity } from '../Entity/DraftEntity';
import { IDraft } from '../Properties';
import { BaseItem } from '../../Services';
import Konva from 'konva';


export class DraftHandler extends EntityHandler<DraftEntity> {
    private static instance: DraftHandler;

    private constructor() {
        super();
    }

    public static getInstance(): DraftHandler {
        if (!DraftHandler.instance) {
            DraftHandler.instance = new DraftHandler();
        }
        return DraftHandler.instance;
    }

    createEntity(data?: IDraft): DraftEntity {
        if (!data) throw new Error("Data required");
        const entity = new DraftEntity(data);
        this.addEntity(entity);

        // Render immediately
        this.render(entity);

        return entity;
    }

    createFromItem(item: BaseItem): DraftEntity {
        throw new Error("Drafts are not created from items.");
    }

    createFromJson(json: any): DraftEntity {
        return new DraftEntity(json as IDraft);
    }

    getEntity(identifier: string): DraftEntity | null {
        return this.entities.getByIdentifier(identifier) || null;
    }

    clearSelection(): void {
        this.selectedIds.clear();
        this.destroyTransformer();
    }

    // Override render to attach listeners
    render(entity: DraftEntity): void {
        super.render(entity, () => {
            // Callback not used in base?
        });
        // Base render adds group to layer.
        // Now we find the group and attach listeners.
        if (this.konvaGroup) {
            const group = this.konvaGroup.findOne(`#${entity.identifier}`) as Konva.Group;
            if (group) {
                this.attachEventListeners(group, entity);
                // Sync interaction state with handler's current mode
                group.draggable(this.selectionEnabled);
                group.listening(this.selectionEnabled);
            }
        }
    }

    private attachEventListeners(group: Konva.Group, entity: DraftEntity): void {
        group.on('click', (e) => {
            e.cancelBubble = true;
            this.handleDraftClick(entity.identifier, e);
        });

        group.on('dragstart', () => {
            // Logic for drag start
        });

        group.on('dragend', (e) => {
            const newPos = { x: group.x(), y: group.y() };
            entity.updateDraftData({ x: newPos.x, y: newPos.y });
            this.updateTransformer();
        });

        group.on('transformend', () => {
            // Handle resize
            const imageNode = group.findOne('Image') as Konva.Image;
            if (imageNode) {
                const scaleX = imageNode.scaleX();
                const scaleY = imageNode.scaleY();
                // Update data
                // Note: Group handles position (x,y). Image handles scale/rotation relative to group?
                // Actually transformer acts on Group usually.
                // If transformer acts on Group, Group scale changes.
                // Let's attach transformer to Group.
            }
        });
    }

    private handleDraftClick(id: string, e: Konva.KonvaEventObject<MouseEvent>): void {
        if (!this.selectionEnabled) return;
        this.selectedIds.clear();
        this.selectedIds.add(id);
        this.updateTransformer();
    }

    private updateTransformer(): void {
        this.destroyTransformer();

        if (this.selectedIds.size === 0) return;

        const nodes = Array.from(this.selectedIds).map(id => this.konvaGroup?.findOne(`#${id}`)).filter(Boolean) as Konva.Node[];

        if (nodes.length > 0) {
            this.transformer = new Konva.Transformer({
                nodes: nodes,
                centeredScaling: true,
                rotationSnaps: [0, 90, 180, 270],
                enabledAnchors: ['top-left', 'top-right', 'bottom-left', 'bottom-right']
            });
            this.konvaGroup?.getLayer()?.add(this.transformer);
            this.konvaGroup?.getLayer()?.batchDraw();
        }
    }
}
