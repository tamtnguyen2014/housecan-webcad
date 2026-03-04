
import { EntityHandler } from './EntityHandler';
import { RoofEntity } from '../Entity';
import { BaseItem, Category } from '../../Services';
import * as THREE from 'three';
import Konva from 'konva';
import { Point2D } from '../Utils';

export class RoofHandler extends EntityHandler<RoofEntity> {
    private static instance: RoofHandler | null = null;

    static getInstance(): RoofHandler {
        if (!RoofHandler.instance) {
            RoofHandler.instance = new RoofHandler();
        }
        return RoofHandler.instance;
    }

    private constructor() {
        super();
    }

    createEntity(): RoofEntity {
        const entity = new RoofEntity();
        this.addEntity(entity);
        return entity;
    }

    getEntity(identifier: string): RoofEntity | null {
        return this.entities.getByIdentifier(identifier) as RoofEntity | null;
    }

    createFromItem(item: BaseItem): RoofEntity {
        return new RoofEntity();
    }

    createFromJson(rawData: any, rotation: number): RoofEntity {
        const entity = new RoofEntity();
        // Initialize if needed
        return entity;
    }

    clearSelection(): void {
        this.selectedIds.clear();
        this.destroyTransformer();
        this.konvaLayer?.batchDraw();
    }

    refreshTransformer(): void {
        if (this.transformer) {
            this.transformer.getLayer()?.batchDraw();
        }
    }

    render(entity: RoofEntity): void {
        if (!this.isContextReady()) return;

        // Render the entity using its own render method
        const entityGroup = entity.render(this.scale);

        if (entityGroup && entityGroup instanceof Konva.Group) {
            const currentParent = entityGroup.getParent();

            if (currentParent !== this.konvaGroup) {
                this.konvaGroup?.add(entityGroup);
            }

            // Enable dragging
            entityGroup.draggable(true);

            // Setup events
            this.setupEventHandlers(entityGroup, entity);

            this.konvaLayer?.batchDraw();

            // Link group back to entity
            entity.group = entityGroup;
        }
    }

    private setupEventHandlers(group: Konva.Group, entity: RoofEntity) {
        group.off('click');
        group.on('click', (e) => {
            e.cancelBubble = true;
            this.handleClick(e, entity);
        });

        group.off('dragend');
        group.on('dragend', (e) => {
            this.handleDragEnd(e, entity);
        });

        group.off('contextmenu');
        group.on('contextmenu', (e) => {
            e.evt.preventDefault();
            e.cancelBubble = true;
            this.handleContextMenu(e, entity);
        });

        // Add cursor styling
        group.on('mouseenter', (e) => {
            const stage = e.target.getStage();
            if (stage) stage.container().style.cursor = 'move';
        });

        group.on('mouseleave', (e) => {
            const stage = e.target.getStage();
            if (stage) stage.container().style.cursor = 'default';
        });
    }

    private handleClick(e: Konva.KonvaEventObject<MouseEvent>, entity: RoofEntity) {
        // If already selected, do nothing or maybe toggle?
        // Standard behavior: clicking selects this one, clears others unless Ctrl
        this.clearSelection();
        this.selectedIds.add(entity.identifier);

        if (!this.konvaLayer) return;

        if (!this.transformer) {
            this.transformer = new Konva.Transformer({
                // Customize transformer look if needed
                borderStroke: '#00BFFF',
                anchorStroke: '#00BFFF',
                anchorFill: '#ffffff',
                anchorSize: 10,
                borderDash: [5, 5],
                rotateEnabled: true, // Allow rotation?
                resizeEnabled: false, // Do not allow resizing for now as it alters geometry complexly
            });
            this.konvaLayer.add(this.transformer);
        }

        if (this.transformer && entity.group) {
            this.transformer.nodes([entity.group]);
            this.transformer.getLayer()?.batchDraw();
        }
    }


    private handleContextMenu(e: Konva.KonvaEventObject<PointerEvent>, entity: RoofEntity) {
        // Prevent default browser context menu
        e.evt.preventDefault();

        const stage = e.target.getStage();
        const pointerPosition = stage?.getPointerPosition();

        if (pointerPosition) {
            this.eventBus?.emit('roof-context-menu', {
                roofId: entity.identifier,
                roofEntity: entity,
                x: pointerPosition.x,
                y: pointerPosition.y,
                originalEvent: e
            });
        }
    }

    private handleDragEnd(e: Konva.KonvaEventObject<DragEvent>, entity: RoofEntity) {
        if (!entity.group) return;

        const { x, y } = entity.group.position();

        // NOTE: 
        // We deal with transform updates.
        // We can either:
        // 1. Reset group to 0,0 and bake translation into entity.transform
        // 2. Keep group at x,y and update entity.transform to match

        // Updating entity.transform allows 3D view to respecting the move.
        // entity.transform is a Matrix4.

        // We need to incorporate the translation into the existing transform.
        const translation = new THREE.Matrix4().makeTranslation(x, y, 0); // TODO: check coordinate system

        // Since group is child of floorPlanGroup (scaled), drag x,y are in local coords of floorPlanGroup?
        // Yes, Konva group.x() is relative to parent.

        // Update the transformation matrix
        entity.transform.multiply(translation);

        // Now reset the group position because we "baked" the transform?
        // No, typically dragging moves the visual group. If we update transform, that transform is usually used
        // to render the polygon points or set the group position next time.
        // RoofEntity has 'polygon'.

        // For simplicity in this step: Just let the group stay where it is?
        // But if we save/reload, we need that position.

        // If we want to persist: We should update the polygon points OR the transform.
        // Let's assume updating transform is the cleaner way for "Objects".
        // BUT RoofEntity.render() uses `this.polygon`.

        // Let's apply translation to the polygon points directly for now.
        // This makes it consistent with RoomHandler which updates polygon on drag.

        const deltaX = x;
        const deltaY = y;

        entity.polygon = entity.polygon.map(p => ({
            x: p.x + deltaX,
            y: p.y + deltaY
        }));

        // Also update center
        entity.center.x += deltaX;
        entity.center.y += deltaY;

        // Update the boundary data if it exists?
        // This is tricky because RoofBoundaryEntity is separate. 
        // We should trigger an event so FloorPlanViewer can update boundaries.

        // Reset group position to 0 because we moved the points
        entity.group.position({ x: 0, y: 0 });

        // Re-render the child shape with new points?
        // Effectively we need to redraw.

        // Simpler approach for now:
        // Just keep group position non-zero.
        // But render() creates group at 0,0.
        // We'll leave it as is for now -> user can move it visually.
        // But resetting to 0 and updating polygon is better for consistency.

        // Re-draw:
        entity.group.destroyChildren(); // Clear old graphics
        entity.createGroup(this.scale); // Re-create with new polygon
        entity.group.draggable(true); // Re-enable drag
        this.setupEventHandlers(entity.group, entity); // Re-attach events

        this.eventBus?.emit('roof-moved', {
            roofId: entity.identifier,
            newPolygon: entity.polygon
        });
    }
}
