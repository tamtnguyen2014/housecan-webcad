export class HelperUtils {
    /**
     * Delay execution for specified milliseconds
     * @param ms - Number of milliseconds to delay
     * @returns Promise that resolves after the delay
     */
    static delay(ms: number): Promise<void> {
      return new Promise((resolve) => setTimeout(resolve, ms))
    }
  }