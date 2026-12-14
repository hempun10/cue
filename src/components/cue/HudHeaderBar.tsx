"use client";

import * as React from "react";
import {
  ChevronDown,
  ChevronUp,
  Code2,
  KeyRound,
  Mic,
  MicOff,
  Monitor,
  PictureInPicture2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface HudHeaderBarProps {
  heardLine: string;
  micActive: boolean;
  isNativeMac: boolean;
  pipSupported: boolean;
  isFloating: boolean;
  hasApiKey: boolean;
  showKeyRow: boolean;
  keyDraft: string;
  showInspector: boolean;
  expanded: boolean;
  onToggleMic: () => void;
  onCaptureScreen: () => void;
  onTogglePiP: () => void;
  onToggleKeyRow: () => void;
  onKeyDraftChange: (value: string) => void;
  onSaveKey: () => void;
  onCloseKeyRow: () => void;
  onToggleInspector: () => void;
  onToggleExpanded: () => void;
}

export function HudHeaderBar({
  heardLine,
  micActive,
  isNativeMac,
  pipSupported,
  isFloating,
  hasApiKey,
  showKeyRow,
  keyDraft,
  showInspector,
  expanded,
  onToggleMic,
  onCaptureScreen,
  onTogglePiP,
  onToggleKeyRow,
  onKeyDraftChange,
  onSaveKey,
  onCloseKeyRow,
  onToggleInspector,
  onToggleExpanded,
}: HudHeaderBarProps) {
  return (
    <>
      <div className="cue-pill-surface rounded-[16px] px-3 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[var(--accent-soft)]">
            <div className="flex items-center gap-[2px] h-3">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="w-[2px] h-full rounded-full bg-[var(--accent-solid)]"
                  style={{
                    animation: `cueEq ${0.7 + i * 0.16}s ease-in-out infinite`,
                    opacity: micActive ? 1 : 0.7,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]">
                Cue
              </span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {micActive ? "Listening live" : "Listening to call"}
              </span>
            </div>
            <p className="truncate text-[12px] text-[var(--text-secondary)] leading-[1.3]">
              {heardLine}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant={micActive ? "destructive" : "ghost"}
            size="icon"
            onClick={onToggleMic}
            title={micActive ? "Stop live mic" : "Listen to live microphone"}
            aria-label={micActive ? "Stop live mic" : "Listen to live microphone"}
          >
            {micActive ? (
              <MicOff className="h-3.5 w-3.5" strokeWidth={1.7} />
            ) : (
              <Mic className="h-3.5 w-3.5" strokeWidth={1.7} />
            )}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onCaptureScreen}
            title="Glance at screen behind Cue"
            aria-label="Glance at screen"
          >
            <Monitor className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          {!isNativeMac && pipSupported && (
            <Button
              variant={isFloating ? "primary" : "ghost"}
              size="icon"
              onClick={onTogglePiP}
              title="Float always-on-top over Zoom, Meet, or Slack"
              aria-label="Float over apps"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" strokeWidth={1.7} />
            </Button>
          )}
          <Button
            variant={hasApiKey || showKeyRow ? "secondary" : "ghost"}
            size="icon"
            onClick={onToggleKeyRow}
            title="OpenAI API key"
            aria-label="OpenAI API key"
          >
            <KeyRound className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          <Button
            variant={showInspector ? "secondary" : "ghost"}
            size="icon"
            onClick={onToggleInspector}
            title="Inspect live OpenUI Lang & reactive $variables"
            aria-label="Inspect OpenUI Lang"
          >
            <Code2 className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleExpanded}
            title={expanded ? "Collapse HUD (Esc)" : "Expand visual canvas"}
            aria-label={expanded ? "Collapse HUD" : "Expand HUD"}
          >
            {expanded ? (
              <ChevronUp className="h-4 w-4" strokeWidth={1.7} />
            ) : (
              <ChevronDown className="h-4 w-4" strokeWidth={1.7} />
            )}
          </Button>
        </div>
      </div>

      {showKeyRow && (
        <div className="cue-pill-surface cue-panel-enter rounded-[14px] px-3 py-2 flex items-center gap-2">
          <input
            type="password"
            value={keyDraft}
            onChange={(e) => onKeyDraftChange(e.target.value)}
            placeholder="OpenAI key (sk-..., memory only — never saved to disk)"
            autoComplete="off"
            spellCheck={false}
            className="flex-1 bg-transparent text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            aria-label="OpenAI API key input"
          />
          <Button variant="primary" size="xs" onClick={onSaveKey}>
            Save
          </Button>
          <Button variant="ghost" size="icon" onClick={onCloseKeyRow} aria-label="Close key bar">
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
        </div>
      )}
    </>
  );
}
