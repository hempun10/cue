"use client";

import * as React from "react";
import type { QuickSuggestion } from "@/lib/cue-engine";

interface SuggestionStripProps {
  suggestions: QuickSuggestion[];
  activeSuggestionId: string | null;
  expanded: boolean;
  onSelect: (suggestion: QuickSuggestion) => void;
}

export function SuggestionStrip({
  suggestions,
  activeSuggestionId,
  expanded,
  onSelect,
}: SuggestionStripProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 px-1" role="group" aria-label="Quick question suggestions">
      {suggestions.map((suggestion) => {
        const isActive = expanded && activeSuggestionId === suggestion.id;
        return (
          <button
            key={suggestion.id}
            type="button"
            onClick={() => onSelect(suggestion)}
            className={
              isActive
                ? "cue-panel-enter inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-active)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] shadow-[0_0_0_1px_oklch(1_0_0/0.16),0_6px_18px_-6px_oklch(0_0_0/0.6)] transition-[background-color,transform] duration-150 ease-out active:scale-[0.96] cursor-pointer"
                : "cue-pill-surface cue-panel-enter inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[oklch(0.22_0.006_260/0.92)] transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.96] cursor-pointer"
            }
          >
            <span
              className={
                isActive
                  ? "h-1.5 w-1.5 rounded-full bg-[var(--accent-solid)]"
                  : "h-1.5 w-1.5 rounded-full bg-[oklch(1_0_0/0.28)]"
              }
            />
            <span>{suggestion.label}</span>
          </button>
        );
      })}
    </div>
  );
}
