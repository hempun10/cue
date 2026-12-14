"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Renderer } from "@openuidev/react-lang";
import { ArrowUp, Check, PictureInPicture2, Sparkles } from "lucide-react";
import { cueLibrary } from "@/lib/openui/library";
import {
  LIVE_CONVERSATIONS,
  type LiveConversation,
  type QuickSuggestion,
} from "@/lib/cue-engine";
import { PortalContainerProvider, useDocumentPiP } from "@/lib/pip-context";
import { useCueStream } from "@/hooks/use-cue-stream";
import { useMeetingBeats } from "@/hooks/use-meeting-beats";
import { useSpeechCapture } from "@/hooks/use-speech-capture";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { HudHeaderBar } from "./HudHeaderBar";
import { SuggestionStrip } from "./SuggestionStrip";
import { InspectorDrawer } from "./InspectorDrawer";
import { PinnedDecisionsStrip, type PinnedNote } from "./PinnedDecisionsStrip";
import { MeetingStageBackdrop } from "./MeetingStageBackdrop";

const OPENAI_KEY_PATTERN = /^sk-[A-Za-z0-9_-]{16,256}$/;

export function CueApp() {
  const { pipContainer, pipSupported, isNativeMac, isFloating, openPiP, closePiP } =
    useDocumentPiP();
  const { toast, notify } = useToast();

  const bootConv = LIVE_CONVERSATIONS[0];
  const bootSuggestion = bootConv.suggestions[0];

  const [conversationId, setConversationId] = React.useState(bootConv.id);
  const activeConversation = React.useMemo(
    () => LIVE_CONVERSATIONS.find((c) => c.id === conversationId) ?? LIVE_CONVERSATIONS[0],
    [conversationId]
  );

  const [expanded, setExpanded] = React.useState(true);
  const [heardLine, setHeardLine] = React.useState(bootConv.liveCaption);
  const [suggestions, setSuggestions] = React.useState<QuickSuggestion[]>(bootConv.suggestions);
  const [askInput, setAskInput] = React.useState("");
  const [showInspector, setShowInspector] = React.useState(false);
  const [showKeyRow, setShowKeyRow] = React.useState(false);
  // Keep BYOK key strictly in memory (never written to localStorage/cookies).
  const [openAiKey, setOpenAiKey] = React.useState("");
  const [keyDraft, setKeyDraft] = React.useState("");
  const [pins, setPins] = React.useState<PinnedNote[]>([]);

  // React 19 ref cleanup callback for global Escape shortcut (zero useEffect).
  const showKeyRowRef = React.useRef(showKeyRow);
  showKeyRowRef.current = showKeyRow;
  const attachEscapeRef = React.useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showKeyRowRef.current) setShowKeyRow(false);
      else setExpanded(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleExpand = React.useCallback(() => setExpanded(true), []);
  const handleCollapse = React.useCallback(() => setExpanded(false), []);

  const {
    activeHud,
    isStreaming,
    parseErrors,
    liveVars,
    streamVisual,
    handleStateUpdate,
    handleErrors,
  } = useCueStream({
    initialHud: {
      id: `hud-${bootSuggestion.id}`,
      revision: 1,
      code: bootSuggestion.program,
      seedState: {},
      engine: "openui-visual-hud",
      activeSuggestionId: bootSuggestion.id,
    },
    heardLine,
    openAiKey,
    onExpand: handleExpand,
    onNotify: notify,
  });

  const { playingBeats, playBeats, stopBeats } = useMeetingBeats({
    onBeatStart: handleCollapse,
    onHeardLine: setHeardLine,
    onSuggestions: setSuggestions,
  });

  const handleScreenCapture = React.useCallback(
    (dataUrl: string) => {
      void streamVisual({
        prompt: "Turn this screen capture into interactive visual charts and controls.",
        mode: "create",
        screenImageDataUrl: dataUrl,
      });
    },
    [streamVisual]
  );

  const { micActive, toggleMic, captureScreen } = useSpeechCapture({
    isNativeMac,
    onHeardLine: setHeardLine,
    onSuggestions: setSuggestions,
    onScreenCapture: handleScreenCapture,
    onNotify: notify,
  });

  const switchConversation = React.useCallback(
    (conv: LiveConversation) => {
      stopBeats();
      setConversationId(conv.id);
      setHeardLine(conv.liveCaption);
      setSuggestions(conv.suggestions);
      const first = conv.suggestions[0];
      void streamVisual({
        prompt: first.prompt,
        mode: "create",
        demoProgram: first.program,
        suggestionId: first.id,
      });
    },
    [stopBeats, streamVisual]
  );

  const handleSelectSuggestion = React.useCallback(
    (suggestion: QuickSuggestion) => {
      void streamVisual({
        prompt: suggestion.prompt,
        mode: suggestion.mode,
        demoProgram: suggestion.program,
        suggestionId: suggestion.id,
      });
    },
    [streamVisual]
  );

  const handleAction = React.useCallback(
    (ev: { type: string; humanFriendlyMessage?: string; params?: Record<string, unknown> }) => {
      if (ev.type === "CopyText") {
        const text = String(ev.params?.text ?? "");
        void navigator.clipboard?.writeText(text).catch(() => {});
        notify(String(ev.params?.toast ?? "Copied"));
      } else if (ev.type === "PinDecision") {
        const title = String(ev.params?.title ?? "Pinned Visual");
        const summary = String(ev.params?.summary ?? "");
        setPins((prev) => [{ id: `p-${Date.now()}`, title, summary }, ...prev.slice(0, 3)]);
        notify(`Pinned: ${title}`);
      } else if (ev.type === "continue_conversation") {
        const msg = String(ev.humanFriendlyMessage || ev.params?.message || "");
        if (msg) void streamVisual({ prompt: msg, mode: "refine" });
      }
    },
    [notify, streamVisual]
  );

  const saveKey = React.useCallback(() => {
    const clean = keyDraft.trim();
    if (clean && !OPENAI_KEY_PATTERN.test(clean)) {
      notify("Key must start with sk- (memory only)");
      return;
    }
    setOpenAiKey(clean);
    setShowKeyRow(false);
    notify(clean ? "OpenAI key active (in-memory only)" : "Switched to instant demo visuals");
  }, [keyDraft, notify]);

  const handleAskSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const query = askInput.trim();
    if (!query) return;
    setAskInput("");
    const isRefine = /\b(add|also|change|what if|instead|include|adjust)\b/i.test(query);
    void streamVisual({ prompt: query, mode: isRefine ? "refine" : "create" });
  };

  const handleCopyPinnedBrief = React.useCallback(() => {
    const brief = pins.map((p) => `- ${p.title}: ${p.summary}`).join("\n");
    void navigator.clipboard?.writeText(brief).catch(() => {});
    notify("Pinned brief copied");
  }, [notify, pins]);

  const hudOverlay = (
    <div className="w-full max-w-[616px] mx-auto space-y-2">
      <HudHeaderBar
        heardLine={heardLine}
        micActive={micActive}
        isNativeMac={isNativeMac}
        pipSupported={pipSupported}
        isFloating={isFloating}
        hasApiKey={Boolean(openAiKey)}
        showKeyRow={showKeyRow}
        keyDraft={keyDraft}
        showInspector={showInspector}
        expanded={expanded}
        onToggleMic={toggleMic}
        onCaptureScreen={() => void captureScreen()}
        onTogglePiP={isFloating ? closePiP : () => void openPiP()}
        onToggleKeyRow={() => setShowKeyRow((v) => !v)}
        onKeyDraftChange={setKeyDraft}
        onSaveKey={saveKey}
        onCloseKeyRow={() => setShowKeyRow(false)}
        onToggleInspector={() => setShowInspector((v) => !v)}
        onToggleExpanded={() => setExpanded((v) => !v)}
      />

      <SuggestionStrip
        suggestions={suggestions}
        activeSuggestionId={activeHud.activeSuggestionId}
        expanded={expanded}
        onSelect={handleSelectSuggestion}
      />

      {expanded && (
        <div className="cue-hud-surface cue-panel-enter rounded-[20px] overflow-hidden">
          <div className="cue-scroll max-h-[calc(100vh-248px)] overflow-y-auto p-3.5 space-y-3">
            {toast && (
              <div className="flex items-center gap-1.5 rounded-[8px] bg-[var(--status-positive-soft)] px-3 py-1.5 text-[12px] font-medium text-[var(--status-positive)]">
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{toast}</span>
              </div>
            )}

            <Renderer
              key={`${activeHud.id}:${activeHud.revision}`}
              library={cueLibrary}
              response={activeHud.code}
              initialState={activeHud.seedState}
              isStreaming={isStreaming}
              onAction={handleAction}
              onError={handleErrors}
              onStateUpdate={handleStateUpdate}
            />

            <PinnedDecisionsStrip pins={pins} onCopyBrief={handleCopyPinnedBrief} />

            {showInspector && (
              <InspectorDrawer
                engine={activeHud.engine}
                code={activeHud.code}
                liveVars={liveVars}
                parseErrors={parseErrors}
              />
            )}
          </div>

          <form
            onSubmit={handleAskSubmit}
            className="border-t border-[var(--border-hairline)] bg-[oklch(1_0_0/0.02)] px-3 py-2 flex items-center gap-2"
          >
            <Sparkles className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.7} />
            <input
              type="text"
              value={askInput}
              onChange={(e) => setAskInput(e.target.value)}
              placeholder="Ask a what-if question (e.g. “What if we add 3 devs and cut batch export?”)…"
              className="flex-1 bg-transparent text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none py-1"
              aria-label="Ask Cue for a visual"
            />
            <Button
              type="submit"
              variant="primary"
              size="icon"
              disabled={!askInput.trim() || isStreaming}
              aria-label="Generate visual"
            >
              <ArrowUp className="h-3.5 w-3.5" strokeWidth={2} />
            </Button>
          </form>
        </div>
      )}
    </div>
  );

  if (isNativeMac) {
    return (
      <PortalContainerProvider container={null}>
        <div ref={attachEscapeRef} className="min-h-screen w-full p-2.5 bg-transparent">
          {hudOverlay}
        </div>
      </PortalContainerProvider>
    );
  }

  return (
    <PortalContainerProvider container={pipContainer}>
      {isFloating && pipContainer && createPortal(hudOverlay, pipContainer)}

      <div
        ref={attachEscapeRef}
        className="relative min-h-screen w-full overflow-hidden bg-[var(--bg-canvas)] flex flex-col justify-between"
      >
        <MeetingStageBackdrop
          conversations={LIVE_CONVERSATIONS}
          activeConversation={activeConversation}
          playingBeats={playingBeats}
          onSelectConversation={switchConversation}
          onToggleBeats={() => (playingBeats ? stopBeats() : playBeats(activeConversation))}
        />

        <main className="relative z-20 w-full px-4 pt-3.5 pb-16">
          {isFloating ? (
            <div className="cue-hud-surface mx-auto max-w-[440px] rounded-[20px] p-6 text-center space-y-3 mt-16">
              <PictureInPicture2
                className="mx-auto h-7 w-7 text-[var(--accent-text)]"
                strokeWidth={1.6}
              />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Cue HUD is floating over your desktop
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-[1.5]">
                Switch to Zoom, Google Meet, or Slack — your live quick questions and interactive
                charts stay pinned above every window.
              </p>
              <Button variant="secondary" size="sm" onClick={closePiP}>
                Return HUD to this window
              </Button>
            </div>
          ) : (
            hudOverlay
          )}
        </main>
      </div>
    </PortalContainerProvider>
  );
}
