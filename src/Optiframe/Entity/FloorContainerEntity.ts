import { Category } from '../../Services';
import { BaseEntity } from './BaseEntity';
import { EntityCollection } from './EntityCollection';
import { RoomEntity } from './RoomEntity';
import { IGroupEntity } from '../Properties';
import { IFloorContainer } from '../Interfaces';
import { IEntity, IEntityCollection } from '../Interfaces';
import { Point2D, MathUtils } from '../Utils';
import Konva from 'konva';
import * as THREE from 'three';

/**
 * FloorContainerEntity
 * - Đại diện cho container bao phủ toàn bộ floor plan (bounding box của tất cả rooms)
 * - Được sử dụng để tính toán và hiển thị vùng bao phủ của toàn bộ các phòng
 */
export class FloorContainerEntity extends BaseEntity implements IFloorContainer {
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  center: Point2D = { x: 0, y: 0 };
  rotation: number | null = null;
  entities: IEntityCollection<IEntity> = new EntityCollection<IEntity>();

  // Bounding box properties
  minX: number = 0;
  minY: number = 0;
  maxX: number = 0;
  maxY: number = 0;
  width: number = 0;
  height: number = 0;

  // Polygon từ bounding box (4 điểm tạo thành hình chữ nhật)
  polygon: Point2D[] = [];

  // Visual properties
  fillColor: string = '#eaf3e3b0'; // Background color với alpha b0
  strokeColor: string = '#89b985'; // Border color
  strokeWidth: number = 1; // Base stroke width (sẽ chia cho scale khi render)

  // Zoom percentage (1.0 = 100%, 1.1 = 110%, 0.9 = 90%)
  zoomPercentage: number = 1.2; // Mặc định phóng to 10%

