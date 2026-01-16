import Konva from 'konva';
import { BaseEntity } from './BaseEntity';
import { IDraft, IMetaData } from '../Properties';
import { createDraftImage } from '../Utils/DrawingUtils';
import { Category } from '../../Services';

export class DraftEntity extends BaseEntity implements IDraft {
    x: number;
    y: number;
    width: number;
    height: number;
    imageUrl: string;
    rotation: number;
    scaleX: number;
    scaleY: number;
    opacity: number;
    meta: IMetaData;

    private group: Konva.Group | null = null;

    constructor(data: IDraft) {
        super();
        this.id = data.id;
        this.identifier = data.identifier;
        this.name = data.identifier;
        this.category = Category.DRAFT;

        this.x = data.x;
        this.y = data.y;
        this.width = data.width;
        this.height = data.height;
        this.imageUrl = data.imageUrl;
        this.rotation = data.rotation ?? 0;
        this.scaleX = data.scaleX ?? 1;
        this.scaleY = (data.scaleY === 1 || data.scaleY === undefined) ? -1 : data.scaleY;
        this.opacity = data.opacity ?? 0.5;
        this.meta = data.meta;

        this.center = { x: this.x, y: this.y };
        this.metaData = data.meta as any;
    }

    render(scale: number): Konva.Group | null {
        if (this.group) {
            this.group.destroy();
        }

        this.createGroup(scale);

        return this.group;
    }

    createGroup(scale: number): void {
        // Pass 'this' as IDraft since DraftEntity now implements it
        const imageShape = createDraftImage(this, scale);

        // Create group at center position
        this.group = new Konva.Group({
            id: this.identifier,
            x: this.x,
            y: this.y,
            draggable: false, // Default to false, handler will enable if needed
            name: 'draft-group'
        });

        // Reset shape position to relative 0,0 and center it
        imageShape.x(0);
        imageShape.y(0);
        imageShape.offsetX(this.width / 2);
        imageShape.offsetY(this.height / 2);

        this.group.add(imageShape);
    }

    public updateDraftData(newData: Partial<IDraft>): void {
        Object.assign(this, newData);
        if (newData.x !== undefined || newData.y !== undefined) {
            this.center = { x: this.x, y: this.y };
        }
    }
}
