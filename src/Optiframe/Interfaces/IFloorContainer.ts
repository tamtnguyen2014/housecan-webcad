import { IEntity } from './IEntity';
import { IContainerEntity, IGroupEntity } from '../Properties';
import { Point2D } from '../Utils';

/**
 * IFloorContainer
 * - Interface cho FloorContainerEntity
 * - Đại diện cho container bao phủ toàn bộ floor plan (bounding box của tất cả rooms)
 */
export interface IFloorContainer extends IEntity, IContainerEntity, IGroupEntity {
  // Bounding box properties
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;

  // Polygon từ bounding box (4 điểm tạo thành hình chữ nhật)
  polygon: Point2D[];

  // Visual properties
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
}

