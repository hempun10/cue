"use client";

import * as React from "react";
import type { OpenUIError } from "@openuidev/react-lang";
import { sanitizeOpenUIStream } from "@/lib/cue-engine";

export interface ActiveHudState {
  id: string;
  revision: number;
  code: string;
  seedState: Record<string, unknown>;
  engine: string;
  activeSuggestionId: string | null;
}

export interface StreamVisualOptions {
  prompt: string;
  mode: "create" | "refine" | "repair";
  demoProgram?: string;
  suggestionId?: string | null;
  screenImageDataUrl?: string;
  repairErrors?: string;
}

function extractReactiveVars(state: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (key.startsWith("$")) out[key] = value;
  }
  return out;
}

interface UseCueStreamParams {
  initialHud: ActiveHudState;
  heardLine: string;
  openAiKey: string;
  onExpand: () => void;
  onNotify: (msg: string) => void;
}

export function useCueStream({
  initialHud,
  heardLine,
  openAiKey,
  onExpand,
  onNotify,
}: UseCueStreamParams) {
  const [activeHud, setActiveHud] = React.useState<ActiveHudState>(initialHud);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [parseErrors, setParseErrors] = React.useState<OpenUIError[]>([]);
  const [liveVars, setLiveVars] = React.useState<Record<string, unknown>>({});

  const liveStateRef = React.useRef<Record<string, unknown>>({});
  const abortRef = React.useRef<AbortController | null>(null);
  const repairedKeyRef = React.useRef<string>("");

  // Keep latest HUD metadata readable without causing streamVisual identity churn.
  const activeHudRef = React.useRef(activeHud);
  activeHudRef.current = activeHud;

  const heardLineRef = React.useRef(heardLine);
  heardLineRef.current = heardLine;

  React.useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleStateUpdate = React.useCallback((next: Record<string, unknown>) => {
    liveStateRef.current = next;
    setLiveVars(extractReactiveVars(next));
  }, []);

  const streamVisual = React.useCallback(
    async (opts: StreamVisualOptions) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const currentHud = activeHudRef.current;
      const snapshot = extractReactiveVars(liveStateRef.current);
      const isRefine = opts.mode === "refine";
      const nextId = isRefine ? currentHud.id : `hud-${Date.now()}`;
      const nextRev = isRefine ? currentHud.revision + 1 : 1;
      const nextSeed = isRefine ? snapshot : {};

      onExpand();
      setIsStreaming(true);
      setParseErrors([]);

      if (!isRefine) {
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
            transcriptContext: heardLineRef.current,
            mode: opts.mode,
            previousCode: isRefine || opts.mode === "repair" ? currentHud.code : undefined,
            liveState: snapshot,
            repairErrors: opts.repairErrors,
            screenImageDataUrl: opts.screenImageDataUrl,
            demoProgram: openAiKey ? undefined : opts.demoProgram,
          }),
        });

        if (!res.ok || !res.body) {
          throw new Error(`Stream request failed (${res.status})`);
        }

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
          onNotify("Stream interrupted — keeping active visual");
        }
      } finally {
        if (abortRef.current === controller) {
          setIsStreaming(false);
        }
      }
    },
    [onExpand, onNotify, openAiKey]
  );

  const handleErrors = React.useCallback(
    (errs: OpenUIError[]) => {
      setParseErrors(errs);
      const fatal = errs.filter((e) => e.severity !== "warning");
      const current = activeHudRef.current;
      const key = `${current.id}:${current.revision}`;

      if (
        !isStreaming &&
        fatal.length > 0 &&
        openAiKey &&
        current.code.length > 10 &&
        repairedKeyRef.current !== key
      ) {
        repairedKeyRef.current = key;
        void streamVisual({
          prompt: "Repair syntax",
          mode: "repair",
          repairErrors: fatal.map((f) => f.message).join("; "),
        });
      }
    },
    [isStreaming, openAiKey, streamVisual]
  );

  return {
    activeHud,
    isStreaming,
    parseErrors,
    liveVars,
    streamVisual,
    handleStateUpdate,
    handleErrors,
  };
}
