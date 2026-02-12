import { Point2D } from '../Utils';
import { RoomNode } from '../Interfaces';

export interface IUndo {
    state: State | null;
}

export interface State {
    entity?: {
        position?: { x: number, y: number };
        rotation?: number;
        dimensions?: {
            width?: number;
            height?: number;
            depth?: number;
            radius?: number;
            radiusX?: number;
            radiusY?: number;
        };
        opacity?: number;
        polygon?: Point2D[];
        nodes?: RoomNode[];
        transform?: number[];
        walls?: any[];
    }
    groupAttrs?: any;
    childrenAttrs?: any[];
}