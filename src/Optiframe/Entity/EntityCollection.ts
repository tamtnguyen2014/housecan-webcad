import { IEntity, IEntityCollection } from "../Interfaces";
import { Category } from "../../Services";
import { BaseEntity } from "./BaseEntity";
export class EntityCollection<T extends IEntity> implements IEntityCollection<T> {
    items: T[] = [];
    add(item: T): void {
        this.items.push(item);
    }
    unshift(item: T): void {
        this.items.unshift(item)
    }
    remove(item: T): void {
        this.items = this.items.filter(i => i !== item);
    }
    getAll(): T[] {
        return this.items;
    }
    getByIndex(index: number): T | undefined {
        return this.items[index];
    }
    getByIdentifier(identifier: string): T | undefined {
        return this.items.find(i => i.identifier === identifier);
    }
    getByObjectId(object_id: string): T | undefined {
        return this.items.find(i => i.object_id === object_id);
    }
    getByCategory(category: Category): T[] | undefined {
        return this.items.filter(i => i.category === category);
    }
    getTypes<E extends BaseEntity & T>(type: new () => E): E[] {
        return this.items.filter((item): item is E => item instanceof type);
    }
    forEach(callback: (item: T, index: number) => void): void {
        this.items.forEach((item, index) => callback(item, index));
    }
    getIndexByIdentifier(identifier: string): number | undefined {
        return this.items.findIndex(i => i.identifier === identifier);
    }
    getLength(): number {
        return this.items.length;
    }
    clear(): void {
        this.items = [];
    }
}