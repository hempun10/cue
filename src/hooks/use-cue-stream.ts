"use client";

import * as React from "react";
import type { OpenUIError } from "@openuidev/react-lang";
import { sanitizeOpenUIStream } from "@/lib/cue-engine";
import { ExternalStore } from "@/lib/external-store";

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

interface CueStreamSnapshot {
  activeHud: ActiveHudState;
  isStreaming: boolean;
  parseErrors: OpenUIError[];
  liveVars: Record<string, unknown>;
}

interface StreamRuntimeContext {
  heardLine: string;
  openAiKey: string;
  onExpand: () => void;
  onNotify: (msg: string) => void;
}

function extractReactiveVars(state: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state)) {
    if (key.startsWith("$")) out[key] = value;
  }
  return out;
}

class CueStreamController {
  readonly store: ExternalStore<CueStreamSnapshot>;
  private liveState: Record<string, unknown> = {};
  private abortController: AbortController | null = null;
  private repairedKey = "";

  constructor(initialHud: ActiveHudState) {
    this.store = new ExternalStore<CueStreamSnapshot>(
      {
        activeHud: initialHud,
        isStreaming: false,
        parseErrors: [],
        liveVars: {},
      },
      {
        onDetach: () => {
          this.abortController?.abort();
          this.abortController = null;
        },
      }
    );
  }

  handleStateUpdate = (next: Record<string, unknown>): void => {
    this.liveState = next;
    const liveVars = extractReactiveVars(next);
    this.store.setState((prev) => ({ ...prev, liveVars }));
  };

  streamVisual = async (opts: StreamVisualOptions, ctx: StreamRuntimeContext): Promise<void> => {
    this.abortController?.abort();
    const controller = new AbortController();
    this.abortController = controller;

    const currentHud = this.store.getSnapshot().activeHud;
    const snapshot = extractReactiveVars(this.liveState);
    const isRefine = opts.mode === "refine";
    const nextId = isRefine ? currentHud.id : `hud-${Date.now()}`;
    const nextRev = isRefine ? currentHud.revision + 1 : 1;
    const nextSeed = isRefine ? snapshot : {};

    ctx.onExpand();
    if (!isRefine) {
      this.liveState = {};
    }

    this.store.setState((prev) => ({
      ...prev,
      isStreaming: true,
      parseErrors: [],
      liveVars: isRefine ? prev.liveVars : {},
    }));

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (ctx.openAiKey) headers["x-openai-key"] = ctx.openAiKey;

      const res = await fetch("/api/openui", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          utterance: opts.prompt,
          transcriptContext: ctx.heardLine,
          mode: opts.mode,
          previousCode: isRefine || opts.mode === "repair" ? currentHud.code : undefined,
          liveState: snapshot,
          repairErrors: opts.repairErrors,
          screenImageDataUrl: opts.screenImageDataUrl,
          demoProgram: ctx.openAiKey ? undefined : opts.demoProgram,
        }),
      });

      if (!res.ok || !res.body) {
        const msg = res.status === 429 ? "Rate limit hit — try again shortly" : "Stream request failed";
        throw new Error(msg);
      }

      const engine = res.headers.get("X-Cue-Engine") || "openui-visual-hud";
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let raw = "";

      this.store.setState((prev) => ({
        ...prev,
        activeHud: {
          id: nextId,
          revision: nextRev,
          code: "",
          seedState: nextSeed,
          engine,
          activeSuggestionId: opts.suggestionId ?? null,
        },
      }));

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        raw += decoder.decode(value, { stream: true });
        const clean = sanitizeOpenUIStream(raw);
        this.store.setState((prev) => ({
          ...prev,
          activeHud: {
            ...prev.activeHud,
            id: nextId,
            revision: nextRev,
            code: clean,
            seedState: nextSeed,
            engine,
          },
        }));
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        ctx.onNotify((err as Error).message || "Stream interrupted — keeping active visual");
      }
    } finally {
      if (this.abortController === controller) {
        this.store.setState((prev) => ({ ...prev, isStreaming: false }));
      }
    }
  };

  handleErrors = (errs: OpenUIError[], ctx: StreamRuntimeContext): void => {
    const snap = this.store.getSnapshot();
    this.store.setState((prev) => ({ ...prev, parseErrors: errs }));

    const fatal = errs.filter((e) => e.severity !== "warning");
    const key = `${snap.activeHud.id}:${snap.activeHud.revision}`;

    if (
      !snap.isStreaming &&
      fatal.length > 0 &&
      ctx.openAiKey &&
      snap.activeHud.code.length > 10 &&
      this.repairedKey !== key
    ) {
      this.repairedKey = key;
      void this.streamVisual(
        {
          prompt: "Repair syntax",
          mode: "repair",
          repairErrors: fatal.map((f) => f.message).join("; "),
        },
        ctx
      );
    }
  };
}

export function useCueStream(
  params: StreamRuntimeContext & { initialHud: ActiveHudState }
) {
  const controllerRef = React.useRef<CueStreamController | null>(null);
  const initialSnapshotRef = React.useRef<CueStreamSnapshot | null>(null);

  if (!controllerRef.current) {
    controllerRef.current = new CueStreamController(params.initialHud);
    initialSnapshotRef.current = controllerRef.current.store.getSnapshot();
  }
  const controller = controllerRef.current;

  const ctxRef = React.useRef<StreamRuntimeContext>(params);
  ctxRef.current = params;

  const snapshot = React.useSyncExternalStore(
    controller.store.subscribe,
    controller.store.getSnapshot,
    () => initialSnapshotRef.current!
  );

  const streamVisual = React.useCallback(
    (opts: StreamVisualOptions) => controller.streamVisual(opts, ctxRef.current),
    [controller]
  );

  const handleErrors = React.useCallback(
    (errs: OpenUIError[]) => controller.handleErrors(errs, ctxRef.current),
    [controller]
  );

  return {
    activeHud: snapshot.activeHud,
    isStreaming: snapshot.isStreaming,
    parseErrors: snapshot.parseErrors,
    liveVars: snapshot.liveVars,
    streamVisual,
    handleStateUpdate: controller.handleStateUpdate,
    handleErrors,
  };
}
