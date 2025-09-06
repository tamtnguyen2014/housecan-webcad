/**
 * EventBus.js - Global Event Management System
 *
 * Singleton EventBus cho Floor Plan application
 * Hỗ trợ pub/sub pattern, namespaced events, priority handling, và async operations
 */

export class EventBus {
  static instance = null
  static PRIORITY_HIGH = 100
  static PRIORITY_NORMAL = 50
  static PRIORITY_LOW = 10

  constructor() {
    if (EventBus.instance) {
      return EventBus.instance
    }

    // Event storage
    this.events = new Map()
    this.onceEvents = new Set()
    this.namespaces = new Map()

    // Configuration
    this.config = {
      maxListeners: 100,
      enableDebug: false,
      enableAsync: true,
      errorHandler: null,
      enableWildcard: true,
    }

    // Internal state
    this.isDestroying = false
    this.eventHistory = []
    this.maxHistorySize = 50
    this.warningThreshold = 10

    EventBus.instance = this
  }

  /**
   * Get singleton instance
   */
  static getInstance() {
    if (!EventBus.instance) {
      EventBus.instance = new EventBus()
    }
    return EventBus.instance
  }

  /**
   * Configure EventBus settings
   */
  configure(options = {}) {
    this.config = {
      ...this.config,
      ...options,
    }

    if (this.config.enableDebug) {
      this.enableDebugMode()
    }

    return this
  }

  /**
   * Subscribe to event
   * @param {string} eventName - Event name (supports namespaces: 'module:event')
   * @param {function} callback - Event handler
   * @param {object} options - Options {priority, once, context, namespace}
   */
  on(eventName, callback, options = {}) {
    if (typeof eventName !== 'string' || typeof callback !== 'function') {
      throw new Error('EventBus.on: eventName must be string and callback must be function')
    }

    if (this.isDestroying) {
      console.warn('EventBus: Attempting to add listener while destroying')
      return this
    }

    const listener = this.createListener(callback, options)
    const normalizedName = this.normalizeEventName(eventName)

    // Check listener limits
    this.checkListenerLimits(normalizedName)

    // Add to events map
    if (!this.events.has(normalizedName)) {
      this.events.set(normalizedName, [])
    }

    const listeners = this.events.get(normalizedName)
    listeners.push(listener)

    // Sort by priority (highest first)
    listeners.sort((a, b) => b.priority - a.priority)

    // Handle namespace registration
    if (options.namespace) {
      this.registerNamespace(options.namespace, normalizedName, listener)
    }

    // Mark as once event if needed
    if (options.once) {
      this.onceEvents.add(listener.id)
    }

    this.debugLog('on', `Added listener for "${eventName}"`, {
      priority: listener.priority,
      listenersCount: listeners.length,
    })

    return this
  }

  /**
   * Subscribe to event (one-time only)
   */
  once(eventName, callback, options = {}) {
    return this.on(eventName, callback, { ...options, once: true })
  }

  /**
   * Unsubscribe from event
   */
  off(eventName, callback = null, options = {}) {
    if (typeof eventName !== 'string') {
      throw new Error('EventBus.off: eventName must be string')
    }

    const normalizedName = this.normalizeEventName(eventName)

    if (!this.events.has(normalizedName)) {
      return this
    }

    const listeners = this.events.get(normalizedName)

    if (callback === null) {
      // Remove all listeners for this event
      listeners.forEach((listener) => {
        this.onceEvents.delete(listener.id)
        this.unregisterFromNamespace(listener)
      })
      listeners.length = 0
      this.debugLog('off', `Removed all listeners for "${eventName}"`)
    } else {
      // Remove specific callback
      const index = listeners.findIndex(
        (listener) =>
          listener.callback === callback ||
          (options.context && listener.context === options.context),
      )

      if (index !== -1) {
        const removedListener = listeners.splice(index, 1)[0]
        this.onceEvents.delete(removedListener.id)
        this.unregisterFromNamespace(removedListener)
        this.debugLog('off', `Removed specific listener for "${eventName}"`)
      }
    }

    // Clean up empty event arrays
    if (listeners.length === 0) {
      this.events.delete(normalizedName)
    }

    return this
  }

