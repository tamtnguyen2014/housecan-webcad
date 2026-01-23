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

    public refreshTransformer(): void {
        this.updateTransformer();
    }

    private updateTransformer(): void {
        this.destroyTransformer();

        if (this.selectedIds.size === 0) return;

        // Check if any selected entity is locked
        let isLocked = false;
        for (const id of this.selectedIds) {
            const entity = this.getEntity(id);
            if (entity && (entity as any).locked) {
                isLocked = true;
                break;
            }
        }

        const nodes = Array.from(this.selectedIds).map(id => this.konvaGroup?.findOne(`#${id}`)).filter(Boolean) as Konva.Node[];

        if (nodes.length > 0) {
            this.transformer = new Konva.Transformer({
                nodes: nodes,
                centeredScaling: true,
                rotationSnaps: [0, 90, 180, 270],
                enabledAnchors: isLocked ? [] : ['top-left', 'top-right', 'bottom-left', 'bottom-right'],
                resizeEnabled: !isLocked,
                rotateEnabled: !isLocked
            });
            this.konvaGroup?.getLayer()?.add(this.transformer);
            this.konvaGroup?.getLayer()?.batchDraw();
        }
    }
    public removeAll(): void {
        const all = [...this.entities.items];
        all.forEach(e => {
            this.deleteEntity(e.identifier);
        });
        this.selectedIds.clear();
        this.destroyTransformer();
        this.konvaGroup?.getLayer()?.batchDraw();
    }

    private getSelectedEntity(): DraftEntity | null {
        // Priority 1: Explicit Selection
        if (this.selectedIds.size === 1) {
            const id = this.selectedIds.values().next().value;
            if (id) return this.entities.getByIdentifier(id) || null;
        }

        // Priority 2: Single Entity existence (Implicit selection for single-object mode)
        const all = this.entities.items;
        if (all.length === 1) {
            return all[0];
        }

        return null;
    }

    public moveSelected(dx: number, dy: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        const newX = entity.x + dx;
        const newY = entity.y + dy;

        entity.updateDraftData({ x: newX, y: newY });
        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        if (group) {
            group.position({ x: newX, y: newY });
            this.updateTransformer(); // Update transformer position
            group.getLayer()?.batchDraw();
        }
    }

    public rotateSelected(angle: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        const newRot = (entity.rotation + angle) % 360;
        entity.updateDraftData({ rotation: newRot });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('.fitting-image') as Konva.Image || group?.findOne('Image') as Konva.Image;

        // Note: Check Entity creation. createDraftImage uses 'Image' class. name field not set to 'fitting-image'?
        // In DrawingUtils (Step 895): createDraftImage line 412: new Konva.Image. No name set? 
        // Wait, line 720 in addFittingGroup sets 'fitting-image'.
        // createDraftImage in line 410 does NOT set name?
        // I should check DrawingUtils again or just use findOne('Image').

        if (image) {
            image.rotation(newRot);
            this.updateTransformer();
            group?.getLayer()?.batchDraw();
        }
    }

    public scaleSelected(factor: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        const newScaleX = entity.scaleX * factor;
        const newScaleY = entity.scaleY * factor;

        entity.updateDraftData({ scaleX: newScaleX, scaleY: newScaleY });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('Image') as Konva.Image;
        if (image) {
            image.scaleX(newScaleX);
            image.scaleY(newScaleY);
            this.updateTransformer();
            group?.getLayer()?.batchDraw();
        }
    }

    public setOpacitySelected(opacity: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        // opacity 0-100 -> 0-1
        const val = Math.max(0, Math.min(1, opacity / 100));
        entity.updateDraftData({ opacity: val });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('Image') as Konva.Image;
        if (image) {
            image.opacity(val);
            group?.getLayer()?.batchDraw();
        }
    }

    public getSelectedOpacity(): number {
        const entity = this.getSelectedEntity();
        return entity ? (entity.opacity * 100) : 100;
    }
}
