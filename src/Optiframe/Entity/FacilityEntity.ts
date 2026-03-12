import { IFacility, IEntity } from "../Interfaces";
import { BaseEntity } from "./BaseEntity";
import { FacilityItem } from "../../Services";
import { IGroupEntity } from "../Properties";
import { Point2D } from "../Utils";
import Konva from "konva";
import * as THREE from 'three';
import { createGroup } from '../Utils/DrawingUtils';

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
  project_room_id: string | null = null;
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

  setRotation(rotation: number): void {
    this.rotation = rotation;
  }

  // ============================================================================
  // Rendering
  // ============================================================================

  /**
   * Create Konva.Group cho facility entity
   * - Nếu group đã tồn tại và đã được add vào parent, reuse và update position
   * - Nếu chưa có, tạo group mới sử dụng createGroup từ DrawingHelper
   */
  createGroup(scale: number, callback?: () => void): void {
    // Customize default dimensions based on category
    let defaultWidth = 200;
    let defaultHeight = 300;

    // For Fitting/Window, default height (thickness) should be small (like wall thickness)
    if (this.category === 'fitting' || this.category === 'window' || (this.category as any) === 'door') {
      defaultWidth = 100;
      defaultHeight = 10; // Default wall thickness
    }

    const width = this.width || defaultWidth;
    const height = this.height || defaultHeight;
    // ✅ Nếu group đã tồn tại và đã được add vào parent, reuse group
    // Không cần update position vì position đã được update khi drag (trong dragend handler)
    // Nếu position thay đổi từ bên ngoài, sẽ tạo group mới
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
      rotate: this.rotation || 0,
    }, callback);

    this.group = group;
  }

  /**
   * Render facility entity và trả về Konva.Group
   * - Gọi createGroup() để tạo hoặc reuse group
   */
  render(scale: number, callback?: () => void): Konva.Group | null {
    this.createGroup(scale, callback);
    return this.group;
  }

  // ============================================================================
  // Transform & Position Updates
  // ============================================================================

  /**
   * Lấy vị trí center hiện tại của entity
   * @returns Point2D - Vị trí center của entity
   */
  getPosition(): Point2D {
    return this.center;
  }

  /**
   * Update transform và rotation từ Konva group position
   * Tự động lấy position và rotation từ this.group hoặc từ group được truyền vào
   * @param group - Konva.Group (optional, nếu không có thì dùng this.group)
   */
  updateTransformAndRotation(group?: Konva.Group): void {
    const targetGroup = group || this.group;
    if (!targetGroup) {
      console.warn('[FacilityEntity] Cannot update transform: group is null');
      return;
    }

    // Lấy vị trí và rotation từ group
    const x = targetGroup.x();
    const y = targetGroup.y();
    let rotation = targetGroup.rotation();
    const imageGroup = targetGroup.findOne('.facility-image') as Konva.Rect;
    if (imageGroup) {
      rotation = (-rotation + imageGroup.rotation()) % 360;
      if (rotation > 180) {
        rotation -= 360;
      } else if (rotation <= -180) {
        rotation += 360;
      }
    }
    // Update center position
    this.center = { x, y };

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
        let radian = THREE.MathUtils.degToRad(-rotation);
        if (imageGroup) {
          radian = THREE.MathUtils.degToRad(rotation);
        }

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
