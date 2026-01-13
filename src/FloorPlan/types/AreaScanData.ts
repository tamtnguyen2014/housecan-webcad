export interface AreaScanData {
  areas: Array<{
    area: number;
    areaType: string;
    floor?: number;
    points: Array<{ x: number; y?: number; z: number }>;
    centerPoint: { x: number; y?: number; z: number };
    orientation?: {
      heading?: number;
      orientationText?: string;
    };
  }>;
  orientation?: {
    heading?: number;
    orientationText?: string;
    arkitSessionTransform?: number[];
    sessionMetadata?: Record<string, unknown>;
  };
  metadata?: {
    deviceInfo?: string;
  };
}
