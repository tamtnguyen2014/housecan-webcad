/**
 * Door interface for door/opening data structure
 */
export interface RawOpening {
  /** Unique identifier for the door */
  id: string;

  /** Alternative identifier (used in some contexts) */
  identifier?: string;

  /** Category of the element (typically 'opening') */
  category: string;

  /** Story/floor level */
  story: number | string;

  /** Parent element identifier (e.g., room or wall ID) */
  parentIdentifier: string | null;

  /** Transformation matrix (16 elements for 4x4 matrix) */
  transform: THREE.Matrix4;

  /** Width of the door */
  width: number;

  /** Thickness/depth of the door */
  thickness: number;

  /** Height of the door */
  height: number;

  /** Raw dimensions object */
  _rawDimensions?: {
    d1: number;
    d2: number;
    d3: number;
  };

  /** Door type: single or double */
  doorType?: 'single' | 'double';

  /** Name/label of the door */
  name?: string;

  /** X coordinate (for user-drawn doors) */
  x?: number;

  /** Y coordinate (for user-drawn doors) */
  y?: number;

  /** Additional category-specific properties */
  category_properties?: {
    opening?: {
      isOpen?: boolean;
      swingAngle?: number;
    };
  };

  /** Dimensions array [width, thickness, height] */
  dimensions?: number[];

  /** Image path of the opening */
  imagePath?: string;
}
