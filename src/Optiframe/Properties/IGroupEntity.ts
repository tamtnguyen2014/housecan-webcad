import { Point2D } from "../Utils/MathUtils";
import Konva from "konva";
export interface IGroupEntity {
    center: Point2D;
    group: Konva.Group | null;
    transform: THREE.Matrix4;
    rotation: number | null;
}