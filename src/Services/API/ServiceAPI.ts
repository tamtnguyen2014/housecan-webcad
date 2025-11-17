export class ServiceAPI {
  private static instance: ServiceAPI;
  private constructor() {
  }

  public static getInstance(): ServiceAPI {
    if (!ServiceAPI.instance) {
      ServiceAPI.instance = new ServiceAPI();
    }
    return ServiceAPI.instance;
  }

  loadJsonScanData(url: string): void {}
  drawEntity(drawMode: DrawMode, entity: Entity): void {}
    
}