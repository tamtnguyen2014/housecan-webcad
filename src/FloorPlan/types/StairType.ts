export interface StairType {
  id?: number; // Optional ID for UI selection
  key: string; // Unique key identifier (e.g., 'straight', 'u_turn', etc.)
  name: string;
  imagePath?: string; // Path to stair image
  width?: number; // Optional width in pixels
  height?: number; // Optional height in pixels
}

export interface CreatedStairPayload {
  stair: any;
  stairType: StairType;
  width: number;
  height: number;
}
