// src/modules/FloorPlan/models/ArchitecturalElement.ts
import * as THREE from 'three';
import { MetaData } from '../../types/Data';
export interface ElementData {
  id: string;
  // Add 09/11/2025
  name?: string;
  // End Add 09/11/2025
  identifier: string;
  category: Record<string, unknown>;
  story: string;
  parentIdentifier?: string;
  transform: number[] | Float32Array;
  dimensions?: number[];
  x?: number;
  y?: number;
  imagePath?: string;
  stairType?: string;
  meta: MetaData;
  spec_master_id: any;
}

export interface RawDimensions {
  d1: number;
  d2: number;
  d3: number;
}

export class ArchitecturalElement {
  identifier: string;
  id: string;
  category: string;
  story: string;
  parentIdentifier: string | null;
  transform: THREE.Matrix4;
  type: string;
  meta: MetaData;
  spec_master_id: any;
  protected _rawDimensions: RawDimensions;

  constructor(data: ElementData) {
    this.id = data.id;
    this.identifier = data.identifier;
    this.category = Object.keys(data.category)[0];
    this.story = data.story;
    this.parentIdentifier = data.parentIdentifier || null;
    this.transform = new THREE.Matrix4().fromArray(data.transform);
    this.type = Object.keys(data.category)[0];
    const [d1, d2, d3] = data.dimensions || [0, 0, 0];
    this._rawDimensions = { d1, d2, d3 };
    this.meta=data.meta;
    this.spec_master_id= data.spec_master_id;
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
  rotate(angleDegrees: number): void {
    // Lưu position hiện tại
    const currentPosition = this.getPosition();

    // Lấy rotation hiện tại từ matrix
    // Rotation được lưu trong elements[8] và elements[10]
    const currentRotationRad = Math.atan2(
      this.transform.elements[8],
      this.transform.elements[10]
    );

    // Tính rotation mới (incremental)
    const newRotationRad = currentRotationRad + (angleDegrees * Math.PI) / 180;

    // Lưu scale và position trước khi update rotation
    const tempTransform = new THREE.Matrix4().copy(this.transform);
    const scale = new THREE.Vector3();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();

    // Decompose để lấy scale và position
    tempTransform.decompose(position, quaternion, scale);

    // Build lại matrix với rotation mới
    const newTransform = new THREE.Matrix4();

    // Thứ tự: Rotation -> Scale -> Translation
    // 1. Apply rotation (around Y axis for 2D floor plan)
    newTransform.makeRotationY(newRotationRad);

    // 2. Apply scale
    newTransform.scale(scale);

    // 3. Apply position (keep original position)
    newTransform.setPosition(currentPosition);
    // Update
    this.transform.copy(newTransform);
    console.log(
      `Rotated by ${angleDegrees}°: ${(currentRotationRad * 180) / Math.PI}° -> ${(newRotationRad * 180) / Math.PI}°`
    );
  }
  // End Add 09/11/2025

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
// Add 09/11/2025
export class StairElement extends ArchitecturalElement {
  name?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  thickness?: number;
  imagePath?: string;
  stairType?: string;
  constructor(data: ElementData) {
    super(data);
    this.name = data.name || '';
    this.x = data.x;
    this.y = data.y;
    this.width = this._rawDimensions.d1;
    this.height = this._rawDimensions.d3;
    this.thickness = this._rawDimensions.d2;
    this.imagePath = (data as any).imagePath;
    this.stairType = (data as any).stairType;
  }
}
// End Add 09/11/2025
