// TODO: Fix import path; '@/Services' may not resolve correctly, update as needed
import { Category, ElectricalItem, WindowItem, EquipmentItem, FittingItem, StructureItem, VentilationItem, ObjectItem } from '../Services';
import { BaseItem, RoomItem, ShapeItem, StairItem, Element, FacilityItem} from '../Services';

export class LoadMenuData {
    /**
     * Load menu data from JSON file URL
     * @param url - URL to JSON file
     * @param category - Category to filter items
     * @returns Promise<Item[]> - Array of items for the category, or empty array if failed
     */
    async LoadDataCategoryFromJson(url: string, category: Category): Promise<Element<BaseItem> | null> {
        try {
            console.log(`Loading menu data from ${url} for category ${category}`);
            
            const response = await fetch(url);
            
            if (!response.ok) {
                //console.warn(`Failed to load menu data from ${url}: ${response.status} ${response.statusText}`);
                return null;
            }
            
            const data = await response.json();
            
            if (!data || !data.category || !data.items || !Array.isArray(data.items)) {
                console.warn(`No items found for category ${category} from ${url}`);
                return null;
            } 
            return this.loadElement(data);
            
        } catch (error) {
            console.error(`Error loading menu data from ${url}:`, error);
            return null;
        }
    }

    async LoadDataObjectFromJson(url: string, sidebarData: Element<BaseItem>[]): Promise<BaseItem[] | null> {
        try {            
            const response = await fetch(url);
            if (!response.ok) {
                console.warn(`Failed to load menu data from ${url}: ${response.status} ${response.statusText}`);
                return null;
            }
            let objectDatas: BaseItem[] = [];
            let allItems: any[] = [];
            for (const itemData of sidebarData) {
                if (itemData.category !== Category.ROOM) {
                    allItems.push(...itemData.items);
                }
            }
            const data = await response.json();
        
            for (const itemData of data) {
                const referenceItem = allItems.find((item: any) => item.id === itemData.element_master);
                if (referenceItem) {
                    const baseItem: BaseItem = {
                        id: itemData.id,
                        key: "",
                        category: referenceItem?.category || Category.NONE,
                        file_url: "Icon/ALL_ICON/" + referenceItem?.id + ".svg" || "",
                        name_en: referenceItem?.name_en || "",
                        name_ja: referenceItem?.name_ja || "",
                        attributes: (itemData.annotation.x != null && itemData.annotation.y != null && itemData.annotation.z != null) 
                        ? {x: itemData.annotation.x * 100, y: itemData.annotation.y * 100, z: itemData.annotation.z} 
                        : {},
                    } as BaseItem;
                    objectDatas.push(baseItem as BaseItem);
                }
            }
            
            // if (!data || !data.category || !data.items || !Array.isArray(data.items)) {
            //     return null;
            // }       
            
            return objectDatas;
        } catch (error) {
            console.error(`Error loading menu data from ${url}:`, error);
            return null;
        }
        }

    async LoadDataFromJson(url: string): Promise<Element<BaseItem> | null> {
        try {            
            const response = await fetch(url);
            
            if (!response.ok) {
                console.warn(`Failed to load menu data from ${url}: ${response.status} ${response.statusText}`);
                return null;
            }
            
            const data = await response.json();
            
            if (!data || !data.category || !data.items || !Array.isArray(data.items)) {
                return null;
            }             
            // data.items = data.items.filter((item: Item) => item.category?.startsWith(data.category));
            return data as Element<RoomItem>;
            
        } catch (error) {
            console.error(`Error loading menu data from ${url}:`, error);
            return null;
        }
    }

    loadElement(data: any): Element<BaseItem> {
        switch (data.category) {
            case Category.ROOM:
                data = data as Element<RoomItem>;
                break;
            case Category.SHAPE:
                data = data as Element<ShapeItem>;
                break;
            case Category.STAIR:
                data = data as Element<StairItem>;
                break;
            case Category.STRUCTURE:
                data = data as Element<StructureItem>;
                break;
            case Category.FITTING:
                data = data as Element<FittingItem>;
                break;
            case Category.EQUIPMENT:
                data = data as Element<EquipmentItem>;
                break;
            case Category.ELECTRICAL:
                data = data as Element<ElectricalItem>;
                break;
            case Category.VENTILATION_EQUIPMENT:
                data = data as Element<VentilationItem>;
                break;
            case Category.WINDOW:
                data = data as Element<WindowItem>;
                break;
            case Category.OBJECT:
                data = data as Element<ObjectItem>;
                break;
            default:
                break;
        }
        return data;
    }
}

