/**
 * DataManager - Quản lý toàn bộ dữ liệu của ứng dụng
 * Singleton pattern để đảm bảo chỉ có 1 instance data manager
 */

export interface DataState {
  outerWalls: Record<string, unknown>;
  [key: string]: unknown;
}

export class DataManager {
  private static instance: DataManager | null = null;
  private state: DataState;

  private constructor() {
    this.state = {
      outerWalls: {},
    };
  }

  static getInstance(): DataManager {
    if (!DataManager.instance) {
      DataManager.instance = new DataManager();
    }
    return DataManager.instance;
  }

  setState<T>(key: string, value: T): void {
    this.state[key] = value;
  }

  getState<T>(key: string): T | undefined {
    return this.state[key] as T | undefined;
  }

  removeState(key: string): void {
    delete this.state[key];
  }

  clearState(): void {
    this.state = {
      outerWalls: {},
    };
  }

  getAllState(): Readonly<DataState> {
    return { ...this.state };
  }
}
