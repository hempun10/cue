"use client";

import * as React from "react";
import { deriveSuggestionsFromSpeech, type QuickSuggestion } from "@/lib/cue-engine";
import { ExternalStore } from "@/lib/external-store";
import type { CueNativeEventPayload, SpeechRecognitionInstance } from "@/types/browser";

interface SpeechCaptureCallbacks {
  isNativeMac: boolean;
  onHeardLine: (line: string) => void;
  onSuggestions: (items: QuickSuggestion[]) => void;
  onScreenCapture: (dataUrl: string) => void;
  onNotify: (msg: string) => void;
}

class SpeechCaptureController {
  readonly store: ExternalStore<boolean>;
  private recognition: SpeechRecognitionInstance | null = null;
  private getCallbacks: () => SpeechCaptureCallbacks;

  constructor(getCallbacks: () => SpeechCaptureCallbacks) {
    this.getCallbacks = getCallbacks;
    this.store = new ExternalStore<boolean>(false, {
      onAttach: () => this.attachNativeBridge(),
      onDetach: () => this.detachAll(),
    });
  }

  private attachNativeBridge(): void {
    if (typeof window === "undefined") return;
    window.__cueNativeEvent = (payload: CueNativeEventPayload) => {
      const cb = this.getCallbacks();
      if (payload.type === "transcript" && payload.text) {
        cb.onHeardLine(`“${payload.text}”`);
        if (payload.isFinal && payload.text.trim().length > 8) {
          cb.onSuggestions(deriveSuggestionsFromSpeech(payload.text));
        }
      } else if (payload.type === "screen" && payload.dataUrl) {
        cb.onNotify("Captured screen behind Cue — generating visual…");
        cb.onScreenCapture(payload.dataUrl);
      } else if (payload.type === "status") {
        if (payload.status === "listening") this.store.setState(true);
        if (payload.status === "stopped") this.store.setState(false);
      } else if (payload.type === "error" && payload.message) {
        cb.onNotify(payload.message);
      }
    };
  }

  private detachAll(): void {
    this.recognition?.stop();
    this.recognition = null;
    if (typeof window !== "undefined") {
      delete window.__cueNativeEvent;
    }
  }

  toggleMic = (): void => {
    const cb = this.getCallbacks();
    const active = this.store.getSnapshot();

    if (cb.isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({
        cmd: active ? "stopSpeech" : "startSpeech",
      });
      this.store.setState(!active);
      return;
    }

    if (active) {
      this.recognition?.stop();
      this.recognition = null;
      this.store.setState(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRec) {
      cb.onNotify("Live Speech API requires Chrome or Cue.app");
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      const latest = this.getCallbacks();
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;
        latest.onHeardLine(`“${text}”`);
        if (res.isFinal && text.length > 8) {
          latest.onSuggestions(deriveSuggestionsFromSpeech(text));
        }
      }
    };
    rec.onerror = () => this.store.setState(false);
    rec.onend = () => this.store.setState(false);
    rec.start();

    this.recognition = rec;
    this.store.setState(true);
    cb.onNotify("Listening — quick question pills update as you talk");
  };

  captureScreen = async (): Promise<void> => {
    const cb = this.getCallbacks();

    if (cb.isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({ cmd: "captureScreen" });
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      cb.onNotify("Screen glance requires desktop Chrome or Cue.app");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      try {
        const video = document.createElement("video");
        video.srcObject = stream;
        await video.play();
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 960 / Math.max(1, video.videoWidth));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        this.getCallbacks().onScreenCapture(dataUrl);
      } finally {
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      // User canceled screen picker.
    }
  };
}

export function useSpeechCapture(callbacks: SpeechCaptureCallbacks) {
  const callbacksRef = React.useRef(callbacks);
  callbacksRef.current = callbacks;

  const controllerRef = React.useRef<SpeechCaptureController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new SpeechCaptureController(() => callbacksRef.current);
  }
  const controller = controllerRef.current;

  const micActive = React.useSyncExternalStore(
    controller.store.subscribe,
    controller.store.getSnapshot,
    () => false
  );

  return {
    micActive,
    toggleMic: controller.toggleMic,
    captureScreen: controller.captureScreen,
  };
}