  /**
   * Emit event to all subscribers
   * @param {string} eventName - Event name
   * @param {*} data - Event data payload
   * @param {object} options - Emit options {async, stopPropagation}
   */
  emit(eventName, data = null, options = {}) {
    if (typeof eventName !== 'string') {
      throw new Error('EventBus.emit: eventName must be string')
    }

    if (this.isDestroying) {
      return this
    }

    const normalizedName = this.normalizeEventName(eventName)
    const emitOptions = {
      async: this.config.enableAsync,
      stopPropagation: false,
      ...options,
    }

    // Add to history
    this.addToHistory(normalizedName, data)

    // Get listeners including wildcard matches
    const listeners = this.getListenersForEvent(normalizedName)

    if (listeners.length === 0) {
      this.debugLog('emit', `No listeners found for "${eventName}"`)
      return this
    }

    this.debugLog('emit', `Emitting "${eventName}" to ${listeners.length} listeners`, data)

    // Create event object
    const event = this.createEvent(normalizedName, data, emitOptions)

    if (emitOptions.async) {
      this.emitAsync(listeners, event)
    } else {
      this.emitSync(listeners, event)
    }

    return this
  }

  /**
   * Emit event asynchronously
   */
  async emitAsync(listeners, event) {
    const promises = listeners.map((listener) => this.executeListener(listener, event))

    try {
      await Promise.allSettled(promises)
    } catch (error) {
      this.handleError('emitAsync', error, event)
    }
  }

  /**
   * Emit event synchronously
   */
  emitSync(listeners, event) {
    for (const listener of listeners) {
      try {
        if (event.stopPropagation) break
        this.executeListener(listener, event)
      } catch (error) {
        this.handleError('emitSync', error, event)
      }
    }
  }

  /**
   * Execute individual listener
   */
  executeListener(listener, event) {
    try {
      // Check if listener should be removed after execution
      const shouldRemoveAfter = this.onceEvents.has(listener.id)

      // Execute callback
      const result = listener.context
        ? listener.callback.call(listener.context, event.data, event)
        : listener.callback(event.data, event)

      // Remove once listeners
      if (shouldRemoveAfter) {
        this.removeOnceListener(listener, event.name)
      }

      return result
    } catch (error) {
      this.handleError('executeListener', error, event, listener)
      throw error
    }
  }

  /**
   * Get all listeners for event (including wildcards)
   */
  getListenersForEvent(eventName) {
    let listeners = []

    // Direct match
    if (this.events.has(eventName)) {
      listeners.push(...this.events.get(eventName))
    }

    // Wildcard matches if enabled
    if (this.config.enableWildcard) {
      listeners.push(...this.getWildcardMatches(eventName))
    }

    // Sort by priority
    listeners.sort((a, b) => b.priority - a.priority)

    return listeners
  }

  /**
   * Get wildcard pattern matches
   */
  getWildcardMatches(eventName) {
    const matches = []

    for (const [pattern, patternListeners] of this.events) {
      if (pattern.includes('*') && this.matchesWildcard(eventName, pattern)) {
        matches.push(...patternListeners)
      }
    }

    return matches
  }

  /**
   * Check if event name matches wildcard pattern
   */
  matchesWildcard(eventName, pattern) {
    const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$')
    return regex.test(eventName)
  }

  /**
   * Remove once listener after execution
   */
  removeOnceListener(listener, eventName) {
    this.onceEvents.delete(listener.id)

    if (this.events.has(eventName)) {
      const listeners = this.events.get(eventName)
      const index = listeners.findIndex((l) => l.id === listener.id)
      if (index !== -1) {
        listeners.splice(index, 1)
      }
    }
  }

