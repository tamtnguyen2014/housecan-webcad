import { IStructure } from "../Interfaces";
import { StructureItem } from "../../Services";
import { BaseEntity } from "./BaseEntity";
import { Point2D } from "../Utils";
import { IGroupEntity } from "../Properties";
import Konva from "konva";
import * as THREE from 'three';
import { createGroup } from "../../FloorPlan/presentation/drawing/DrawingHelper";

/**
 * StructureEntity
 * - Đại diện cho các structure entities (pillar, beam, ...)
 * - Structure không có width/height như các facility khác
 */
export class StructureEntity extends BaseEntity implements IStructure, IGroupEntity {
  center: Point2D = { x: 0, y: 0 };
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  rotation: number | null = null;
  parentIdentifier: string = '';
  project_room_id: number | null = null;
  parent: any | null = null;
  width: number = 0;
  height: number = 0;

  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: StructureItem) {
    super.setEntityByItem(item);
    // Structure items may have different properties, adjust as needed
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Create Konva.Group cho structure entity
   */
  createGroup(scale: number): void {
    const width = this.width || 200;
    const height = this.height || 300;

    if (this.group && this.group.getParent()) {
      return;
    }

    const group = createGroup({
      id: this.id,
      category: this.category,
      x: this.center.x,
      y: this.center.y,
      width,
      height,
      scale,
      imagePath: this.imagePath,
      identifier: this.identifier,
      listening: true,
      draggable: true,
    });

    this.group = group;
  }

  /**
   * Render structure entity và trả về Konva.Group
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

