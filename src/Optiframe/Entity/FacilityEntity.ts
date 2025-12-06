import { IFacility } from "../Interfaces/IFacility";
import { BaseEntity } from "./BaseEntity";
import { IEntity } from "../Interfaces/IEntity";
import { FacilityItem } from "../../Services";
import { IGroupEntity } from "../Properties/IGroupEntity";
import { Point2D } from "../Utils/MathUtils";
import Konva from "konva";
import * as THREE from 'three';
import { createGroup } from "../../FloorPlan/presentation/drawing/DrawingHelper";

/**
 * FacilityEntity
 * - Base class cho tất cả facility entities (stair, fitting, equipment, ...)
 * - Cung cấp hàm render() dùng chung logic với addFacilityGroup / createGroup
 */
export abstract class FacilityEntity extends BaseEntity implements IFacility, IGroupEntity {
  center: Point2D = { x: 0, y: 0 };
  group: Konva.Group | null = null;
  transform: THREE.Matrix4 = new THREE.Matrix4();
  rotation: number | null = null;
  parentIdentifier: string = '';
  parent: IEntity | null = null;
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

  setEntityByItem(item: FacilityItem) {
    super.setEntityByItem(item);
    this.width = item.width;
    this.height = item.height;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Create Konva.Group cho facility entity
   * - Nếu group đã tồn tại và đã được add vào parent, reuse và update position
   * - Nếu chưa có, tạo group mới sử dụng createGroup từ DrawingHelper
   */
  createGroup(scale: number): Konva.Group {
    const width = this.width || 200;
    const height = this.height || 300;

    // ✅ Nếu group đã tồn tại và đã được add vào parent, reuse group
    // Không cần update position vì position đã được update khi drag (trong dragend handler)
    // Nếu position thay đổi từ bên ngoài, sẽ tạo group mới
    if (this.group && this.group.getParent()) {
      return this.group;
    }

    // Tạo group mới nếu chưa có hoặc chưa được add vào parent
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
    return this.group;
  }

  /**
   * Render facility entity và trả về Konva.Group
   * - Gọi createGroup() để tạo hoặc reuse group
   */
  render(scale: number): Konva.Group | null {
    return this.createGroup(scale);
  }
}