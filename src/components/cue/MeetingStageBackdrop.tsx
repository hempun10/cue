"use client";

import * as React from "react";
import { Play, Square, Video, Volume2 } from "lucide-react";
import type { LiveConversation } from "@/lib/cue-engine";

interface MeetingStageBackdropProps {
  conversations: LiveConversation[];
  activeConversation: LiveConversation;
  playingBeats: boolean;
  onSelectConversation: (conversation: LiveConversation) => void;
  onToggleBeats: () => void;
}

export function MeetingStageBackdrop({
  conversations,
  activeConversation,
  playingBeats,
  onSelectConversation,
  onToggleBeats,
}: MeetingStageBackdropProps) {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center p-6 sm:p-12 opacity-40"
      >
        <div className="w-full max-w-[1040px] h-[640px] rounded-[20px] border border-[var(--border-hairline)] bg-[oklch(0.15_0.004_260)] p-4 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(1_0_0/0.12)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(1_0_0/0.12)]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[oklch(1_0_0/0.12)]" />
              <span className="ml-2 font-mono">{activeConversation.callApp}</span>
            </div>
            <span className="inline-flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5" strokeWidth={1.6} />
              {activeConversation.title}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 flex-1 my-4">
            {activeConversation.participants.map((participant) => (
              <div
                key={participant.name}
                className="rounded-[12px] bg-[oklch(0.18_0.004_260)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-2"
              >
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[oklch(1_0_0/0.07)] text-[16px] font-semibold text-[var(--text-secondary)]">
                  {participant.initials}
                </div>
                <div className="text-center">
                  <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                    {participant.name}
                  </span>
                  <span className="block text-[11px] text-[var(--text-muted)]">
                    {participant.role}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-center gap-2 text-[12px] text-[var(--text-muted)]">
            <Volume2 className="h-3.5 w-3.5" strokeWidth={1.6} />
            <span className="truncate max-w-xl">{activeConversation.liveCaption}</span>
          </div>
        </div>
      </div>

      <footer className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
        <div className="cue-pill-surface pointer-events-auto inline-flex flex-wrap items-center gap-1 rounded-full p-1">
          <span className="px-2.5 text-[11px] font-medium text-[var(--text-muted)]">
            Live call audio:
          </span>
          {conversations.map((conv) => {
            const selected = conv.id === activeConversation.id;
            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => onSelectConversation(conv)}
                className={
                  selected
                    ? "rounded-full bg-[var(--bg-active)] px-3 py-1 text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                    : "rounded-full px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                }
              >
                {conv.title}
              </button>
            );
          })}
          <span className="h-3.5 w-px bg-[var(--border-hairline)] mx-0.5" />
          <button
            type="button"
            onClick={onToggleBeats}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-3 py-1 text-[12px] font-medium text-[var(--accent-text)] hover:bg-[oklch(0.62_0.19_255/0.22)] transition-colors active:scale-[0.96] cursor-pointer"
            title="Replay progressive live meeting beats so quick-question pills evolve in real time"
          >
            {playingBeats ? (
              <Square className="h-3 w-3 fill-current" />
            ) : (
              <Play className="h-3 w-3 fill-current" />
            )}
            <span>{playingBeats ? "Stop Beats" : "Play Beats"}</span>
          </button>
        </div>
      </footer>
    </>
  );
}
