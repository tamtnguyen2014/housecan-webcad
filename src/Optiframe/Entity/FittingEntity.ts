import { IFitting } from "../Interfaces";
import { FittingItem } from "../../Services";
import { FacilityEntity } from "./FacilityEntity";
import { Point2D } from "../Utils";
import Konva from "konva";
import * as THREE from 'three';

/**
 * FittingEntity
 * - Đại diện cho các facility loại FITTING (door, window, ...)
 * - Entity chỉ được tạo khi user click vào canvas (có position thật)
 * - Preview group được tạo trực tiếp từ createGroup (không qua entity)
 */
export class FittingEntity extends FacilityEntity implements IFitting {
  // ============================================================================
  // Constructor & Initialization
  // ============================================================================

  constructor() {
    super();
  }

  // ============================================================================
  // Entity Setup
  // ============================================================================

  setEntityByItem(item: FittingItem) {
    super.setEntityByItem(item);
  }

  // ============================================================================
  // Position Management
  // ============================================================================

  /**
   * Set vị trí cho entity (chỉ dùng khi tạo entity thật từ click)
   */
  setPosition(position: Point2D): void {
    this.center = position;
  }
  setRotation(rotation: number): void {
    this.rotation = rotation;
  }

  
  updateTransformAndRotation(group?: Konva.Group): void {
      const targetGroup = group || this.group;
      if (!targetGroup) {
        console.warn('[FacilityEntity] Cannot update transform: group is null');
        return;
      }
  
      // Lấy vị trí và rotation từ group
      const x = targetGroup.x();
      const y = targetGroup.y();
      const groupRotation = targetGroup.rotation();
      const rect = targetGroup.findOne('.main_rect') as Konva.Rect;
      let rotation = (-groupRotation + rect.rotation()) % 360;
      if (rotation > 180) {
        rotation -= 360;
      } else if (rotation <= -180) {
        rotation += 360;
      }
      // Update center position
      this.center = { x: x*100, y: -y*100 };
  
      // Update transform if exists
      if (this.transform) {
        const position = new THREE.Vector3(x, 0, y);
  
        if (typeof this.transform.compose === 'function' && typeof this.transform.decompose === 'function') {
          const scale = new THREE.Vector3();
          const tempPos = new THREE.Vector3();
          const tempQuat = new THREE.Quaternion();
  
          // Decompose to get current scale
          this.transform.decompose(tempPos, tempQuat, scale);
  
          // Convert rotation (degrees) to quaternion (Y-axis)
          // Konva rotation is in degrees. -rotation for CCW Y-axis rotation logic
          const radian = THREE.MathUtils.degToRad(rotation);
          const quaternion = new THREE.Quaternion();
          quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), radian);
  
          this.transform.compose(position, quaternion, scale);
        } else if (typeof this.transform.setPosition === 'function') {
          this.transform.setPosition(position);
        } else if (Array.isArray(this.transform)) {
          this.transform[12] = x;
          this.transform[14] = y;
        } else if (this.transform.elements) {
          this.transform.elements[12] = x;
          this.transform.elements[14] = y;
        }
      }
  
  
      // Update rotation
      this.rotation = rotation;
    }
}
