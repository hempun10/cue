"use client";

import * as React from "react";
import { deriveSuggestionsFromSpeech, type QuickSuggestion } from "@/lib/cue-engine";
import type { SpeechRecognitionInstance } from "@/types/browser";

interface UseSpeechCaptureOptions {
  isNativeMac: boolean;
  onHeardLine: (line: string) => void;
  onSuggestions: (items: QuickSuggestion[]) => void;
  onScreenCapture: (dataUrl: string) => void;
  onNotify: (msg: string) => void;
}

export function useSpeechCapture({
  isNativeMac,
  onHeardLine,
  onSuggestions,
  onScreenCapture,
  onNotify,
}: UseSpeechCaptureOptions) {
  const [micActive, setMicActive] = React.useState(false);
  const recognitionRef = React.useRef<SpeechRecognitionInstance | null>(null);

  // Stop any active browser speech recognizer on unmount.
  React.useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
    };
  }, []);

  // Wire native macOS Swift SFSpeechRecognizer & ScreenCaptureKit bridge.
  React.useEffect(() => {
    window.__cueNativeEvent = (payload) => {
      if (payload.type === "transcript" && payload.text) {
        onHeardLine(`“${payload.text}”`);
        if (payload.isFinal && payload.text.trim().length > 8) {
          onSuggestions(deriveSuggestionsFromSpeech(payload.text));
        }
      } else if (payload.type === "screen" && payload.dataUrl) {
        onNotify("Captured screen behind Cue — generating visual…");
        onScreenCapture(payload.dataUrl);
      } else if (payload.type === "status") {
        if (payload.status === "listening") setMicActive(true);
        if (payload.status === "stopped") setMicActive(false);
      } else if (payload.type === "error" && payload.message) {
        onNotify(payload.message);
      }
    };

    return () => {
      delete window.__cueNativeEvent;
    };
  }, [onHeardLine, onNotify, onScreenCapture, onSuggestions]);

  const toggleMic = React.useCallback(() => {
    if (isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({
        cmd: micActive ? "stopSpeech" : "startSpeech",
      });
      setMicActive((v) => !v);
      return;
    }

    if (micActive) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setMicActive(false);
      return;
    }

    const SpeechRec = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!SpeechRec) {
      onNotify("Live Speech API requires Chrome or Cue.app");
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res?.[0]?.transcript?.trim() ?? "";
        if (!text) continue;
        onHeardLine(`“${text}”`);
        if (res.isFinal && text.length > 8) {
          onSuggestions(deriveSuggestionsFromSpeech(text));
        }
      }
    };
    rec.onerror = () => setMicActive(false);
    rec.onend = () => setMicActive(false);
    rec.start();

    recognitionRef.current = rec;
    setMicActive(true);
    onNotify("Listening — quick question pills update as you talk");
  }, [isNativeMac, micActive, onHeardLine, onNotify, onSuggestions]);

  const captureScreen = React.useCallback(async () => {
    if (isNativeMac && window.webkit?.messageHandlers?.cueNative) {
      window.webkit.messageHandlers.cueNative.postMessage({ cmd: "captureScreen" });
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      onNotify("Screen glance requires desktop Chrome or Cue.app");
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
        onScreenCapture(dataUrl);
      } finally {
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch {
      // User canceled screen picker.
    }
  }, [isNativeMac, onNotify, onScreenCapture]);

  return { micActive, toggleMic, captureScreen };
}
