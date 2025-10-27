// src/modules/FloorPlan/models/ArchitecturalElement.ts
import * as THREE from 'three';

export interface ElementData {
  identifier: string;
  category: Record<string, unknown>;
  story: string;
  parentIdentifier?: string;
  transform: number[] | Float32Array;
  dimensions?: number[];
  x?: number;
  y?: number;
}

interface RawDimensions {
  d1: number;
  d2: number;
  d3: number;
}

export class ArchitecturalElement {
  id: string;
  category: string;
  story: string;
  parentIdentifier: string | null;
  transform: THREE.Matrix4;
  protected _rawDimensions: RawDimensions;

  constructor(data: ElementData) {
    this.id = data.identifier;
    this.category = Object.keys(data.category)[0];
    this.story = data.story;
    this.parentIdentifier = data.parentIdentifier || null;
    this.transform = new THREE.Matrix4().fromArray(data.transform);

    const [d1, d2, d3] = data.dimensions || [0, 0, 0];
    this._rawDimensions = { d1, d2, d3 };
  }

  getPosition(): THREE.Vector3 {
    return new THREE.Vector3().setFromMatrixPosition(this.transform);
  }

  move(delta: THREE.Vector3): void {
    const translationMatrix = new THREE.Matrix4().makeTranslation(
      delta.x,
      delta.y,
      delta.z
    );
    this.transform.premultiply(translationMatrix);
  }
  rotate(
    angle: number,
    center?: THREE.Vector3,
    axis: 'x' | 'y' | 'z' = 'z'
  ): void {
    const rotationMatrix = new THREE.Matrix4();

    // Tạo matrix xoay theo trục được chọn
    switch (axis) {
      case 'x':
        rotationMatrix.makeRotationX(angle);
        break;
      case 'y':
        rotationMatrix.makeRotationY(angle);
        break;
      case 'z':
        rotationMatrix.makeRotationZ(angle);
        break;
    }

    if (center) {
      // Xoay quanh một điểm cụ thể:
      // 1. Di chuyển về gốc tọa độ
      const toOrigin = new THREE.Matrix4().makeTranslation(
        -center.x,
        -center.y,
        -center.z
      );
      // 2. Xoay
      // 3. Di chuyển trở lại
      const fromOrigin = new THREE.Matrix4().makeTranslation(
        center.x,
        center.y,
        center.z
      );

      this.transform.premultiply(toOrigin);
      this.transform.premultiply(rotationMatrix);
      this.transform.premultiply(fromOrigin);
    } else {
      // Xoay quanh gốc tọa độ
      this.transform.premultiply(rotationMatrix);
    }
  }

  /**
   * Lấy góc xoay hiện tại từ transform matrix
   * @param axis - Trục cần lấy góc xoay
   * @returns Góc xoay (radians)
   */
  getRotation(axis: 'x' | 'y' | 'z' = 'z'): number {
    const euler = new THREE.Euler().setFromRotationMatrix(this.transform);
    switch (axis) {
      case 'x':
        return euler.x;
      case 'y':
        return euler.y;
      case 'z':
        return euler.z;
    }
  }
}
