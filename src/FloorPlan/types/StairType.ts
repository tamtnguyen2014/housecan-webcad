export interface StairType {
  name: string;
  imagePath?: string; // Path to stair image
  width: number; // pixels
  height: number; // pixels
}

export interface CreatedStairPayload {
  stair: any;
  stairType: StairType;
  width: number;
  height: number;
}