  /**
   * Create listener object
   */
  createListener(callback, options = {}) {
    return {
      id: this.generateId(),
      callback,
      priority: options.priority || EventBus.PRIORITY_NORMAL,
      context: options.context || null,
      namespace: options.namespace || null,
      once: options.once || false,
      created: Date.now(),
    }
  }

  /**
   * Create event object
   */
  createEvent(name, data, options = {}) {
    return {
      name,
      data,
      timestamp: Date.now(),
      stopPropagation: false,
      preventDefault: false,
      async: options.async || false,
      stop() {
        this.stopPropagation = true
      },
      prevent() {
        this.preventDefault = true
      },
    }
  }

  /**
   * Namespace management
   */
  registerNamespace(namespace, eventName, listener) {
    if (!this.namespaces.has(namespace)) {
      this.namespaces.set(namespace, new Map())
    }

    const nsEvents = this.namespaces.get(namespace)
    if (!nsEvents.has(eventName)) {
      nsEvents.set(eventName, [])
    }

    nsEvents.get(eventName).push(listener)
  }

  unregisterFromNamespace(listener) {
    if (!listener.namespace) return

    const nsEvents = this.namespaces.get(listener.namespace)
    if (nsEvents) {
      for (const [eventName, listeners] of nsEvents) {
        const index = listeners.findIndex((l) => l.id === listener.id)
        if (index !== -1) {
          listeners.splice(index, 1)
          if (listeners.length === 0) {
            nsEvents.delete(eventName)
          }
        }
      }
    }
  }

  /**
   * Remove all listeners from namespace
   */
  offNamespace(namespace) {
    if (!this.namespaces.has(namespace)) return this

    const nsEvents = this.namespaces.get(namespace)

    for (const [eventName, listeners] of nsEvents) {
      listeners.forEach((listener) => {
        this.off(eventName, listener.callback)
      })
    }

    this.namespaces.delete(namespace)
    this.debugLog('offNamespace', `Removed all listeners from namespace "${namespace}"`)

    return this
  }

  /**
   * Utility methods
   */
  normalizeEventName(eventName) {
    return eventName.toLowerCase().trim()
  }

  generateId() {
    return Math.random().toString(36).substr(2, 9) + Date.now().toString(36)
  }

  checkListenerLimits(eventName) {
    const listeners = this.events.get(eventName) || []

    if (listeners.length >= this.config.maxListeners) {
      throw new Error(
        `EventBus: Maximum listeners (${this.config.maxListeners}) exceeded for event "${eventName}"`,
      )
    }

    if (listeners.length >= this.warningThreshold) {
      console.warn(
        `EventBus: High number of listeners (${listeners.length}) for event "${eventName}". Consider reviewing your event architecture.`,
      )
    }
  }

