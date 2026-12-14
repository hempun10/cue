"use client";

import * as React from "react";
import type { LiveConversation, QuickSuggestion } from "@/lib/cue-engine";

interface UseMeetingBeatsOptions {
  onBeatStart: () => void;
  onHeardLine: (line: string) => void;
  onSuggestions: (items: QuickSuggestion[]) => void;
}

export function useMeetingBeats({
  onBeatStart,
  onHeardLine,
  onSuggestions,
}: UseMeetingBeatsOptions) {
  const timersRef = React.useRef<number[]>([]);
  const [playingBeats, setPlayingBeats] = React.useState(false);

  const stopBeats = React.useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    setPlayingBeats(false);
  }, []);

  const playBeats = React.useCallback(
    (conversation: LiveConversation) => {
      stopBeats();
      onBeatStart();
      onSuggestions([]);
      onHeardLine("Listening for meeting context…");
      setPlayingBeats(true);

      conversation.beats.forEach((beat, idx) => {
        const id = window.setTimeout(() => {
          onHeardLine(beat.caption);
          onSuggestions(conversation.suggestions.slice(0, beat.visibleSuggestions));
          if (idx === conversation.beats.length - 1) {
            setPlayingBeats(false);
          }
        }, beat.delayMs);
        timersRef.current.push(id);
      });
    },
    [onBeatStart, onHeardLine, onSuggestions, stopBeats]
  );

  React.useEffect(() => stopBeats, [stopBeats]);

  return { playingBeats, playBeats, stopBeats };
}
