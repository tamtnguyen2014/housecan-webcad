import { Category } from "../DataTypes/Category";
import { DrawMode } from "../DataTypes/DrawMode";
import { LoadMenuData } from "../../Manager/LoadMenuData";
import { Element, BaseItem } from "../Interfaces/Item";
export class ServiceAPI {
  private static instance: ServiceAPI;
  private loadMenuData: LoadMenuData;
  private constructor() {
    this.loadMenuData = new LoadMenuData();
  }

  public static getInstance(): ServiceAPI {
    if (!ServiceAPI.instance) {
      ServiceAPI.instance = new ServiceAPI();
    }
    return ServiceAPI.instance;
  }

  // loadJsonScanData(url: string): Promise<Element | null> {
  //   return this.loadMenuData.LoadDataFromJson(url);
  // }
  loadJsonmMenuData(url: string, category?: Category): Promise<Element<BaseItem> | null> {
    if (!category) {
      return this.loadMenuData.LoadDataFromJson(url);
    }
    return this.loadMenuData.LoadDataCategoryFromJson(url, category);
  }

  drawEntity(drawMode: DrawMode, entity: BaseItem): void {
    
  }
    
}