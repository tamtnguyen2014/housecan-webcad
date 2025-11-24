import { IEntity } from "../Interfaces/IEntity";
import { IEntityCollection } from "../Interfaces/IEntityCollection";
import { Category } from "@/src/Services";
export class EntityCollection<T extends IEntity> implements IEntityCollection<T> {
    items: T[] = [];
    add(item: T): void {
        this.items.push(item);
    }
    remove(item: T): void {
        this.items = this.items.filter(i => i !== item);
    }
    getByIndex(index: number): T | undefined {
        return this.items[index];
    }
    getByIdentifier(identifier: string): T | undefined {
        return this.items.find(i => i.identifier === identifier);
    }
    getById(id: number): T[] | undefined {
        return this.items.filter(i => i.id === id);
    }
    getByCategory(category: Category): T[] | undefined {
        return this.items.filter(i => i.category === category);
    }
    clear(): void {
        this.items = [];
    }
}