  // Scale để tính stroke width
  scale: number = 100; // Default scale

  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
    this.category = Category.FLOOR_CONTAINER;
    this.name = 'Floor Container';
    this.id = 0;
    // ID sẽ là UUID tự động từ BaseEntity constructor
  }

  // ============================================================================
  // Bounding Box Management
  // ============================================================================

  /**
   * Set bounding box từ min/max values
   */
  setBoundingBox(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    this.minX = minX;
    this.minY = minY;
    this.maxX = maxX;
    this.maxY = maxY;
    this.width = maxX - minX;
    this.height = maxY - minY;

    // Tính center
    this.center = {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2,
    };

    // Tạo polygon từ bounding box (4 điểm hình chữ nhật)
    this.polygon = [
      { x: minX, y: minY }, // Bottom-left
      { x: maxX, y: minY }, // Bottom-right
      { x: maxX, y: maxY }, // Top-right
      { x: minX, y: maxY }, // Top-left
    ];

    // Update transform để center tại center của bounding box
    this.transform = MathUtils.createIdentityTransform();
    this.transform.setPosition(
      new THREE.Vector3(this.center.x, 0, -this.center.y)
    );
  }

  /**
   * Set bounding box từ object
   */
  setBoundingBoxFromObject(boundingBox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width?: number;
    height?: number;
  }): void {
    this.setBoundingBox(
      boundingBox.minX,
      boundingBox.minY,
      boundingBox.maxX,
      boundingBox.maxY
    );
  }

  /**
   * Get bounding box object
   */
  getBoundingBox(): {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  } {
    return {
      minX: this.minX,
      minY: this.minY,
      maxX: this.maxX,
      maxY: this.maxY,
      width: this.width,
      height: this.height,
    };
  }

  /**
   * Zoom bounding box theo phần trăm từ center
   * @param percentage - Tỷ lệ zoom (1.0 = 100%, 1.1 = 110%, 0.9 = 90%)
   */
  zoomBoundingBox(percentage: number): void {
    if (this.width === 0 || this.height === 0) {
      console.warn('[FloorContainerEntity] Cannot zoom: bounding box is empty');
      return;
    }

    // Lưu center hiện tại
    const centerX = this.center.x;
    const centerY = this.center.y;

    // Tính width và height mới
    const newWidth = this.width * percentage;
    const newHeight = this.height * percentage;

    // Tính lại min/max từ center và width/height mới
    const newMinX = centerX - newWidth / 2;
    const newMinY = centerY - newHeight / 2;
    const newMaxX = centerX + newWidth / 2;
    const newMaxY = centerY + newHeight / 2;

    // Cập nhật bounding box
    this.setBoundingBox(newMinX, newMinY, newMaxX, newMaxY);
  }

  /**
   * Tính bounding box từ room entities trong this.entities
   * Gom tất cả points đã transform vào một list, sau đó dùng MathUtils.calculateBoundingBoxFromPoints()
   * @param isScanData - Nếu true: chỉ lấy rooms có isScanData = true, nếu false: lấy toàn bộ rooms
   * @returns true nếu tính và set bounding box thành công
   */
  calculateBoundingBox(isScanData: boolean = true): boolean {
    // Lấy tất cả room entities từ this.entities
    const allRooms = this.entities.getByCategory(Category.ROOM) as RoomEntity[] | undefined;

    if (!allRooms || allRooms.length === 0) {
      console.warn('[FloorContainerEntity] No room entities found in this.entities');
      return false;
    }

    // Lọc rooms dựa trên isScanData parameter
    const roomsToCalculate = isScanData
      ? allRooms.filter((room) => room.isScanData === true)
      : allRooms;

    if (roomsToCalculate.length === 0) {
      console.warn(
        `[FloorContainerEntity] No ${isScanData ? 'scan data' : ''} rooms found`
      );
      return false;
    }

    // Gom tất cả points đã transform vào một list
    // Sử dụng getPolygonPoints() giống như khi merge phòng để đảm bảo tính nhất quán
    // getPolygonPoints() đã trả về world coordinates (đã transform rồi)
    const allTransformedPoints: Point2D[] = [];

    for (const room of roomsToCalculate) {
      // Chỉ lấy polygon từ room đã được render (có group)
      // getPolygonPoints() đã transform sẵn rồi, không cần transform lại
      if (!room.group) {
        continue; // Bỏ qua room chưa được render
      }

      const roomWorldPoints = room.getPolygonPoints();
      if (!roomWorldPoints || roomWorldPoints.length === 0) {
        continue; // Bỏ qua room không có polygon
      }

      // Thêm tất cả points vào danh sách chung (đã là world coordinates rồi)
      allTransformedPoints.push(...roomWorldPoints);
    }

    // Kiểm tra xem có points nào không
    if (allTransformedPoints.length === 0) {
      console.warn('[FloorContainerEntity] No valid polygon points found in rooms');
      return false;
    }

    // Sử dụng MathUtils để tính bounding box từ tất cả points
    const boundingBox = MathUtils.calculateBoundingBoxFromPoints(allTransformedPoints);

    // Set bounding box
    this.setBoundingBox(boundingBox.minX, boundingBox.minY, boundingBox.maxX, boundingBox.maxY);

    // Áp dụng zoom nếu có
    if (this.zoomPercentage !== 1.0) {
      this.zoomBoundingBox(this.zoomPercentage);
    }

    return true;
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: any): void {
    // FloorContainer không cần set từ item
    // Chỉ cần set bounding box trực tiếp
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Create Konva.Group cho floor container
   */
  createGroup(scale: number): void {
    // Nếu group đã tồn tại và đã được add vào parent, reuse
    if (this.group && this.group.getParent()) {
      return;
    }

    // Tạo group mới
    const group = new Konva.Group({
      id: this.identifier,
      name: 'floor-container-group',
      x: this.center.x,
      y: this.center.y,
      listening: false, // Không cần xử lý events
      draggable: false,
      opacity: 1, // Có thể điều chỉnh opacity nếu cần
    });

    // Tạo rectangle từ bounding box
    // Rectangle được vẽ từ center, nên cần offset về góc dưới-trái
    // const rect = new Konva.Rect({
    //   name: 'floor-container-rect',
    //   x: -this.width / 2, // Offset từ center về góc dưới-trái
    //   y: -this.height / 2, // Offset từ center về góc dưới-trái
    //   width: this.width,
    //   height: this.height,
    //   fill: this.fillColor, // Background color
    //   stroke: this.strokeColor, // Border color
    //   strokeWidth: this.strokeWidth / scale, // Stroke width chia cho scale
    //   listening: false,
    // });

    // group.add(rect);
    this.group = group;
  }

  /**
   * Render floor container entity và trả về Konva.Group
   */
  render(scale: number): Konva.Group | null {
    if (this.width === 0 || this.height === 0) {
      console.warn('[FloorContainerEntity] Cannot render: bounding box is empty');
      return null;
    }

    // Lưu scale để dùng trong updateBoundingBox()
    this.scale = scale;
    this.createGroup(scale);
    return this.group;
  }

  /**
   * Update bounding box và re-render
   */
  updateBoundingBox(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number
  ): void {
    this.setBoundingBox(minX, minY, maxX, maxY);

    // Update group nếu đã được tạo
    if (this.group) {
      // Update position
      this.group.position({ x: this.center.x, y: this.center.y });

      // Update rectangle
      const rect = this.group.findOne('.floor-container-rect') as Konva.Rect;
      if (rect) {
        rect.x(-this.width / 2);
        rect.y(-this.height / 2);
        rect.width(this.width);
        rect.height(this.height);
        // Cập nhật fill và stroke với màu mới
        rect.fill(this.fillColor);
        rect.stroke(this.strokeColor);
        rect.strokeWidth(this.strokeWidth / this.scale); // Stroke width chia cho scale
      }
    }
  }
}

