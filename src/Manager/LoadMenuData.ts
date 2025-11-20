// TODO: Fix import path; '@/Services' may not resolve correctly, update as needed
import { Category } from '../Services';
import { BaseItem, RoomItem, ShapeItem, StairItem, Element} from '../Services';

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
            default:
                break;
        }
        return data;
    }
}