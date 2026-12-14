"use client";

import * as React from "react";
import { ExternalStore } from "@/lib/external-store";

class ToastController {
  private timerId: number | null = null;
  readonly store: ExternalStore<string | null>;

  constructor() {
    this.store = new ExternalStore<string | null>(null, {
      onDetach: () => this.clearTimer(),
    });
  }

  private clearTimer(): void {
    if (this.timerId !== null && typeof window !== "undefined") {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  notify = (message: string, durationMs = 2200): void => {
    this.clearTimer();
    this.store.setState(message);
    if (typeof window !== "undefined") {
      this.timerId = window.setTimeout(() => {
        this.store.setState((current) => (current === message ? null : current));
        this.timerId = null;
      }, durationMs);
    }
  };
}

export function useToast(durationMs = 2200) {
  const controllerRef = React.useRef<ToastController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new ToastController();
  }
  const controller = controllerRef.current;

  const toast = React.useSyncExternalStore(
    controller.store.subscribe,
    controller.store.getSnapshot,
    () => null
  );

  const notify = React.useCallback(
    (message: string) => controller.notify(message, durationMs),
    [controller, durationMs]
  );

  return { toast, notify };
}
