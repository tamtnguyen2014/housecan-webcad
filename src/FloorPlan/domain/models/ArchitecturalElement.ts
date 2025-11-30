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
    this.meta = data.meta;
    this.spec_master_id = data.spec_master_id;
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
    // Nếu rotation là 0, không cần update
    if (angleDegrees === 0) {
      console.log(
        `[ARCHITECTURAL ELEMENT ROTATE] ${this.identifier}: rotation is 0, skipping update`
      );
      return;
    }

    // Lưu position hiện tại
    const currentPosition = this.getPosition();

    // Lấy rotation hiện tại từ matrix
    // Rotation được lưu trong elements[8] và elements[10]
    const currentRotationRad = Math.atan2(
      this.transform.elements[8],
      this.transform.elements[10]
    );
    const currentRotationDeg = (currentRotationRad * 180) / Math.PI;

    // Tính rotation mới (incremental)
    const newRotationRad = currentRotationRad + (angleDegrees * Math.PI) / 180;
    const newRotationDeg = (newRotationRad * 180) / Math.PI;

    // Lưu scale và position trước khi update rotation
    const tempTransform = new THREE.Matrix4().copy(this.transform);
    const scale = new THREE.Vector3();
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();

    // Decompose để lấy scale và position
    tempTransform.decompose(position, quaternion, scale);

    // Log thông tin decompose
    console.log(
      `[ARCHITECTURAL ELEMENT ROTATE DECOMPOSE] ${this.identifier}:`,
      {
        scale: {
          x: scale.x.toFixed(4),
          y: scale.y.toFixed(4),
          z: scale.z.toFixed(4),
        },
        position: {
          x: position.x.toFixed(4),
          y: position.y.toFixed(4),
          z: position.z.toFixed(4),
        },
        currentPosition: {
          x: currentPosition.x.toFixed(4),
          y: currentPosition.y.toFixed(4),
          z: currentPosition.z.toFixed(4),
        },
      }
    );

    // Build lại matrix với rotation mới
    // Sử dụng compose để đảm bảo thứ tự đúng: Translation * Rotation * Scale
    const newQuaternion = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0), // Y axis
      newRotationRad
    );

    const newTransform = new THREE.Matrix4();
    newTransform.compose(currentPosition, newQuaternion, scale);

    // Log transform trước khi update
    console.log(`[ARCHITECTURAL ELEMENT ROTATE COMPOSE] ${this.identifier}:`, {
      newRotationRad: newRotationRad.toFixed(4),
      newRotationDeg: newRotationDeg.toFixed(2),
      newTransform: {
        e0: newTransform.elements[0].toFixed(4),
        e1: newTransform.elements[1].toFixed(4),
        e2: newTransform.elements[2].toFixed(4),
        e4: newTransform.elements[4].toFixed(4),
        e5: newTransform.elements[5].toFixed(4),
        e6: newTransform.elements[6].toFixed(4),
        e8: newTransform.elements[8].toFixed(4),
        e9: newTransform.elements[9].toFixed(4),
        e10: newTransform.elements[10].toFixed(4),
        e12: newTransform.elements[12].toFixed(4),
        e13: newTransform.elements[13].toFixed(4),
        e14: newTransform.elements[14].toFixed(4),
      },
    });

    // Update transform
    this.transform.copy(newTransform);

    // Verify rotation sau khi update
    const verifyRotationRad = Math.atan2(
      this.transform.elements[8],
      this.transform.elements[10]
    );
    const verifyRotationDeg = (verifyRotationRad * 180) / Math.PI;

    console.log(`[ARCHITECTURAL ELEMENT ROTATE] ${this.identifier}:`, {
      rotateBy: `${angleDegrees}°`,
      beforeRotation: `${currentRotationDeg.toFixed(2)}°`,
      expectedRotation: `${newRotationDeg.toFixed(2)}°`,
      actualRotation: `${verifyRotationDeg.toFixed(2)}°`,
      transformElements: {
        e8: this.transform.elements[8].toFixed(4),
        e10: this.transform.elements[10].toFixed(4),
      },
      position: {
        x: currentPosition.x.toFixed(2),
        y: currentPosition.y.toFixed(2),
        z: currentPosition.z.toFixed(2),
      },
    });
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
