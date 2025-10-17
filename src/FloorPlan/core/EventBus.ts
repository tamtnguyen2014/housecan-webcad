/**
 * EventBus.ts - Global Event Management System
 *
 * Singleton EventBus cho Floor Plan application
 * Hỗ trợ pub/sub pattern, namespaced events, priority handling, và async operations
 */

// Type definitions
export interface EventListener<T = any> {
  id: string;
  callback: EventCallback<T>;
  priority: number;
  context: any;
  namespace: string | null;
  once: boolean;
  created: number;
}

export interface EventData<T = any> {
  name: string;
  data: T;
  timestamp: number;
  stopPropagation: boolean;
  preventDefault: boolean;
  async: boolean;
  stop(): void;
  prevent(): void;
}

export interface EventBusConfig {
  maxListeners: number;
  enableDebug: boolean;
  enableAsync: boolean;
  errorHandler: ((error: EventError) => void) | null;
  enableWildcard: boolean;
}

export interface EventError {
  operation: string;
  error: Error;
  event: string;
  timestamp: number;
  listener: string | null;
}

export interface EventHistory<T = any> {
  name: string;
  data: T;
  timestamp: number;
}

export interface EventStats {
  totalEvents: number;
  totalListeners: number;
  namespaces: number;
  historySize: number;
  onceEvents: number;
}

export interface EventOperation {
  type: 'on' | 'off' | 'emit';
  event: string;
  callback?: EventCallback;
  data?: any;
  options?: EventOptions | EmitOptions;
}

export interface EventOptions {
  priority?: number;
  once?: boolean;
  context?: any;
  namespace?: string;
}

export interface EmitOptions {
  async?: boolean;
  stopPropagation?: boolean;
}

export interface WaitForResult<T = any> {
  data: T;
  event: EventData<T>;
}

export interface EventNamespace {
  on<T = any>(
    eventName: string,
    callback: EventCallback<T>,
    options?: EventOptions
  ): EventBus;
  once<T = any>(
    eventName: string,
    callback: EventCallback<T>,
    options?: EventOptions
  ): EventBus;
  off(
    eventName: string,
    callback?: EventCallback,
    options?: EventOptions
  ): EventBus;
  emit<T = any>(eventName: string, data?: T, options?: EmitOptions): EventBus;
  destroy(): EventBus;
}

export type EventCallback<T = any> = (
  data: T,
  event: EventData<T>
) => void | Promise<void>;

export class EventBus {
  private static instance: EventBus | null = null;
  public static readonly PRIORITY_HIGH = 100;
  public static readonly PRIORITY_NORMAL = 50;
  public static readonly PRIORITY_LOW = 10;

  private events: Map<string, EventListener[]> = new Map();
  private onceEvents: Set<string> = new Set();
  private namespaces: Map<string, Map<string, EventListener[]>> = new Map();

  private config: EventBusConfig = {
    maxListeners: 100,
    enableDebug: false,
    enableAsync: true,
    errorHandler: null,
    enableWildcard: true,
  };

  private isDestroying = false;
  private eventHistory: EventHistory[] = [];
  private readonly maxHistorySize = 50;
  private readonly warningThreshold = 10;

  constructor() {
    if (EventBus.instance) {
      return EventBus.instance;
    }

    EventBus.instance = this;
  }

