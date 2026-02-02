// import { BaseEntity } from '../../Optiframe/Entity/BaseEntity';
// import { EntityCollection } from '../../Optiframe/Entity/EntityCollection';
// import { IEntity } from '../../Optiframe/Interfaces';
// import { Point2D } from '../../Optiframe/Utils/MathUtils';
// import { EntityHandler } from '../../Optiframe/Handler/EntityHandler';
// import { Category } from '../../Services';

// export class Receiver {
//     private static instance: Receiver;
//     private handlers: Map<Category, EntityHandler<any>> = new Map();

//     private constructor() { }

//     public static getInstance(): Receiver {
//         if (!Receiver.instance) {
//             Receiver.instance = new Receiver();
//         }
//         return Receiver.instance;
//     }

//     public registerHandler(category: Category, handler: EntityHandler<any>): void {
//         this.handlers.set(category, handler);
//     }

//     public getHandler(category: Category): EntityHandler<any> | undefined {
//         return this.handlers.get(category);
//     }

//     // Entity Collection Operations
//     public addEntity<T extends IEntity>(collection: EntityCollection<T>, entity: T): void {
//         collection.add(entity);
//         // Can add delegate generic logic here if implementation requires
//     }

//     public deleteEntity<T extends BaseEntity>(collection: EntityCollection<T>, entity: T): void {
//         const handler = this.getHandler(entity.category);
//         if (handler) {
//             handler.deleteEntity(entity.identifier);
//         } else {
//             collection.remove(entity);
//         }
//     }

//     // Entity Modification Operations
//     public setPosition(entity: BaseEntity, position: Point2D): void {
//         entity.setPosition(position);
//     }

//     public setRotation(entity: BaseEntity, rotation: number): void {
//         if ('setRotation' in entity && typeof (entity as any).setRotation === 'function') {
//             (entity as any).setRotation(rotation);
//         } else {
//             (entity as any).rotation = rotation;
//         }
//     }

//     public setSize(entity: BaseEntity, width: number, height: number, depth?: number): void {
//         if ('setSize' in entity && typeof (entity as any).setSize === 'function') {
//             (entity as any).setSize(width, height, depth);
//         } else {
//             (entity as any).width = width;
//             (entity as any).height = height;
//             if (depth) (entity as any).depth = depth;
//         }
//     }
// }
