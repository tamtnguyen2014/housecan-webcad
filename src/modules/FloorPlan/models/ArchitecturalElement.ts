// src/modules/FloorPlan/models/ArchitecturalElement.ts
import * as THREE from 'three'

export interface ElementData {
  identifier: string
  category: Record<string, unknown>
  story: string
  parentIdentifier?: string
  transform: number[] | Float32Array
  dimensions?: number[]
}

interface RawDimensions {
  d1: number
  d2: number
  d3: number
}

export class ArchitecturalElement {
  id: string
  category: string
  story: string
  parentIdentifier: string | null
  transform: THREE.Matrix4
  protected _rawDimensions: RawDimensions

  constructor(data: ElementData) {
    this.id = data.identifier
    this.category = Object.keys(data.category)[0]
    this.story = data.story
    this.parentIdentifier = data.parentIdentifier || null
    this.transform = new THREE.Matrix4().fromArray(data.transform)

    const [d1, d2, d3] = data.dimensions || [0, 0, 0]
    this._rawDimensions = { d1, d2, d3 }
  }

  /**
   * Get the position vector from the transformation matrix.
   * @returns Position vector
   */
  getPosition(): THREE.Vector3 {
    return new THREE.Vector3().setFromMatrixPosition(this.transform)
  }

  /**
   * Apply a translation delta to the element's transform.
   * @param delta - Vector representing the translation to apply
   */
  move(delta: THREE.Vector3): void {
    // Pre-multiply to apply translation relative to current orientation if desired,
    // or post-multiply for world-space translation. For room movement, world-space is usually simpler.
    const translationMatrix = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z)
    this.transform.premultiply(translationMatrix) // This effectively moves the object in its local space
                                                 // or postmultiply for world translation: this.transform.multiply(translationMatrix);
  }
}