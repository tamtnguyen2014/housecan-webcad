/**
 * DataManager - Quản lý toàn bộ dữ liệu của ứng dụng
 * Singleton pattern để đảm bảo chỉ có 1 instance data manager
 */

interface DataState {
    outerWalls: Record<string, unknown>
    [key: string]: unknown
  }
  
  export class DataManager {
    private static instance: DataManager | null = null
    private state: DataState
  
    private constructor() {
      this.state = {
        outerWalls: {},
      }
    }
  
    /**
     * Get singleton instance
     */
    static getInstance(): DataManager {
      if (!DataManager.instance) {
        DataManager.instance = new DataManager()
      }
      return DataManager.instance
    }
  
    /**
     * Set giá trị cho một key trong state
     */
    setState<T>(key: string, value: T): void {
      this.state[key] = value
    }
  
    /**
     * Lấy giá trị của một key từ state
     */
    getState<T>(key: string): T | undefined {
      return this.state[key] as T | undefined
    }
  
    /**
     * Xóa một key khỏi state
     */
    removeState(key: string): void {
      delete this.state[key]
    }
  
    /**
     * Xóa toàn bộ state
     */
    clearState(): void {
      this.state = {
        outerWalls: {},
      }
    }
  
    /**
     * Lấy toàn bộ state
     */
    getAllState(): Readonly<DataState> {
      return { ...this.state }
    }
  }