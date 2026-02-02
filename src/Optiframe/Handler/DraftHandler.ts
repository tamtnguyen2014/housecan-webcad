import { EntityHandler } from './EntityHandler';
import { DraftEntity } from '../Entity/DraftEntity';
import { IDraft } from '../Properties';
import { BaseItem } from '../../Services';
import { State } from '../Properties/IUndo';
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
        console.log('[DraftHandler] creating Entity with data:', data);

        // Enforce single draft policy: Remove all existing drafts before creating new one
        if (this.entities.items.length > 0) {
            console.log('[DraftHandler] Clearing existing drafts before creating new one.');
            this.removeAll();
        }

        const entity = new DraftEntity(data);
        this.addEntity(entity);
        console.log('[DraftHandler] Entity added to collection. Count:', this.entities.items.length);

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

    /**
     * Restore state (Undo/Redo)
     */
    public restoreState(entity: DraftEntity, state: State): void {
        const entityState = state.entity;
        // Data Update
        if (entityState?.position) {
            entity.setPosition(entityState.position);
            entity.x = entityState.position.x;
            entity.y = entityState.position.y;
        }
        if (entityState?.rotation !== undefined) {
            entity.rotation = entityState.rotation;
        }
        if (entityState?.dimensions) {
            if (entityState.dimensions.width !== undefined) entity.width = entityState.dimensions.width;
            if (entityState.dimensions.height !== undefined) entity.height = entityState.dimensions.height;
        }

        if (entityState?.opacity !== undefined) {
            entity.opacity = entityState.opacity;
        }

        // Visual Update
        if (this.konvaGroup) {
            const group = this.konvaGroup.findOne(`#${entity.identifier}`) as Konva.Group;
            if (group) {
                if (entityState?.position) {
                    group.position(entityState.position);
                }

                const image = group.findOne('.draft-image') as Konva.Image || group.findOne('Image') as Konva.Image;
                if (image) {
                    if (entityState?.rotation !== undefined) {
                        image.rotation(entityState.rotation);
                    }
                    if (entityState?.dimensions) {
                        if (entityState.dimensions.width !== undefined) image.width(entityState.dimensions.width);
                        if (entityState.dimensions.height !== undefined) image.height(entityState.dimensions.height);

                        // Helper: Center offset
                        const w = entityState.dimensions.width !== undefined ? entityState.dimensions.width : image.width();
                        const h = entityState.dimensions.height !== undefined ? entityState.dimensions.height : image.height();
                        image.offsetX(w / 2);
                        image.offsetY(h / 2);
                    }

                    if (entityState?.opacity !== undefined) {
                        image.opacity(entityState.opacity);
                    }
                }
                group.getLayer()?.batchDraw();
            } else {
                this.render(entity);
            }
        } else {
            this.render(entity);
        }
    }

    getEntity(identifier: string): DraftEntity | null {
        return this.entities.getByIdentifier(identifier) || null;
    }

    clearSelection(): void {
        this.selectedIds.clear();
        this.destroyTransformer();
    }

    // Override render
    render(entity: DraftEntity): void {
        super.render(entity, () => {
        });
        if (this.konvaGroup) {
            const group = this.konvaGroup.findOne(`#${entity.identifier}`) as Konva.Group;
            if (group) {
                // Drafts are not interactive on canvas (no click/drag/transform)
                // Controlled only via UI
                group.draggable(false);
                group.listening(false);
            }
        }
    }


    public refreshTransformer(): void {
        // No transformer for drafts
    }

    private updateTransformer(): void {
        // No transformer for drafts
    }

    public removeAll(): void {
        const all = [...this.entities.items];
        all.forEach(e => {
            this.deleteEntity(e.identifier);
        });
        // this.destroyTransformer(); // Removed
        this.konvaGroup?.getLayer()?.batchDraw();
    }

    private getSelectedEntity(): DraftEntity | null {
        // Strict Single Draft Mode
        if (this.entities.items.length > 0) {
            return this.entities.items[0];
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
            group.getLayer()?.batchDraw();
        }
    }

    public rotateSelected(angle: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        const newRot = (entity.rotation - angle) % 360;
        entity.updateDraftData({ rotation: newRot });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('.draft-image') as Konva.Image || group?.findOne('Image') as Konva.Image;

        if (image) {
            image.rotation(newRot);
            group?.getLayer()?.batchDraw();
        }
    }

    public scaleSelected(factor: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        // Reset scale to 1 (or -1 for Y flip if needed) and apply to width/height
        const newWidth = entity.width * factor;
        const newHeight = entity.height * factor;

        // Keep scaleX/scaleY consistent (usually 1 and -1/1)
        // Here we just update dimensions and assume scale is structural.
        // Actually, DraftEntity constructor sets scaleY = -1 often.
        // Let's just update width/height and keep existing scale.

        entity.updateDraftData({ width: newWidth, height: newHeight });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('.draft-image') as Konva.Image || group?.findOne('Image') as Konva.Image;
        if (image) {
            image.width(newWidth);
            image.height(newHeight);
            // Center update
            image.offsetX(newWidth / 2);
            image.offsetY(newHeight / 2);
            group?.getLayer()?.batchDraw();
        }
    }

    public setOpacitySelected(opacity: number): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        const val = Math.max(0, Math.min(1, opacity / 100));
        entity.updateDraftData({ opacity: val });

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('.draft-image') as Konva.Image || group?.findOne('Image') as Konva.Image;
        if (image) {
            image.opacity(val);
            group?.getLayer()?.batchDraw();
        }
    }

    public setVisibleSelected(visible: boolean): void {
        const entity = this.getSelectedEntity();
        if (!entity) return;

        // entity.updateDraftData({ visible: visible }); // Nếu DraftEntity có thuộc tính visible

        const group = this.konvaGroup?.findOne(`#${entity.identifier}`) as Konva.Group;
        const image = group?.findOne('.draft-image') as Konva.Image || group?.findOne('Image') as Konva.Image;
        if (image) {
            image.visible(visible);
            group?.getLayer()?.batchDraw();
        }
    }

    public getSelectedOpacity(): number {
        const entity = this.getSelectedEntity();
        return entity ? (entity.opacity * 100) : 100;
    }

    public hasEntities(): boolean {
        return this.entities.items.length > 0;
    }
}

