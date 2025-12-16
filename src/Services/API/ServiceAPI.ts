import { Category, DrawMode } from "../DataTypes";
import { LoadMenuData } from "../../Manager/LoadMenuData";
import { Element, BaseItem,  FacilityItem } from "../Interfaces";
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

  loadObjectJsonData(url: string, sidebarData: Element<BaseItem>[]): Promise<BaseItem[] | null> {
    return this.loadMenuData.LoadDataObjectFromJson(url, sidebarData);
  }
 
  drawEntity(drawMode: DrawMode, entity: BaseItem): void {
    
  }
    
}