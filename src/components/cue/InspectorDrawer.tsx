"use client";

import * as React from "react";
import type { OpenUIError } from "@openuidev/react-lang";

interface InspectorDrawerProps {
  engine: string;
  code: string;
  liveVars: Record<string, unknown>;
  parseErrors: OpenUIError[];
}

export function InspectorDrawer({
  engine,
  code,
  liveVars,
  parseErrors,
}: InspectorDrawerProps) {
  const varEntries = Object.entries(liveVars);

  return (
    <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-mono">
        <span className="text-[var(--text-secondary)]">OpenUI Lang · {engine}</span>
        <span
          className={
            parseErrors.length === 0
              ? "text-[var(--status-positive)]"
              : "text-[var(--status-negative)]"
          }
        >
          {parseErrors.length === 0 ? "0 parse errors" : `${parseErrors.length} errors`}
        </span>
      </div>

      {varEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {varEntries.map(([key, value]) => (
            <span
              key={key}
              className="rounded-[6px] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] tabular text-[var(--accent-text)]"
            >
              {key} = {JSON.stringify(value)}
            </span>
          ))}
        </div>
      )}

      <pre className="max-h-40 overflow-auto rounded-[10px] bg-[oklch(0_0_0/0.35)] p-3 font-mono text-[11px] leading-[1.5] text-[var(--text-secondary)]">
        {code}
      </pre>
    </div>
  );
}
