export type StoreListener = () => void;

export interface StoreLifecycle {
  onAttach?: () => void;
  onDetach?: () => void;
}

/**
 * Minimal external store primitive designed for React 19's `useSyncExternalStore`.
 * Handles mount/unmount lifecycle cleanly when subscriber count transitions 0 <-> 1
 * without requiring any `useEffect` hooks in components.
 */
export class ExternalStore<T> {
  private state: T;
  private readonly listeners = new Set<StoreListener>();
  private readonly lifecycle: StoreLifecycle;

  constructor(initialState: T, lifecycle: StoreLifecycle = {}) {
    this.state = initialState;
    this.lifecycle = lifecycle;
  }

  getSnapshot = (): T => this.state;

  subscribe = (listener: StoreListener): (() => void) => {
    const wasEmpty = this.listeners.size === 0;
    this.listeners.add(listener);
    if (wasEmpty) {
      this.lifecycle.onAttach?.();
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.lifecycle.onDetach?.();
      }
    };
  };

  setState(next: T | ((prev: T) => T)): void {
    const resolved = typeof next === "function" ? (next as (prev: T) => T)(this.state) : next;
    if (Object.is(resolved, this.state)) return;
    this.state = resolved;
    this.listeners.forEach((listener) => listener());
  }
}