  addToHistory(eventName, data) {
    this.eventHistory.unshift({
      name: eventName,
      data,
      timestamp: Date.now(),
    })

    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory = this.eventHistory.slice(0, this.maxHistorySize)
    }
  }

  /**
   * Error handling
   */
  handleError(operation, error, event, listener = null) {
    const errorInfo = {
      operation,
      error,
      event: event.name,
      timestamp: Date.now(),
      listener: listener ? listener.id : null,
    }

    if (this.config.errorHandler) {
      try {
        this.config.errorHandler(errorInfo)
      } catch (handlerError) {
        console.error('EventBus: Error in error handler:', handlerError)
      }
    } else {
      console.error('EventBus Error:', errorInfo)
    }

    // Emit error event (be careful of infinite loops)
    if (event.name !== 'eventbus:error') {
      setTimeout(() => {
        this.emit('eventbus:error', errorInfo)
      }, 0)
    }
  }

  /**
   * Debug methods
   */
  enableDebugMode() {
    this.config.enableDebug = true

    // Log all events
    this.on(
      '*',
      (data, event) => {
        console.log(`[EventBus Debug] ${event.name}:`, data)
      },
      { priority: EventBus.PRIORITY_LOW },
    )
  }

  debugLog(operation, message, data = null) {
    if (this.config.enableDebug) {
      console.log(`[EventBus:${operation}] ${message}`, data || '')
    }
  }

  /**
   * Information methods
   */
  getEventNames() {
    return Array.from(this.events.keys())
  }

  getListenerCount(eventName = null) {
    if (eventName) {
      const listeners = this.events.get(this.normalizeEventName(eventName))
      return listeners ? listeners.length : 0
    }

    let total = 0
    for (const listeners of this.events.values()) {
      total += listeners.length
    }
    return total
  }

  getNamespaces() {
    return Array.from(this.namespaces.keys())
  }

  getHistory(limit = 10) {
    return this.eventHistory.slice(0, limit)
  }

  getStats() {
    return {
      totalEvents: this.events.size,
      totalListeners: this.getListenerCount(),
      namespaces: this.namespaces.size,
      historySize: this.eventHistory.length,
      onceEvents: this.onceEvents.size,
    }
  }

  /**
   * Advanced features
   */

  /**
   * Pipe events từ EventBus này sang EventBus khác
   */
  pipe(targetEventBus, eventPattern = '*') {
    return this.on(eventPattern, (data, event) => {
      targetEventBus.emit(event.name, data)
    })
  }

  /**
   * Create event namespace proxy
   */
  namespace(namespace) {
    return {
      on: (eventName, callback, options = {}) => {
        return this.on(eventName, callback, { ...options, namespace })
      },

      once: (eventName, callback, options = {}) => {
        return this.once(eventName, callback, { ...options, namespace })
      },

      off: (eventName, callback, options = {}) => {
        return this.off(eventName, callback, { ...options, namespace })
      },

      emit: (eventName, data, options = {}) => {
        return this.emit(`${namespace}:${eventName}`, data, options)
      },

      destroy: () => {
        return this.offNamespace(namespace)
      },
    }
  }

  /**
   * Wait for event promise
   */
  waitFor(eventName, timeout = 5000) {
    return new Promise((resolve, reject) => {
      let timeoutId = null

      const cleanup = () => {
        if (timeoutId) clearTimeout(timeoutId)
        this.off(eventName, listener)
      }

      const listener = (data, event) => {
        cleanup()
        resolve({ data, event })
      }

      this.once(eventName, listener)

      if (timeout > 0) {
        timeoutId = setTimeout(() => {
          cleanup()
          reject(new Error(`EventBus.waitFor: Timeout waiting for event "${eventName}"`))
        }, timeout)
      }
    })
  }

  /**
   * Batch operations
   */
  batch(operations) {
    const results = []

    operations.forEach((op) => {
      try {
        switch (op.type) {
          case 'on':
            results.push(this.on(op.event, op.callback, op.options))
            break
          case 'off':
            results.push(this.off(op.event, op.callback, op.options))
            break
          case 'emit':
            results.push(this.emit(op.event, op.data, op.options))
            break
          default:
            throw new Error(`Unknown operation type: ${op.type}`)
        }
      } catch (error) {
        results.push({ error })
      }
    })

    return results
  }

  /**
   * Performance measurement
   */
  measure(eventName, operation) {
    const start = performance.now()

    return this.once(eventName, () => {
      const end = performance.now()
      const duration = end - start

      this.emit('eventbus:performance', {
        event: eventName,
        operation,
        duration,
        timestamp: Date.now(),
      })

      return duration
    })
  }

  /**
   * Cleanup and destroy
   */
  clear() {
    this.events.clear()
    this.onceEvents.clear()
    this.namespaces.clear()
    this.eventHistory = []

    this.debugLog('clear', 'All events and listeners cleared')
    return this
  }

  destroy() {
    this.isDestroying = true

    // Emit destroy event
    this.emit('eventbus:destroy')

    // Clear all data
    this.clear()

    // Reset singleton
    EventBus.instance = null

    console.info('EventBus destroyed successfully')
  }
}

// Export singleton instance
export default EventBus.getInstance()