  /**
   * Get singleton instance
   */
  public static getInstance(): EventBus {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus();
    }
    return EventBus.instance;
  }

  /**
   * Configure EventBus settings
   */
  public configure(options: Partial<EventBusConfig> = {}): EventBus {
    this.config = {
      ...this.config,
      ...options,
    };

    if (this.config.enableDebug) {
      this.enableDebugMode();
    }

    return this;
  }

  /**
   * Subscribe to event
   */
  public on<T = any>(
    eventName: string,
    callback: EventCallback<T>,
    options: EventOptions = {}
  ): EventBus {
    if (typeof eventName !== 'string' || typeof callback !== 'function') {
      throw new Error(
        'EventBus.on: eventName must be string and callback must be function'
      );
    }

    if (this.isDestroying) {
      console.warn('EventBus: Attempting to add listener while destroying');
      return this;
    }

    const listener = this.createListener(callback, options);
    const normalizedName = this.normalizeEventName(eventName);

    // Check listener limits
    this.checkListenerLimits(normalizedName);

    // Add to events map
    if (!this.events.has(normalizedName)) {
      this.events.set(normalizedName, []);
    }

    const listeners = this.events.get(normalizedName)!;
    listeners.push(listener);

    // Sort by priority (highest first)
    listeners.sort((a, b) => b.priority - a.priority);

    // Handle namespace registration
    if (options.namespace) {
      this.registerNamespace(options.namespace, normalizedName, listener);
    }

    // Mark as once event if needed
    if (options.once) {
      this.onceEvents.add(listener.id);
    }

    this.debugLog('on', `Added listener for "${eventName}"`, {
      priority: listener.priority,
      listenersCount: listeners.length,
    });

    return this;
  }

  /**
   * Subscribe to event (one-time only)
   */
  public once<T = any>(
    eventName: string,
    callback: EventCallback<T>,
    options: EventOptions = {}
  ): EventBus {
    return this.on(eventName, callback, { ...options, once: true });
  }

  /**
   * Unsubscribe from event
   */
  public off(
    eventName: string,
    callback: EventCallback | null = null,
    options: EventOptions = {}
  ): EventBus {
    if (typeof eventName !== 'string') {
      throw new Error('EventBus.off: eventName must be string');
    }

    const normalizedName = this.normalizeEventName(eventName);

    if (!this.events.has(normalizedName)) {
      return this;
    }

    const listeners = this.events.get(normalizedName)!;

    if (callback === null) {
      // Remove all listeners for this event
      listeners.forEach((listener) => {
        this.onceEvents.delete(listener.id);
        this.unregisterFromNamespace(listener);
      });
      listeners.length = 0;
      this.debugLog('off', `Removed all listeners for "${eventName}"`);
    } else {
      // Remove specific callback
      const index = listeners.findIndex(
        (listener) =>
          listener.callback === callback ||
          (options.context && listener.context === options.context)
      );

      if (index !== -1) {
        const removedListener = listeners.splice(index, 1)[0];
        this.onceEvents.delete(removedListener.id);
        this.unregisterFromNamespace(removedListener);
        this.debugLog('off', `Removed specific listener for "${eventName}"`);
      }
    }

    // Clean up empty event arrays
    if (listeners.length === 0) {
      this.events.delete(normalizedName);
    }

    return this;
  }

  /**
   * Emit event to all subscribers
   */
  public emit<T = any>(
    eventName: string,
    data: T | null = null,
    options: EmitOptions = {}
  ): EventBus {
    if (typeof eventName !== 'string') {
      throw new Error('EventBus.emit: eventName must be string');
    }

    if (this.isDestroying) {
      return this;
    }

    const normalizedName = this.normalizeEventName(eventName);
    const emitOptions: Required<EmitOptions> = {
      async: this.config.enableAsync,
      stopPropagation: false,
      ...options,
    };

    // Add to history
    this.addToHistory(normalizedName, data);

    // Get listeners including wildcard matches
    const listeners = this.getListenersForEvent(normalizedName);

    if (listeners.length === 0) {
      this.debugLog('emit', `No listeners found for "${eventName}"`);
      return this;
    }

    this.debugLog(
      'emit',
      `Emitting "${eventName}" to ${listeners.length} listeners`,
      data
    );

    // Create event object
    const event = this.createEvent(normalizedName, data, emitOptions);

    if (emitOptions.async) {
      this.emitAsync(listeners, event);
    } else {
      this.emitSync(listeners, event);
    }

    return this;
  }

  /**
   * Emit event asynchronously
   */
  private async emitAsync<T = any>(
    listeners: EventListener<T>[],
    event: EventData<T>
  ): Promise<void> {
    const promises = listeners.map((listener) =>
      this.executeListener(listener, event)
    );

    try {
      await Promise.allSettled(promises);
    } catch (error) {
      this.handleError('emitAsync', error as Error, event);
    }
  }

  /**
   * Emit event synchronously
   */
  private emitSync<T = any>(
    listeners: EventListener<T>[],
    event: EventData<T>
  ): void {
    for (const listener of listeners) {
      try {
        if (event.stopPropagation) break;
        this.executeListener(listener, event);
      } catch (error) {
        this.handleError('emitSync', error as Error, event);
      }
    }
  }

  /**
   * Execute individual listener
   */
  private executeListener<T = any>(
    listener: EventListener<T>,
    event: EventData<T>
  ): any {
    try {
      // Check if listener should be removed after execution
      const shouldRemoveAfter = this.onceEvents.has(listener.id);

      // Execute callback
      const result = listener.context
        ? listener.callback.call(listener.context, event.data, event)
        : listener.callback(event.data, event);

      // Remove once listeners
      if (shouldRemoveAfter) {
        this.removeOnceListener(listener, event.name);
      }

      return result;
    } catch (error) {
      this.handleError('executeListener', error as Error, event, listener);
      throw error;
    }
  }

  /**
   * Get all listeners for event (including wildcards)
   */
  private getListenersForEvent(eventName: string): EventListener[] {
    let listeners: EventListener[] = [];

    // Direct match
    if (this.events.has(eventName)) {
      listeners.push(...this.events.get(eventName)!);
    }

    // Wildcard matches if enabled
    if (this.config.enableWildcard) {
      listeners.push(...this.getWildcardMatches(eventName));
    }

    // Sort by priority
    listeners.sort((a, b) => b.priority - a.priority);

    return listeners;
  }

  /**
   * Get wildcard pattern matches
   */
  private getWildcardMatches(eventName: string): EventListener[] {
    const matches: EventListener[] = [];

    this.events.forEach((patternListeners, pattern) => {
      if (pattern.includes('*') && this.matchesWildcard(eventName, pattern)) {
        matches.push(...patternListeners);
      }
    });

    return matches;
  }

  /**
   * Check if event name matches wildcard pattern
   */
  private matchesWildcard(eventName: string, pattern: string): boolean {
    const regex = new RegExp(
      '^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$'
    );
    return regex.test(eventName);
  }

  /**
   * Remove once listener after execution
   */
  private removeOnceListener(listener: EventListener, eventName: string): void {
    this.onceEvents.delete(listener.id);

    if (this.events.has(eventName)) {
      const listeners = this.events.get(eventName)!;
      const index = listeners.findIndex((l) => l.id === listener.id);
      if (index !== -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /**
   * Create listener object
   */
  private createListener<T = any>(
    callback: EventCallback<T>,
    options: EventOptions = {}
  ): EventListener<T> {
    return {
      id: this.generateId(),
      callback,
      priority: options.priority || EventBus.PRIORITY_NORMAL,
      context: options.context || null,
      namespace: options.namespace || null,
      once: options.once || false,
      created: Date.now(),
    };
  }

  /**
   * Create event object
   */
  private createEvent<T = any>(
    name: string,
    data: T | null,
    options: EmitOptions = {}
  ): EventData<T> {
    return {
      name,
      data: data as T,
      timestamp: Date.now(),
      stopPropagation: false,
      preventDefault: false,
      async: options.async || false,
      stop() {
        this.stopPropagation = true;
      },
      prevent() {
        this.preventDefault = true;
      },
    };
  }

  /**
   * Namespace management
   */
  private registerNamespace(
    namespace: string,
    eventName: string,
    listener: EventListener
  ): void {
    if (!this.namespaces.has(namespace)) {
      this.namespaces.set(namespace, new Map());
    }

    const nsEvents = this.namespaces.get(namespace)!;
    if (!nsEvents.has(eventName)) {
      nsEvents.set(eventName, []);
    }

    nsEvents.get(eventName)!.push(listener);
  }

  private unregisterFromNamespace(listener: EventListener): void {
    if (!listener.namespace) return;

    const nsEvents = this.namespaces.get(listener.namespace);
    if (nsEvents) {
      nsEvents.forEach((listeners, eventName) => {
        const index = listeners.findIndex((l) => l.id === listener.id);
        if (index !== -1) {
          listeners.splice(index, 1);
          if (listeners.length === 0) {
            nsEvents.delete(eventName);
          }
        }
      });
    }
  }

  /**
   * Remove all listeners from namespace
   */
  public offNamespace(namespace: string): EventBus {
    if (!this.namespaces.has(namespace)) return this;

    const nsEvents = this.namespaces.get(namespace)!;

    nsEvents.forEach((listeners, eventName) => {
      listeners.forEach((listener) => {
        this.off(eventName, listener.callback);
      });
    });

    this.namespaces.delete(namespace);
    this.debugLog(
      'offNamespace',
      `Removed all listeners from namespace "${namespace}"`
    );

    return this;
  }

  /**
   * Utility methods
   */
  private normalizeEventName(eventName: string): string {
    return eventName.toLowerCase().trim();
  }

  private generateId(): string {
    return Math.random().toString(36).substr(2, 9) + Date.now().toString(36);
  }

  private checkListenerLimits(eventName: string): void {
    const listeners = this.events.get(eventName) || [];

    if (listeners.length >= this.config.maxListeners) {
      throw new Error(
        `EventBus: Maximum listeners (${this.config.maxListeners}) exceeded for event "${eventName}"`
      );
    }

    if (listeners.length >= this.warningThreshold) {
      console.warn(
        `EventBus: High number of listeners (${listeners.length}) for event "${eventName}". Consider reviewing your event architecture.`
      );
    }
  }

  private addToHistory<T = any>(eventName: string, data: T | null): void {
    this.eventHistory.unshift({
      name: eventName,
      data,
      timestamp: Date.now(),
    });

    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory = this.eventHistory.slice(0, this.maxHistorySize);
    }
  }

  /**
   * Error handling
   */
  private handleError(
    operation: string,
    error: Error,
    event: EventData,
    listener: EventListener | null = null
  ): void {
    const errorInfo: EventError = {
      operation,
      error,
      event: event.name,
      timestamp: Date.now(),
      listener: listener ? listener.id : null,
    };

    if (this.config.errorHandler) {
      try {
        this.config.errorHandler(errorInfo);
      } catch (handlerError) {
        console.error('EventBus: Error in error handler:', handlerError);
      }
    } else {
      console.error('EventBus Error:', errorInfo);
    }

    // Emit error event (be careful of infinite loops)
    if (event.name !== 'eventbus:error') {
      setTimeout(() => {
        this.emit('eventbus:error', errorInfo);
      }, 0);
    }
  }

  /**
   * Debug methods
   */
  public enableDebugMode(): void {
    this.config.enableDebug = true;

    // Log all events
    this.on(
      '*',
      (data, event) => {
        console.log(`[EventBus Debug] ${event.name}:`, data);
      },
      { priority: EventBus.PRIORITY_LOW }
    );
  }

  private debugLog(operation: string, message: string, data: any = null): void {
    if (this.config.enableDebug) {
      console.log(`[EventBus:${operation}] ${message}`, data || '');
    }
  }

  /**
   * Information methods
   */
  public getEventNames(): string[] {
    return Array.from(this.events.keys());
  }

  public getListenerCount(eventName: string | null = null): number {
    if (eventName) {
      const listeners = this.events.get(this.normalizeEventName(eventName));
      return listeners ? listeners.length : 0;
    }

    let total = 0;
    this.events.forEach((listeners) => {
      total += listeners.length;
    });
    return total;
  }

  public getNamespaces(): string[] {
    return Array.from(this.namespaces.keys());
  }

  public getHistory(limit = 10): EventHistory[] {
    return this.eventHistory.slice(0, limit);
  }

  public getStats(): EventStats {
    return {
      totalEvents: this.events.size,
      totalListeners: this.getListenerCount(),
      namespaces: this.namespaces.size,
      historySize: this.eventHistory.length,
      onceEvents: this.onceEvents.size,
    };
  }

  /**
   * Advanced features
   */

  /**
   * Pipe events từ EventBus này sang EventBus khác
   */
  public pipe(targetEventBus: EventBus, eventPattern = '*'): EventBus {
    return this.on(eventPattern, (data, event) => {
      targetEventBus.emit(event.name, data);
    });
  }

  /**
   * Create event namespace proxy
   */
  public namespace(namespace: string): EventNamespace {
    return {
      on: <T = any>(
        eventName: string,
        callback: EventCallback<T>,
        options: EventOptions = {}
      ) => {
        return this.on(eventName, callback, { ...options, namespace });
      },

      once: <T = any>(
        eventName: string,
        callback: EventCallback<T>,
        options: EventOptions = {}
      ) => {
        return this.once(eventName, callback, { ...options, namespace });
      },

      off: (
        eventName: string,
        callback?: EventCallback,
        options: EventOptions = {}
      ) => {
        return this.off(eventName, callback || null, { ...options, namespace });
      },

      emit: <T = any>(
        eventName: string,
        data?: T,
        options: EmitOptions = {}
      ) => {
        return this.emit(`${namespace}:${eventName}`, data || null, options);
      },

      destroy: () => {
        return this.offNamespace(namespace);
      },
    };
  }

  /**
   * Wait for event promise
   */
  public waitFor<T = any>(
    eventName: string,
    timeout = 5000
  ): Promise<WaitForResult<T>> {
    return new Promise((resolve, reject) => {
      let timeoutId: NodeJS.Timeout | null = null;

      const cleanup = () => {
        if (timeoutId) clearTimeout(timeoutId);
        this.off(eventName, listener);
      };

      const listener = (data: T, event: EventData<T>) => {
        cleanup();
        resolve({ data, event });
      };

      this.once(eventName, listener);

      if (timeout > 0) {
        timeoutId = setTimeout(() => {
          cleanup();
          reject(
            new Error(
              `EventBus.waitFor: Timeout waiting for event "${eventName}"`
            )
          );
        }, timeout);
      }
    });
  }

  /**
   * Batch operations
   */
  public batch(operations: EventOperation[]): any[] {
    const results: any[] = [];

    operations.forEach((op) => {
      try {
        switch (op.type) {
          case 'on':
            if (op.callback) {
              results.push(
                this.on(
                  op.event,
                  op.callback,
                  (op.options as EventOptions) || {}
                )
              );
            }
            break;
          case 'off':
            results.push(
              this.off(
                op.event,
                op.callback || null,
                (op.options as EventOptions) || {}
              )
            );
            break;
          case 'emit':
            results.push(
              this.emit(op.event, op.data, (op.options as EmitOptions) || {})
            );
            break;
          default:
            throw new Error(`Unknown operation type: ${(op as any).type}`);
        }
      } catch (error) {
        results.push({ error });
      }
    });

    return results;
  }

  /**
   * Performance measurement
   */
  public measure(eventName: string, operation: string): EventBus {
    const start = performance.now();

    return this.once(eventName, () => {
      const end = performance.now();
      const duration = end - start;

      this.emit('eventbus:performance', {
        event: eventName,
        operation,
        duration,
        timestamp: Date.now(),
      });
    });
  }

  /**
   * Cleanup and destroy
   */
  public clear(): EventBus {
    this.events.clear();
    this.onceEvents.clear();
    this.namespaces.clear();
    this.eventHistory = [];

    this.debugLog('clear', 'All events and listeners cleared');
    return this;
  }

  public destroy(): void {
    this.isDestroying = true;

    // Emit destroy event
    this.emit('eventbus:destroy');

    // Clear all data
    this.clear();

    // Reset singleton
    EventBus.instance = null;

    console.info('EventBus destroyed successfully');
  }
}

// Export singleton instance
export default EventBus.getInstance();
