/**
 * DoorType interface
 * Unified interface for door types used throughout the application
 */
export interface DoorType {
  id?: number; // Optional ID for UI selection (used in SidebarLeft)
  key: string; // Unique key identifier (e.g., 'door_western_single_hinged')
  name: string; // Display name
  imagePath?: string; // Optional path to door image
  width?: number; // Optional width in pixels
  height?: number; // Optional height in pixels
  thickness?: number; // Optional thickness
}

