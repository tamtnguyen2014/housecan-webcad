import { ICommand } from './ICommand';
import { CommandHistory } from './CommandHistory';
import { EventBus } from '../../FloorPlan/core/EventBus';
import { convertEntityToJson } from '../../Optiframe/Utils/TypeUtils';

export class Invoker {
    private static instance: Invoker;
    private history: CommandHistory = new CommandHistory();
    private redoStack: CommandHistory = new CommandHistory();
    private command: ICommand | null = null;
    private eventBus: EventBus = EventBus.getInstance();

    private constructor() { }

    public static getInstance(): Invoker {
        if (!Invoker.instance) {
            Invoker.instance = new Invoker();
        }
        return Invoker.instance;
    }

    public setCommand(command: ICommand): void {
        this.command = command;
    }

    public executeCommand(): void {
        if (this.command) {
            console.log('[Invoker] Executing command:', this.command.constructor.name);
            this.command.execute();
            this.history.push(this.command);
            this.redoStack.clear(); // Clear redo stack on new command
            this.command = null;
        } else {
            console.warn('[Invoker] No command to execute');
        }
    }

    public addToHistory(command: ICommand): void {
        console.log('[Invoker] Adding to history:', command.constructor.name);
        this.history.push(command);
        this.redoStack.clear();
    }

    public undo(): void {
        console.log('[Invoker] Undo requested. History size:', this.history.size());
        const command = this.history.pop();
        if (command) {
            console.log('[Invoker] Undoing command:', command.constructor.name);
            command.undo();
            this.redoStack.push(command);
            this.emitCommandEvent('undo', command);
        } else {
            console.warn('[Invoker] Nothing to undo');
        }
    }

    public redo(): void {
        console.log('[Invoker] Redo requested. RedoStack size:', this.redoStack.size());
        const command = this.redoStack.pop();
        if (command) {
            console.log('[Invoker] Redoing command:', command.constructor.name);
            command.execute();
            this.history.push(command);
            this.emitCommandEvent('redo', command);
        }
    }

    public canUndo(): boolean {
        return !this.history.isEmpty();
    }

    public canRedo(): boolean {
        return !this.redoStack.isEmpty();
    }

    /**
     * Emit event after undo/redo with entity data
     * Format similar to facility-data-changed
     */
    private emitCommandEvent(action: 'undo' | 'redo', command: ICommand): void {
        const commandAny = command as any;
        const entity = commandAny.entity || null;
        const entityData = entity ? convertEntityToJson(entity) : null;

        const payload = {
            action,
            commandName: command.constructor.name,
            entityId: entity?.identifier || null,
            entityCategory: entity?.category || null,
            entityData,
        };

        console.log(`[Invoker] ${action} event:`, payload);
        this.eventBus.emit('command-executed', payload);
    }
}
