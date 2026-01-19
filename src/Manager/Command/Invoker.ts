import { ICommand } from './Command';
import { CommandHistory } from './CommandHistory';
import { IEntity } from '@/src/Optiframe/Interfaces';

export class Invoker {
    private static instance: Invoker;
    private history: CommandHistory = new CommandHistory();
    private redoStack: CommandHistory = new CommandHistory();
    private command: ICommand | null = null;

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
            this.command.execute();
            this.history.push(this.command);
            this.redoStack.clear(); // Clear redo stack on new command
            this.command = null;
        }
    }

    public undo(): void {
        const command = this.history.pop();
        if (command) {
            command.undo();
            this.redoStack.push(command);
        }
    }

    public redo(): void {
        const command = this.redoStack.pop();
        if (command) {
            command.execute();
            this.history.push(command);
        }
    }

    public canUndo(): boolean {
        return !this.history.isEmpty();
    }

    public canRedo(): boolean {
        return !this.redoStack.isEmpty();
    }
}
