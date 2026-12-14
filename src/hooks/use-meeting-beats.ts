"use client";

import * as React from "react";
import type { LiveConversation, QuickSuggestion } from "@/lib/cue-engine";
import { ExternalStore } from "@/lib/external-store";

interface BeatCallbacks {
  onBeatStart: () => void;
  onHeardLine: (line: string) => void;
  onSuggestions: (items: QuickSuggestion[]) => void;
}

class MeetingBeatsController {
  private timers: number[] = [];
  readonly store: ExternalStore<boolean>;

  constructor() {
    this.store = new ExternalStore<boolean>(false, {
      onDetach: () => this.clearTimers(),
    });
  }

  private clearTimers(): void {
    if (typeof window !== "undefined") {
      this.timers.forEach((id) => window.clearTimeout(id));
    }
    this.timers = [];
  }

  stop = (): void => {
    this.clearTimers();
    this.store.setState(false);
  };

  play = (conversation: LiveConversation, callbacks: BeatCallbacks): void => {
    this.clearTimers();
    callbacks.onBeatStart();
    callbacks.onSuggestions([]);
    callbacks.onHeardLine("Listening for meeting context…");
    this.store.setState(true);

    if (typeof window === "undefined") return;

    conversation.beats.forEach((beat, idx) => {
      const id = window.setTimeout(() => {
        callbacks.onHeardLine(beat.caption);
        callbacks.onSuggestions(conversation.suggestions.slice(0, beat.visibleSuggestions));
        if (idx === conversation.beats.length - 1) {
          this.store.setState(false);
        }
      }, beat.delayMs);
      this.timers.push(id);
    });
  };
}

export function useMeetingBeats(callbacks: BeatCallbacks) {
  const controllerRef = React.useRef<MeetingBeatsController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new MeetingBeatsController();
  }
  const controller = controllerRef.current;

  const callbacksRef = React.useRef(callbacks);
  callbacksRef.current = callbacks;

  const playingBeats = React.useSyncExternalStore(
    controller.store.subscribe,
    controller.store.getSnapshot,
    () => false
  );

  const playBeats = React.useCallback(
    (conversation: LiveConversation) => controller.play(conversation, callbacksRef.current),
    [controller]
  );

  const stopBeats = React.useCallback(() => controller.stop(), [controller]);

  return { playingBeats, playBeats, stopBeats };
}
