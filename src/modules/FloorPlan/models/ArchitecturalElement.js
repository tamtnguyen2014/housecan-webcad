// src/models/floorplan/ArchitecturalElement.js
import * as THREE from 'three';

class ArchitecturalElement {
    constructor(data) {
        this.id = data.identifier;
        this.category = Object.keys(data.category)[0];
        this.story = data.story;
        this.parentIdentifier = data.parentIdentifier || null;
        this.transform = new THREE.Matrix4().fromArray(data.transform);

        const [d1, d2, d3] = data.dimensions || [0, 0, 0];
        this._rawDimensions = { d1, d2, d3 };
    }

    /**
     * Get the position vector from the transformation matrix.
     * @returns {THREE.Vector3}
     */
    getPosition() {
        return new THREE.Vector3().setFromMatrixPosition(this.transform);
    }

    /**
     * Apply a translation delta to the element's transform.
     * @param {THREE.Vector3} delta
     */
    move(delta) {
        // Pre-multiply to apply translation relative to current orientation if desired,
        // or post-multiply for world-space translation. For room movement, world-space is usually simpler.
        const translationMatrix = new THREE.Matrix4().makeTranslation(delta.x, delta.y, delta.z);
        this.transform.premultiply(translationMatrix); // This effectively moves the object in its local space
                                                       // or postmultiply for world translation: this.transform.multiply(translationMatrix);
    }
}

export { ArchitecturalElement };