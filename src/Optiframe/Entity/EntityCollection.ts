import { IEntity } from "../Interfaces/IEntity";
import { IEntityCollection } from "../Interfaces/IEntityCollection";
import { Category } from "../../Services";
import { BaseEntity } from "./BaseEntity";
export class EntityCollection<T extends IEntity> implements IEntityCollection<T> {
    items: T[] = [];
    add(item: T): void {
        this.items.push(item);
    }
    unshift(item: T): void{
        this.items.unshift(item)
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
    getTypes<E extends BaseEntity & T>(type: new () => E): E[] {
        return this.items.filter((item): item is E => item instanceof type);
    }
    forEach(callback: (item: T, index: number) => void): void {
        this.items.forEach((item, index) => callback(item, index));
    }
    getIndexByIdentifier(identifier: string): number | undefined {
        return this.items.findIndex(i => i.identifier === identifier);
    }
    getLength():number{
        return this.items.length;
    }
    clear(): void {
        this.items = [];
    }
}