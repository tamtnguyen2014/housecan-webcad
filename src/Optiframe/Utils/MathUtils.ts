export interface IPoint{}

export interface Point2D extends IPoint {
    x: number;
    y: number;
}

export interface Point3D extends IPoint {
    x: number;
    y: number;
    z: number;
}