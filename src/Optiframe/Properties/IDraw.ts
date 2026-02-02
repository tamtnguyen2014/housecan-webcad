import Konva from 'konva';
export interface IDraw {
    render(scale: number): Konva.Group | null;
}

