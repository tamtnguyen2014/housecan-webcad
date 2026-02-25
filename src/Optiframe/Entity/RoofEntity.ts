
import { BaseEntity } from './BaseEntity';
import { IGroupEntity } from '../Properties';
import { Point2D } from '../Utils';
import { Category } from '../../Services/DataTypes/Category';
import Konva from 'konva';
import { MathUtils } from '../Utils/MathUtils';

import * as THREE from 'three';

export class RoofEntity extends BaseEntity implements IGroupEntity {
    polygon: Point2D[] = [];
    group: Konva.Group | null = null;
    transform: THREE.Matrix4 = new THREE.Matrix4();
    rotation: number | null = null;

    // Specific roof properties
    roofStyle: string = 'hip';
    overhang: number = 0;          // General overhang for hip/flat/shed styles (mm)
    rise: number = 1000;
    run: number = 2000;
    shedDirection?: 'down' | 'up' | 'right' | 'left';

    // Gable-specific overhang properties (mm)
    eaveOverhang: number = 0;      // Hiên: Overhang on the long sides (eave edges)
    gableOverhang: number = 0;     // Hồi: Overhang at the short ends (gable edges)

    constructor() {
        super();
        this.category = Category.ROOF;
        this.name = 'Roof';
    }

    setPolygon(polygon: Point2D[]): void {
        this.polygon = polygon;
        this.center = MathUtils.calculateCenter(polygon);
    }

    createGroup(scale: number): void {
        if (this.group) {
            this.group.destroyChildren();
        } else {
            this.group = new Konva.Group({
                id: this.identifier,
                name: `${this.identifier}_roof_group`,
                draggable: false // Roof entities are locked by default as per requirement
            });
        }

        // Transform points for rendering if needed, similar to RoomEntity
        // For now, assuming polygon points are in model space and we draw them directly or via scale
        // Note: RoomEntity applies specific transforms. Here we keep it simple first.

        const polygonPoints = this.polygon.flatMap(p => [p.x, p.y]);

        const roofShape = new Konva.Line({
            points: polygonPoints,
            fill: '#E0E0E0',
            stroke: '#757575',
            strokeWidth: 2 / scale,
            closed: true,
            listening: true,
            name: 'roof-polygon',
            opacity: 0.5
        });

        this.group.add(roofShape);

        // Position text label
        const label = new Konva.Text({
            x: this.center.x,
            y: this.center.y,
            text: 'Roof',
            fontSize: 14 / scale,
            fill: '#333',
            align: 'center',
            verticalAlign: 'middle',
            scaleY: -1
        });

        label.offsetX(label.width() / 2);
        label.offsetY(label.height() / 2);

        this.group.add(label);
    }

    render(scale: number): Konva.Group | null {
        this.createGroup(scale);
        return this.group;
    }
}
