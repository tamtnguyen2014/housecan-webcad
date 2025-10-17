// src/modules/FloorPlan/models/ArchitecturalElement.ts
import * as THREE from 'three';

export interface ElementData {
  identifier: string;
  category: Record<string, unknown>;
  story: string;
  parentIdentifier?: string;
  transform: number[] | Float32Array;
  dimensions?: number[];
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
}
