import { Point } from './RoomData';
import Konva from 'konva';
export interface PlaceableConfig {
  name: string;
  imagePath?: string;
  width: number;
  height: number;
  previewColor?: string;
  eventName: string;
  createDataCallback: (pos: Point) => any;
  previewGroupFactory?: (
    pos: Point,
    width: number,
    height: number
  ) => Konva.Group;
  customPreviewFactory?: (
    group: Konva.Group,
    currentPos: Point,
    width: number,
    height: number
  ) => void;
}
