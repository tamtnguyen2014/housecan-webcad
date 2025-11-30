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
   * Render facility entity và trả về Konva.Group
   * - Sử dụng cùng logic với createGroup + addFacilityGroup
   * - center (x, y) được dùng làm position gốc
   */
  render(scale: number): Konva.Group | null {
    const width = this.width || 200;
    const height = this.height || 300;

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
    console.log('[FACILITY] FacilityEntity render: group=', this.group);
    return this.group;
  }
}