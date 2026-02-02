import { IStructure } from "../Interfaces";
import { StructureItem, Category } from "../../Services";
import { BaseEntity } from "./BaseEntity";
import { Point2D } from "../Utils";
import { IGroupEntity } from "../Properties";
import Konva from "konva";
import * as THREE from 'three';

import { createGroup } from '../Utils/DrawingUtils';

// Constants cho Pillar
const PILLAR_STROKE_COLOR = '#000000'; // Đen
const PILLAR_FILL_COLOR = 'rgba(255, 255, 255, 0.7)'; // Trắng đục
const DEFAULT_PILLAR_SIZE = 0.5; // 0.5 meters (hình vuông)

/**
 * PillarEntity
 * - Đại diện cho pillar (cột) trong floor plan
 * - Hình dạng: Hình vuông
 * - Màu sắc: Stroke đen, background xám
 * - Draggable
 */
export class PillarEntity extends BaseEntity implements IStructure, IGroupEntity {
  center: Point2D = { x: 0, y: 0 };
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  rotation: number | null = null;
  parentIdentifier: string = '';
  project_room_id: string | null = null;
  parent: any | null = null;
  width: number = DEFAULT_PILLAR_SIZE;
  height: number = DEFAULT_PILLAR_SIZE;
  color: string = PILLAR_FILL_COLOR;

  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
    this.category = Category.PILLAR;
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: StructureItem) {
    super.setEntityByItem(item);
    // Pillar có thể có width/height từ item nếu cần
    if (item.attributes?.width) {
      this.width = item.attributes.width;
    }
    if (item.attributes?.height) {
      this.height = item.attributes.height;
    }
    // Đảm bảo là hình vuông (lấy giá trị lớn hơn)
    if (this.width !== this.height) {
      const size = Math.max(this.width, this.height);
      this.width = size;
      this.height = size;
    }
    this.category = Category.PILLAR;
  }

  /**
   * Set kích thước cho pillar (hình vuông)
   */
  setSize(size: number): void {
    this.width = size;
    this.height = size;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Create Konva.Group cho pillar entity
   * Sử dụng createGroup từ DrawingUtils để đồng bộ với Preview
   */
  createGroup(scale: number): void {
    // Nếu group đã tồn tại và đã được add vào parent, reuse (chỉ check existence)
    // Lưu ý: createGroup helper sẽ tạo mới nếu chưa có
    if (this.group && this.group.getParent()) {
      return;
    }

    const group = createGroup({
      id: this.id, // Unique ID of the entity
      category: this.category, // Category.PILLAR -> sẽ kích hoạt logic createPillarGroup
      x: this.center.x,
      y: this.center.y,
      width: this.width, // TS requires number, createPillarGroup ignores it (fixed 10)
      height: this.height,
      scale: scale,
      imagePath: undefined,
      identifier: this.identifier,
      listening: true,
      draggable: true,
      rotate: this.rotation || 0
    });

    this.group = group;
  }

  /**
   * Render pillar entity và trả về Konva.Group
   */
  render(scale: number): Konva.Group | null {
    this.createGroup(scale);
    return this.group;
  }

  // ============================================================================
  // Position Management
  // ============================================================================

  /**
   * Set vị trí cho entity
   */
  setPosition(position: Point2D): void {
    this.center = position;
  }
}
