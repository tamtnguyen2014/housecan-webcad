import { IMetaData } from './IMetaData';

export interface IDraft {
    id: number;
    identifier: string;
    x: number;
    y: number;
    width: number;
    height: number;
    imageUrl: string;
    rotation?: number;
    scaleX?: number;
    scaleY?: number;
    opacity?: number;
    meta: IMetaData;
}
