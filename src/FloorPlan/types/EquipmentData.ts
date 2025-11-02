export interface EquipmentType {
  id?: number; // Optional ID for UI selection
  key: string; // Unique key identifier (e.g., 'bim', 'wall', 'pillar')
  name: string;
  width?: number; // Optional width in pixels
  height?: number; // Optional height in pixels
  size?: number; // Optional size (for pillar)
  thickness?: number; // Optional thickness (for wall)
  imagePath?: string; // Optional path to equipment image
}

