import { IEntity } from '../Interfaces';

/**
 * A simple interface for handlers that can delete and render entities.
 * This is the minimal surface that RoomHandler needs from child-entity handlers.
 */
export interface IChildEntityHandler {
    deleteEntity(identifier: string): boolean;
    removeEntity(identifier: string): boolean;
    restoreEntity(entity: IEntity): void;
    addEntity(entity: IEntity): void;
    render(entity: IEntity): void;
}

/**
 * Minimal interface for the RoomHandler, used by EntityHandler to update
 * a parent room's entities collection without a direct/circular import.
 */
export interface IRoomEntityHandler {
    getEntity(identifier: string): any | null;
}

/**
 * HandlerRegistry – a neutral singleton that maps entity categories to their handlers.
 *
 * This breaks the circular import cycle:
 *   RoomHandler → FittingHandler → RoomHandler
 *
 * Instead of importing each handler directly, RoomHandler imports HandlerRegistry
 * (no cycle) and uses it to resolve the correct handler at runtime.
 * Each handler calls HandlerRegistry.register() in its constructor (or getInstance()).
 */
export class HandlerRegistry {
    private static instance: HandlerRegistry | null = null;
    private handlers: Map<string, IChildEntityHandler> = new Map();
    private roomHandler: IRoomEntityHandler | null = null;

    private constructor() { }

    static getInstance(): HandlerRegistry {
        if (!HandlerRegistry.instance) {
            HandlerRegistry.instance = new HandlerRegistry();
        }
        return HandlerRegistry.instance;
    }

    /**
     * Register a handler for one or more entity categories.
     * @param categories - One or more Category string values handled by this handler.
     * @param handler - The handler instance.
     */
    register(categories: string | string[], handler: IChildEntityHandler): void {
        const cats = Array.isArray(categories) ? categories : [categories];
        cats.forEach(cat => {
            this.handlers.set(cat, handler);
        });
    }

    /**
     * Get the handler registered for a given entity category.
     * Returns null if no handler is registered.
     */
    getHandler(category: string): IChildEntityHandler | null {
        return this.handlers.get(category) ?? null;
    }

    /**
     * Register the RoomHandler so that EntityHandler can look up parent rooms
     * without a direct (circular) import of RoomHandler.
     */
    registerRoomHandler(handler: IRoomEntityHandler): void {
        this.roomHandler = handler;
    }

    /**
     * Get the registered RoomHandler. Returns null if not yet registered.
     */
    getRoomHandler(): IRoomEntityHandler | null {
        return this.roomHandler;
    }
}
