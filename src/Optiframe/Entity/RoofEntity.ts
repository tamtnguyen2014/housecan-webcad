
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
    type: string = 'existing';
    overhang: number = 0;          // General overhang for hip/flat/shed styles (mm)
    rise: number = 1000;
    run: number = 2000;
    shedDirection?: 'down' | 'up' | 'right' | 'left';

    // Gable-specific overhang properties (mm)
    eaveOverhang: number = 0;      // Hiên: Overhang on the long sides (eave edges)
    gableOverhang: number = 0;     // Hồi: Overhang at the short ends (gable edges)

    // Flat roof spec and global roof sizes
    hasParapet: boolean = false;
    parapetLength: number = 0;
    eaveHeight: number = 0;
    eaveHeightOffset: number = 0;

    // Roof materials
    finishId: number | null = null;
    substrateId: number | null = null;

    constructor() {
        super();
        this.category = Category.ROOF;
        this.name = 'Roof';
    }

    setPolygon(polygon: Point2D[]): void {
        this.polygon = polygon || [];
        this.center = MathUtils.calculateCenter(this.polygon);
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

    /**
     * Calculate the base perimeter of the roof (the wall line)
     */
    calculatePerimeter(): number {
        if (!this.polygon || this.polygon.length === 0) return 0;
        let perimeter = 0;
        for (let i = 0; i < this.polygon.length; i++) {
            const p1 = this.polygon[i];
            const p2 = this.polygon[(i + 1) % this.polygon.length];
            perimeter += Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
        }
        return perimeter;
    }

    /**
     * Calculate the base area of the roof (the floor area it covers)
     */
    calculateArea(): number {
        if (!this.polygon || this.polygon.length < 3) return 0;
        let area = 0;
        for (let i = 0; i < this.polygon.length; i++) {
            const p1 = this.polygon[i];
            const p2 = this.polygon[(i + 1) % this.polygon.length];
            area += (p1.x * p2.y) - (p2.x * p1.y);
        }
        return Math.abs(area) / 2;
    }

    /**
     * Total length of edges that are eaves (Nokide)
     * For rectangular roofs, typically the long sides if gable, or all sides if hip.
     */
    get totalEaveLength(): number {
        if (!this.polygon || this.polygon.length === 0) return 0;
        if (this.polygon.length !== 4) return this.calculatePerimeter();

        // Simple heuristic for rectangular roofs: 
        // Hip: all sides are eaves.
        // Gable: 2 sides are eaves, 2 sides are keraba (gable ends).
        if (this.roofStyle === 'gable') {
            const d1 = Math.sqrt(Math.pow(this.polygon[1].x - this.polygon[0].x, 2) + Math.pow(this.polygon[1].y - this.polygon[0].y, 2));
            const d2 = Math.sqrt(Math.pow(this.polygon[2].x - this.polygon[1].x, 2) + Math.pow(this.polygon[2].y - this.polygon[1].y, 2));
            return (d1 > d2 ? d1 : d2) * 2;
        }

        return this.calculatePerimeter();
    }

    /**
     * Total length of edges that are Keraba (gable ends)
     */
    get totalKerabaLength(): number {
        if (!this.polygon || this.polygon.length !== 4 || this.roofStyle !== 'gable') return 0;

        const d1 = Math.sqrt(Math.pow(this.polygon[1].x - this.polygon[0].x, 2) + Math.pow(this.polygon[1].y - this.polygon[0].y, 2));
        const d2 = Math.sqrt(Math.pow(this.polygon[2].x - this.polygon[1].x, 2) + Math.pow(this.polygon[2].y - this.polygon[1].y, 2));
        return (d1 > d2 ? d2 : d1) * 2;
    }

    /**
     * Calculate total roof area based on slope and overhangs in mm2
     * Formula: S_roof = [S_san + (Nokide * L_noki) + (Kerabade * L_kera)] * 1.15
     */
    get calculatedRoofArea(): number {
        const s_san = this.calculateArea(); // mm2

        if (this.roofStyle === 'flat') {
            // Mái bằng: S_roof = S_san + (L_chu_vi_mai * 0.4m)
            return s_san + (this.calculatePerimeter() * 0.400);

        } else if (this.roofStyle === 'gable') {
            // Mái chữ A (gable): sử dụng eaveOverhang (hiên) và gableOverhang (hồi)
            const nokide = this.eaveOverhang; // mm
            const kerabade = this.gableOverhang; // mm
            const l_noki = this.totalEaveLength; // mm
            const l_kera = this.totalKerabaLength; // mm

            return (s_san + (nokide * l_noki) + (kerabade * l_kera)) * 1.15;

        } else if (this.roofStyle === 'hip') {
            // Mái Nhật (hip): mái dốc 4 phía, sử dụng overhang chung thay vì eaveOverhang
            const nokide = this.overhang; // mm
            const l_noki = this.calculatePerimeter(); // mm

            return (s_san + (nokide * l_noki)) * 1.15;

        } else if (this.roofStyle === 'shed') {
            // Mái dốc 1 phía (shed): sử dụng overhang chung
            const nokide = this.overhang; // mm
            const l_noki = this.calculatePerimeter(); // mm

            return (s_san + (nokide * l_noki)) * 1.15;

        } else if (this.roofStyle === 'irimoya') {
            // Mái Nhật lai Thái (irimoya)
            const nokide = this.eaveOverhang > 0 ? this.eaveOverhang : this.overhang; // mm
            const kerabade = this.gableOverhang; // mm
            const l_noki = this.totalEaveLength; // mm
            const l_kera = this.totalKerabaLength; // mm

            return (s_san + (nokide * l_noki) + (kerabade * l_kera)) * 1.15;

        } else {
            // Fallback mặc định cho các mái khác (snow-retaining...)
            const nokide = this.overhang || this.eaveOverhang; // mm
            const kerabade = this.gableOverhang || 0; // mm
            const l_noki = this.totalEaveLength; // mm
            const l_kera = this.totalKerabaLength; // mm

            return (s_san + (nokide * l_noki) + (kerabade * l_kera)) * 1.15;
        }
    }
}
