import { Category } from "../../Services";
import { BaseEntity } from "../Entity/BaseEntity";
export interface IEntityCollection<T> {
    items: T[];
    add(item: T): void;
    remove(item: T): void;
    getByIndex(index: number): T | undefined;
    getByIdentifier(identifier: string): T | undefined;
    getById(id: number): T[] | undefined;
    getByCategory(category: Category): T[] | undefined;
    getTypes<E extends BaseEntity & T>(type: new () => E): E[] | undefined;
    forEach(callback: (item: T, index: number) => void): void;
    clear(): void;
}