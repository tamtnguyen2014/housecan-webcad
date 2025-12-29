import { IStructure } from "../Interfaces";
import { StructureItem, Category } from "../../Services";
import { BaseEntity } from "./BaseEntity";
import { Point2D } from "../Utils";
import { IGroupEntity } from "../Properties";
import Konva from "konva";
import * as THREE from 'three';

// Constants cho Pillar
const PILLAR_STROKE_COLOR = '#000000'; // Đen
const PILLAR_FILL_COLOR = '#808080'; // Xám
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
  project_room_id: number | null = null;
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
   */
  createGroup(scale: number): void {
    // Nếu group đã tồn tại và đã được add vào parent, reuse
    if (this.group && this.group.getParent()) {
      return;
    }

    // Tạo group mới
    const group = new Konva.Group({
      id: this.identifier,
      name: 'pillar-group',
      x: this.center.x,
      y: this.center.y,
      listening: true,
      draggable: true,
    });

    // Tạo rectangle (hình vuông) với stroke đen và background xám
    // Rectangle được vẽ từ center, nên cần offset về góc trên-trái
    const rect = new Konva.Rect({
      name: 'pillar-rect',
      x: -this.width / 2, // Offset từ center về góc trên-trái
      y: -this.height / 2, // Offset từ center về góc trên-trái
      width: this.width,
      height: this.height,
      fill: PILLAR_FILL_COLOR, // Background xám
      stroke: PILLAR_STROKE_COLOR, // Stroke đen
      strokeWidth: 1 / scale, // Stroke width chia cho scale (tương tự FloorContainerEntity và Wall nodes)
      listening: true,
    });

    group.add(rect);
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
