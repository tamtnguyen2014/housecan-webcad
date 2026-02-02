import { Invoker } from "./Invoker";
import { Command } from "./Command";
import { IEntity } from "../../Optiframe/Interfaces";

export class UndoCommand extends Command<IEntity> {
    public execute(): void {
        Invoker.getInstance().undo();
    }

    public getEntityIdentifier(): string {
        return '';
    }

    public undo(): void {
        // UndoCommand is not undoable or handled by Invoker logic
    }
}
