
import { BaseEntity } from './BaseEntity';
import { IGroupEntity } from '../Properties';
import { Category } from '../../Services/DataTypes/Category';
import Konva from 'konva';
import { Point2D } from '../Utils';

export interface RoofBoundaryData {
    roofId: string;
    redLine: { points: number[], stroke: string } | null;
    blueLine: { points: number[], stroke: string } | null;
    ridgeLine: { points: number[], stroke: string } | null;
    hipLines: Array<{ points: number[], stroke: string }> | null;
    faces?: Array<{ points: Point2D[], edgeIndex: number }>;
    shedArrow: { x: number, y: number, rotation: number, points: number[] } | null;
}

import * as THREE from 'three';

export class RoofBoundaryEntity extends BaseEntity implements IGroupEntity {
    group: Konva.Group | null = null;
    transform: THREE.Matrix4 = new THREE.Matrix4();
    rotation: number | null = null;
    data: RoofBoundaryData | null = null;

    constructor(data?: RoofBoundaryData) {
        super();
        this.category = Category.ROOF_BOUNDARY;
        this.name = 'RoofBoundary';
        if (data) {
            this.setBoundaryData(data);
        }
    }

    setBoundaryData(data: RoofBoundaryData) {
        this.data = data;
    }

    createGroup(scale: number): void {
        if (this.group) {
            this.group.destroyChildren();
        } else {
            this.group = new Konva.Group({
                id: this.identifier,
                name: 'roof-boundary-group',
                draggable: false // Locked
            });
        }

        const group = this.group;
        const data = this.data;
        if (!data) return;

        // Draw Filled Shape (using Red Line / Outer Boundary)
        if (data.redLine) {
            const filledShape = new Konva.Line({
                points: data.redLine.points,
                fill: 'rgba(255, 23, 68, 0.1)',
                closed: true,
                listening: false, // Don't block events to underlying RoofEntity
                name: 'roof-fill'
            });
            group.add(filledShape);
        }

        // Draw Blue Line (Inner/Original)
        if (data.blueLine) {
            const blueLine = new Konva.Line({
                points: data.blueLine.points,
                stroke: data.blueLine.stroke || '#00BFFF',
                strokeWidth: 4 / scale,
                closed: true,
                listening: false,
                opacity: 0.8,
                name: 'blue-line'
            });
            group.add(blueLine);
        }

        // Draw Red Line (Outer)
        if (data.redLine) {
            const redLine = new Konva.Line({
                points: data.redLine.points,
                stroke: data.redLine.stroke || '#FF1744',
                strokeWidth: 4 / scale,
                closed: true,
                listening: false,
                opacity: 0.9,
                name: 'red-line'
            });
            group.add(redLine);
        }

        // Draw Ridge Line
        if (data.ridgeLine) {
            const ridge = new Konva.Line({
                points: data.ridgeLine.points,
                stroke: data.ridgeLine.stroke || '#00C853', // Green
                strokeWidth: 5 / scale,
                lineCap: 'round',
                listening: false,
                name: 'ridge-line'
            });
            group.add(ridge);
        }

        // Draw Hip Lines
        if (data.hipLines) {
            data.hipLines.forEach((line, index) => {
                const hip = new Konva.Line({
                    points: line.points,
                    stroke: line.stroke || '#FF6B00', // Orange
                    strokeWidth: 3 / scale,
                    dash: [10 / scale, 5 / scale], // scale based dashes
                    opacity: 0.85,
                    listening: false,
                    name: `hip-line-${index}`
                });
                group.add(hip);
            });
        }

        // Draw Shed Arrow
        if (data.shedArrow) {
            const arrow = new Konva.Arrow({
                x: data.shedArrow.x,
                y: data.shedArrow.y,
                points: data.shedArrow.points,
                pointerLength: 0.1, // Fixed value from original code (check scale!)
                pointerWidth: 0.1,
                fill: '#1976D2',
                stroke: '#1976D2',
                strokeWidth: 3 / scale,
                rotation: data.shedArrow.rotation,
                listening: true,
                name: 'shed-direction-arrow',
            });
            group.add(arrow);
        }
    }

    render(scale: number): Konva.Group | null {
        this.createGroup(scale);
        return this.group;
    }
}
