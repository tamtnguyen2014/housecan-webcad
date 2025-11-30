import { IFacility } from "../Interfaces/IFacility";
import { BaseEntity } from "./BaseEntity";
import { IEntity } from "../Interfaces/IEntity";
import { FacilityItem } from "@/src/Services";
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

  constructor() {
    super();
  }

  setEntityByItem(item: FacilityItem) {
    super.setEntityByItem(item);
    this.width = item.width;
    this.height = item.height;
  }

  /**
   * Create Konva.Group cho facility entity
   * - Nếu group đã tồn tại và đã được add vào parent, reuse và update position
   * - Nếu chưa có, tạo group mới sử dụng createGroup từ DrawingHelper
   */
  createGroup(scale: number): Konva.Group {
    const width = this.width || 200;
    const height = this.height || 300;

    // ✅ Nếu group đã tồn tại và đã được add vào parent, reuse và update position
    if (this.group && this.group.getParent()) {
      // Update position từ center
      this.group.x(this.center.x);
      this.group.y(this.center.y);
      console.log('[FACILITY] FacilityEntity createGroup: reused existing group, updated position:', {
        identifier: this.identifier,
        center: this.center,
        groupPosition: { x: this.group.x(), y: this.group.y() }
      });
      return this.group;
    }

    // Tạo group mới nếu chưa có hoặc chưa được add vào parent
    const group = createGroup({
      id: String(this.id || this.identifier),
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
    console.log('[FACILITY] FacilityEntity createGroup: created new group:', {
      identifier: this.identifier,
      center: this.center,
      groupPosition: { x: group.x(), y: group.y() }
    });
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