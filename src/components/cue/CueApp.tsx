"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Renderer, type OpenUIError } from "@openuidev/react-lang";
import {
  Mic,
  MicOff,
  Monitor,
  PictureInPicture2,
  KeyRound,
  Code2,
  ChevronUp,
  ChevronDown,
  ArrowUp,
  Sparkles,
  Check,
  Pin,
  Copy,
  X,
  Video,
  Volume2,
  Play,
  Square,
} from "lucide-react";
import { cueLibrary } from "@/lib/cue-openui";
import {
  LIVE_CONVERSATIONS,
  deriveSuggestionsFromSpeech,
  sanitizeOpenUIStream,
  type LiveConversation,
  type QuickSuggestion,
} from "@/lib/cue-engine";
import { PortalContainerProvider, useDocumentPiP } from "@/lib/pip-context";
import { Button } from "@/components/ui/button";

interface ActiveHud {
  id: string;
  revision: number;
  code: string;
  seedState: Record<string, unknown>;
  engine: string;
  activeSuggestionId: string | null;
}

interface PinnedNote {
  id: string;
  title: string;
  summary: string;
}

function filterVars(state: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(state)) {
    if (k.startsWith("$")) out[k] = v;
  }
  return out;
}

export function CueApp() {
  const {
    pipContainer,
    pipSupported,
    isNativeMac,
    isFloating,
    openPiP,
    closePiP,
  } = useDocumentPiP();

  const bootConv = LIVE_CONVERSATIONS[0];
  const bootSuggestion = bootConv.suggestions[0];

  const [conversationId, setConversationId] = React.useState(bootConv.id);
  const activeConversation = React.useMemo(
    () => LIVE_CONVERSATIONS.find((c) => c.id === conversationId) ?? LIVE_CONVERSATIONS[0],
    [conversationId]
  );

  // 3-State HUD: Compact Pill -> Suggestion Strip -> Expanded Visual Answer Canvas
  const [expanded, setExpanded] = React.useState(true);
  const [heardLine, setHeardLine] = React.useState(bootConv.liveCaption);
  const [suggestions, setSuggestions] = React.useState<QuickSuggestion[]>(bootConv.suggestions);

  const [activeHud, setActiveHud] = React.useState<ActiveHud>({
    id: `hud-${bootSuggestion.id}`,
    revision: 1,
    code: bootSuggestion.program,
    seedState: {},
    engine: "openui-visual-hud",
    activeSuggestionId: bootSuggestion.id,
  });

  const [isStreaming, setIsStreaming] = React.useState(false);
  const [parseErrors, setParseErrors] = React.useState<OpenUIError[]>([]);
  const [liveVars, setLiveVars] = React.useState<Record<string, unknown>>({});
  const liveStateRef = React.useRef<Record<string, unknown>>({});

  // Controls & Popovers
  const [micActive, setMicActive] = React.useState(false);
  const [askInput, setAskInput] = React.useState("");
  const [showInspector, setShowInspector] = React.useState(false);
  const [showKeyRow, setShowKeyRow] = React.useState(false);
  const [openAiKey, setOpenAiKey] = React.useState("");
  const [keyDraft, setKeyDraft] = React.useState("");
  const [pins, setPins] = React.useState<PinnedNote[]>([]);
  const [toast, setToast] = React.useState<string | null>(null);

  const abortRef = React.useRef<AbortController | null>(null);
  const recognitionRef = React.useRef<unknown>(null);
  const repairedRef = React.useRef<string>("");
  const beatTimersRef = React.useRef<number[]>([]);
  const [playingBeats, setPlayingBeats] = React.useState(false);

  const stopBeats = React.useCallback(() => {
    beatTimersRef.current.forEach((id) => window.clearTimeout(id));
    beatTimersRef.current = [];
    setPlayingBeats(false);
  }, []);

  const playLiveBeats = React.useCallback(
    (conv: LiveConversation) => {
      stopBeats();
      setExpanded(false);
      setSuggestions([]);
      setHeardLine("Listening for meeting context…");
      setPlayingBeats(true);

      conv.beats.forEach((beat, idx) => {
        const id = window.setTimeout(() => {
          setHeardLine(beat.caption);
          setSuggestions(conv.suggestions.slice(0, beat.visibleSuggestions));
          if (idx === conv.beats.length - 1) {
            setPlayingBeats(false);
          }
        }, beat.delayMs);
        beatTimersRef.current.push(id);
      });
    },
    [stopBeats]
  );

  React.useEffect(() => () => stopBeats(), [stopBeats]);

  const notify = React.useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((c) => (c === msg ? null : c)), 2200);
  }, []);

  // Load BYOK OpenAI key
  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem("cue_openai_key") || "";
      if (saved) {
        setOpenAiKey(saved);
        setKeyDraft(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  // Esc collapses HUD cleanly into the compact top-center pill
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showKeyRow) setShowKeyRow(false);
        else setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showKeyRow]);

  /* ─── Stream Rich Visual OpenUI Lang ─── */
  const streamVisual = React.useCallback(
    async (opts: {
      prompt: string;
      mode: "create" | "refine" | "repair";
      demoProgram?: string;
      suggestionId?: string | null;
      screenImageDataUrl?: string;
      repairErrors?: string;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const snapshot = filterVars(liveStateRef.current);
      const isRefine = opts.mode === "refine";
      const nextId = isRefine ? activeHud.id : `hud-${Date.now()}`;
      const nextRev = isRefine ? activeHud.revision + 1 : 1;
      const nextSeed = isRefine ? snapshot : {};

      setExpanded(true);
      setIsStreaming(true);
      setParseErrors([]);
      if (!isRefine) {
        // A new visual owns a fresh set of $variables; drop the previous card's.
        liveStateRef.current = {};
        setLiveVars({});
      }

      try {
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (openAiKey) headers["x-openai-key"] = openAiKey;

        const res = await fetch("/api/openui", {
          method: "POST",
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            utterance: opts.prompt,
            transcriptContext: heardLine,
            mode: opts.mode,
            previousCode: isRefine || opts.mode === "repair" ? activeHud.code : undefined,
            liveState: snapshot,
            repairErrors: opts.repairErrors,
            screenImageDataUrl: opts.screenImageDataUrl,
            demoProgram: openAiKey ? undefined : opts.demoProgram,
          }),
        });

        if (!res.ok || !res.body) throw new Error("Cue stream failed");
        const engine = res.headers.get("X-Cue-Engine") || "openui-visual-hud";

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let raw = "";

        setActiveHud({
          id: nextId,
          revision: nextRev,
          code: "",
          seedState: nextSeed,
          engine,
          activeSuggestionId: opts.suggestionId ?? null,
        });

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          raw += decoder.decode(value, { stream: true });
          const clean = sanitizeOpenUIStream(raw);
          setActiveHud((prev) => ({
            ...prev,
            id: nextId,
            revision: nextRev,
            code: clean,
            seedState: nextSeed,
            engine,
          }));
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          notify("Stream interrupted — keeping active visual");
        }
      } finally {
        if (abortRef.current === controller) {
          setIsStreaming(false);
        }
      }
    },
    [activeHud.code, activeHud.id, activeHud.revision, heardLine, notify, openAiKey]
  );

  /* ─── Switch Simulated Live Conversation Behind the HUD ─── */
  const switchConversation = (conv: LiveConversation) => {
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
  };

  /* ─── Click One of the Auto-Generated Quick-Question Suggestions ─── */
  const handleSelectSuggestion = (s: QuickSuggestion) => {
    void streamVisual({
      prompt: s.prompt,
      mode: s.mode,
      demoProgram: s.program,
      suggestionId: s.id,
    });
  };

  /* ─── Native macOS Swift Speech & Screen Bridge ─── */
  React.useEffect(() => {
    window.__cueNativeEvent = (payload) => {
      if (payload.type === "transcript" && payload.text) {
        setHeardLine(`“${payload.text}”`);
        if (payload.isFinal && payload.text.trim().length > 8) {
          const nextSuggs = deriveSuggestionsFromSpeech(payload.text);
          setSuggestions(nextSuggs);
        }
      } else if (payload.type === "screen" && payload.dataUrl) {
        notify("Captured screen behind Cue — generating visual...");
        void streamVisual({
          prompt: "Visualize this captured screen with interactive charts and live controls.",
          mode: "create",
          screenImageDataUrl: payload.dataUrl,
        });
      } else if (payload.type === "status") {
        if (payload.status === "listening") setMicActive(true);
        if (payload.status === "stopped") setMicActive(false);
      } else if (payload.type === "error" && payload.message) {
        notify(payload.message);
      }
    };
    return () => {
      delete window.__cueNativeEvent;
    };
  }, [notify, streamVisual]);

  /* ─── Hands-Free Live Mic Toggle ─── */
  const toggleMic = () => {
    if (isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({
        cmd: micActive ? "stopSpeech" : "startSpeech",
      });
      setMicActive((v) => !v);
      return;
    }

    if (micActive) {
      const rec = recognitionRef.current as { stop?: () => void } | null;
      rec?.stop?.();
      recognitionRef.current = null;
      setMicActive(false);
      return;
    }

    const SR =
      (window as unknown as { SpeechRecognition?: new () => Record<string, unknown>; webkitSpeechRecognition?: new () => Record<string, unknown> })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => Record<string, unknown> })
        .webkitSpeechRecognition;

    if (!SR) {
      notify("Live Speech API requires Chrome or Cue.app");
      return;
    }

    const rec = new SR() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0]?.transcript?.trim() || "";
        if (!text) continue;
        setHeardLine(`“${text}”`);
        if (res.isFinal && text.length > 8) {
          setSuggestions(deriveSuggestionsFromSpeech(text));
        }
      }
    };
    rec.onerror = () => setMicActive(false);
    rec.onend = () => setMicActive(false);
    rec.start();
    recognitionRef.current = rec;
    setMicActive(true);
    notify("Listening — quick question suggestions update as you talk");
  };

  /* ─── Snap Screen Behind HUD ─── */
  const snapScreen = async () => {
    if (isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({ cmd: "captureScreen" });
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      notify("Screen glance requires desktop Chrome or Cue.app");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const video = document.createElement("video");
      video.srcObject = stream;
      await video.play();
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 960 / Math.max(1, video.videoWidth));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
      void streamVisual({
        prompt: "Turn this screen capture into interactive visual charts and controls.",
        mode: "create",
        screenImageDataUrl: dataUrl,
      });
    } catch {
      // canceled
    }
  };

  /* ─── Handle OpenUI Actions & 1-Shot Repair ─── */
  const handleAction = React.useCallback(
    (ev: { type: string; humanFriendlyMessage?: string; params?: Record<string, unknown> }) => {
      if (ev.type === "CopyText") {
        const text = String(ev.params?.text || "");
        void navigator.clipboard?.writeText(text).catch(() => {});
        notify(String(ev.params?.toast || "Copied"));
      } else if (ev.type === "PinDecision") {
        const title = String(ev.params?.title || "Pinned Visual");
        const summary = String(ev.params?.summary || "");
        setPins((prev) => [{ id: `p-${Date.now()}`, title, summary }, ...prev.slice(0, 3)]);
        notify(`Pinned: ${title}`);
      } else if (ev.type === "continue_conversation") {
        const msg = String(ev.humanFriendlyMessage || ev.params?.message || "");
        if (msg) void streamVisual({ prompt: msg, mode: "refine" });
      }
    },
    [notify, streamVisual]
  );

  const handleErrors = React.useCallback(
    (errs: OpenUIError[]) => {
      setParseErrors(errs);
      const fatal = errs.filter((e) => e.severity !== "warning");
      const key = `${activeHud.id}:${activeHud.revision}`;
      if (!isStreaming && fatal.length > 0 && openAiKey && activeHud.code.length > 10 && repairedRef.current !== key) {
        repairedRef.current = key;
        void streamVisual({
          prompt: "Repair syntax",
          mode: "repair",
          repairErrors: fatal.map((f) => f.message).join("; "),
        });
      }
    },
    [activeHud.code, activeHud.id, activeHud.revision, isStreaming, openAiKey, streamVisual]
  );

  const saveKey = () => {
    const clean = keyDraft.trim();
    setOpenAiKey(clean);
    try {
      if (clean) window.localStorage.setItem("cue_openai_key", clean);
      else window.localStorage.removeItem("cue_openai_key");
    } catch {
      // ignore
    }
    setShowKeyRow(false);
    notify(clean ? "OpenAI live key active" : "Switched to instant demo visuals");
  };

  /* ─── THE FLOATING HEADS-UP DISPLAY OVERLAY (Concentric Radii, Layered Elevation, Zero Slop) ─── */
  const hudOverlay = (
    <div className="w-full max-w-[616px] mx-auto space-y-2">
      {/* 1. COMPACT FLOATING LISTENING BAR (Always on top — 50px) */}
      <div className="cue-pill-surface rounded-[16px] px-3 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Live Equalizer Indicator */}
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

        {/* Minimal HUD Action Icons */}
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant={micActive ? "destructive" : "ghost"}
            size="icon"
            onClick={toggleMic}
            title={micActive ? "Stop live mic" : "Listen to live microphone"}
            aria-label={micActive ? "Stop live mic" : "Listen to live microphone"}
          >
            {micActive ? <MicOff className="h-3.5 w-3.5" strokeWidth={1.7} /> : <Mic className="h-3.5 w-3.5" strokeWidth={1.7} />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={snapScreen}
            title="Glance at screen behind Cue"
            aria-label="Glance at screen"
          >
            <Monitor className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          {!isNativeMac && pipSupported && (
            <Button
              variant={isFloating ? "primary" : "ghost"}
              size="icon"
              onClick={isFloating ? closePiP : openPiP}
              title="Float always-on-top over Zoom, Meet, or Slack"
              aria-label="Float over apps"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" strokeWidth={1.7} />
            </Button>
          )}
          <Button
            variant={openAiKey || showKeyRow ? "secondary" : "ghost"}
            size="icon"
            onClick={() => setShowKeyRow((v) => !v)}
            title="OpenAI API key"
            aria-label="OpenAI API key"
          >
            <KeyRound className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          <Button
            variant={showInspector ? "secondary" : "ghost"}
            size="icon"
            onClick={() => setShowInspector((v) => !v)}
            title="Inspect live OpenUI Lang & reactive $variables"
            aria-label="Inspect OpenUI Lang"
          >
            <Code2 className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Collapse HUD (Esc)" : "Expand visual canvas"}
            aria-label={expanded ? "Collapse HUD" : "Expand HUD"}
          >
            {expanded ? <ChevronUp className="h-4 w-4" strokeWidth={1.7} /> : <ChevronDown className="h-4 w-4" strokeWidth={1.7} />}
          </Button>
        </div>
      </div>

      {/* Optional inline BYOK key row */}
      {showKeyRow && (
        <div className="cue-pill-surface cue-panel-enter rounded-[14px] px-3 py-2 flex items-center gap-2">
          <input
            type="password"
            value={keyDraft}
            onChange={(e) => setKeyDraft(e.target.value)}
            placeholder="OpenAI key (sk-...) for live gpt-4.1-mini charts"
            className="flex-1 bg-transparent text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            aria-label="OpenAI API key input"
          />
          <Button variant="primary" size="xs" onClick={saveKey}>
            Save
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setShowKeyRow(false)} aria-label="Close key bar">
            <X className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Button>
        </div>
      )}

      {/* 2. AUTO-GENERATED QUICK-QUESTION SUGGESTION PILLS */}
      <div className="flex flex-wrap items-center gap-1.5 px-1" role="group" aria-label="Quick question suggestions">
        {suggestions.map((s) => {
          const isActive = expanded && activeHud.activeSuggestionId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => handleSelectSuggestion(s)}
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
              <span>{s.label}</span>
            </button>
          );
        })}
      </div>

      {/* 3. EXPANDED VISUAL OPENUI CANVAS (Real Charts & Interactive Graphics — Zero Text Walls) */}
      {expanded && (
        <div className="cue-hud-surface cue-panel-enter rounded-[20px] overflow-hidden">
          {/* Scrollable Visual Body (overscroll-behavior: contain) */}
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
              onStateUpdate={(next) => {
                liveStateRef.current = next;
                setLiveVars(filterVars(next));
              }}
            />

            {/* Optional Pinned Decisions Strip (appears only when user pins something) */}
            {pins.length > 0 && (
              <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]">
                    <Pin className="h-3 w-3" strokeWidth={1.7} />
                    Pinned from call ({pins.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const brief = pins.map((p) => `- ${p.title}: ${p.summary}`).join("\n");
                      void navigator.clipboard?.writeText(brief).catch(() => {});
                      notify("Pinned brief copied");
                    }}
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    <Copy className="h-3 w-3" strokeWidth={1.7} />
                    Copy brief
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pins.map((p) => (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-[oklch(1_0_0/0.045)] px-2.5 py-1 text-[11.5px] text-[var(--text-primary)]"
                    >
                      <Check className="h-3 w-3 text-[var(--status-positive)]" strokeWidth={2} />
                      {p.title}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsed-by-default Live OpenUI Lang & Reactive $Variables Inspector */}
            {showInspector && (
              <div className="border-t border-[var(--border-hairline)] pt-3 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[var(--text-secondary)]">
                    OpenUI Lang · {activeHud.engine}
                  </span>
                  <span className={parseErrors.length === 0 ? "text-[var(--status-positive)]" : "text-[var(--status-negative)]"}>
                    {parseErrors.length === 0 ? "0 parse errors" : `${parseErrors.length} errors`}
                  </span>
                </div>
                {Object.keys(liveVars).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(liveVars).map(([k, v]) => (
                      <span
                        key={k}
                        className="rounded-[6px] bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] tabular text-[var(--accent-text)]"
                      >
                        {k} = {JSON.stringify(v)}
                      </span>
                    ))}
                  </div>
                )}
                <pre className="max-h-40 overflow-auto rounded-[10px] bg-[oklch(0_0_0/0.35)] p-3 font-mono text-[11px] leading-[1.5] text-[var(--text-secondary)]">
                  {activeHud.code}
                </pre>
              </div>
            )}
          </div>

          {/* Subtle Bottom Quick-Ask Input (Turns ANY custom ask into a chart/graphic) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!askInput.trim()) return;
              const q = askInput.trim();
              setAskInput("");
              const isRefine = /\b(add|also|change|what if|instead|include|adjust)\b/i.test(q);
              void streamVisual({ prompt: q, mode: isRefine ? "refine" : "create" });
            }}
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

  // Inside native macOS Cue.app, render ONLY the floating HUD overlay cleanly!
  if (isNativeMac) {
    return (
      <PortalContainerProvider container={null}>
        <div className="min-h-screen w-full p-2.5 bg-transparent">{hudOverlay}</div>
      </PortalContainerProvider>
    );
  }

  return (
    <PortalContainerProvider container={pipContainer}>
      {isFloating && pipContainer && createPortal(hudOverlay, pipContainer)}

      {/* Subtle Dimmed Live-Call Desktop Stage Behind the Floating Top-Center HUD */}
      <div className="relative min-h-screen w-full overflow-hidden bg-[var(--bg-canvas)] flex flex-col justify-between">
        {/* Quiet Ambient Video-Call Window in Background (shows judges how Cue floats OVER a real call) */}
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
              {activeConversation.participants.map((p) => (
                <div
                  key={p.name}
                  className="rounded-[12px] bg-[oklch(0.18_0.004_260)] border border-[var(--border-hairline)] flex flex-col items-center justify-center gap-2"
                >
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[oklch(1_0_0/0.07)] text-[16px] font-semibold text-[var(--text-secondary)]">
                    {p.initials}
                  </div>
                  <div className="text-center">
                    <span className="block text-[13px] font-medium text-[var(--text-secondary)]">{p.name}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">{p.role}</span>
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

        {/* TOP-CENTER FLOATING HEADS-UP DISPLAY OVERLAY */}
        <main className="relative z-20 w-full px-4 pt-3.5 pb-16">
          {isFloating ? (
            <div className="cue-hud-surface mx-auto max-w-[440px] rounded-[20px] p-6 text-center space-y-3 mt-16">
              <PictureInPicture2 className="mx-auto h-7 w-7 text-[var(--accent-text)]" strokeWidth={1.6} />
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                Cue HUD is floating over your desktop
              </h2>
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-[1.5]">
                Switch to Zoom, Google Meet, or Slack — your live quick questions and interactive charts stay pinned above every window.
              </p>
              <Button variant="secondary" size="sm" onClick={closePiP}>
                Return HUD to this window
              </Button>
            </div>
          ) : (
            hudOverlay
          )}
        </main>

        {/* QUIET BOTTOM CONVERSATION SWITCHER (Lets judges test 3 real live call contexts in 1 click) */}
        <footer className="fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 pointer-events-none">
          <div className="cue-pill-surface pointer-events-auto inline-flex flex-wrap items-center gap-1 rounded-full p-1">
            <span className="px-2.5 text-[11px] font-medium text-[var(--text-muted)]">
              Live call audio:
            </span>
            {LIVE_CONVERSATIONS.map((c) => {
              const selected = c.id === conversationId;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => switchConversation(c)}
                  className={
                    selected
                      ? "rounded-full bg-[var(--bg-active)] px-3 py-1 text-[12px] font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
                      : "rounded-full px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  }
                >
                  {c.title}
                </button>
              );
            })}
            <span className="h-3.5 w-px bg-[var(--border-hairline)] mx-0.5" />
            <button
              type="button"
              onClick={() => (playingBeats ? stopBeats() : playLiveBeats(activeConversation))}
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
      </div>
    </PortalContainerProvider>
  );
}
