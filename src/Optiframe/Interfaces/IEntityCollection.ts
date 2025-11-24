import { Category } from "@/src/Services";
import { IEntity } from "./IEntity";
export interface IEntityCollection<T> {
    items: T[];
    add(item: T): void;
    remove(item: T): void;
    getByIndex(index: number): T | undefined;
    getByIdentifier(identifier: string): T | undefined;
    getById(id: number): T[] | undefined;
    getByCategory(category: Category): T[] | undefined;
    clear(): void;
}