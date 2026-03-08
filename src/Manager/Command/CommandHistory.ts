import { ICommand } from './ICommand';

const MAX_HISTORY_SIZE = 15;

export class CommandHistory {
    private history: ICommand[] = [];

    // Push the command to the end of the history array.
    // If capacity exceeded, remove the oldest command.
    public push(c: ICommand): void {
        this.history.push(c);
        if (this.history.length > MAX_HISTORY_SIZE) {
            this.history.shift(); // Remove oldest command
        }
    }

    // Get the most recent command from the history.
    public pop(): ICommand | undefined {
        return this.history.pop();
    }

    // Optional: Check if history is empty
    public isEmpty(): boolean {
        return this.history.length === 0;
    }

    // Optional: Clear history
    public clear(): void {
        this.history = [];
    }

    // Optional: Get stack size
    public size(): number {
        return this.history.length;
    }
}
