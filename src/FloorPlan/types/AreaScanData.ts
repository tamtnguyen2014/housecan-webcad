export interface AreaScanData {
  areas: Array<{
    area: number;
    areaType: string;
    floor?: number;
    points: Array<{ x: number; y?: number; z: number }>;
    centerPoint: { x: number; y?: number; z: number };
    isManual?: boolean;
    orientation?: {
      heading?: number;
      orientationText?: string;
    };
  }>;
  isManual?: boolean;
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
