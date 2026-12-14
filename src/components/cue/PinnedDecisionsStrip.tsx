"use client";

import * as React from "react";
import { Check, Copy, Pin } from "lucide-react";

export interface PinnedNote {
  id: string;
  title: string;
  summary: string;
}

interface PinnedDecisionsStripProps {
  pins: PinnedNote[];
  onCopyBrief: () => void;
}

export function PinnedDecisionsStrip({ pins, onCopyBrief }: PinnedDecisionsStripProps) {
  if (pins.length === 0) return null;

  return (
    <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
          <Pin className="h-3 w-3" strokeWidth={1.7} />
          Pinned from call ({pins.length})
        </span>
        <button
          type="button"
          onClick={onCopyBrief}
          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
        >
          <Copy className="h-3 w-3" strokeWidth={1.7} />
          Copy brief
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {pins.map((pin) => (
          <span
            key={pin.id}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[oklch(1_0_0/0.045)] px-2.5 py-1 text-[11.5px] text-[var(--text-primary)]"
          >
            <Check className="h-3 w-3 text-[var(--status-positive)]" strokeWidth={2} />
            {pin.title}
          </span>
        ))}
      </div>
    </div>
  );
}
