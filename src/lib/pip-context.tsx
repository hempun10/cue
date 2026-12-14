"use client";

import * as React from "react";
import { ExternalStore } from "@/lib/external-store";
import type { DocumentPiPWindow } from "@/types/browser";

const PortalContainerContext = React.createContext<HTMLElement | null>(null);

export function PortalContainerProvider({
  container,
  children,
}: {
  container: HTMLElement | null;
  children: React.ReactNode;
}) {
  return (
    <PortalContainerContext.Provider value={container}>
      {children}
    </PortalContainerContext.Provider>
  );
}

export function usePortalContainer() {
  return React.useContext(PortalContainerContext);
}

const noopSubscribe = () => () => {};

function getPipSupportedSnapshot(): boolean {
  return typeof window !== "undefined" && "documentPictureInPicture" in window;
}

function getNativeMacSnapshot(): boolean {
  return typeof window !== "undefined" && Boolean(window.__CUE_NATIVE__);
}

function mirrorStylesheets(targetDoc: Document): void {
  targetDoc.documentElement.className = document.documentElement.className;
  targetDoc.documentElement.style.cssText = document.documentElement.style.cssText;
  targetDoc.body.className =
    "bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased m-0 p-2 overflow-x-hidden";
  targetDoc.title = "Cue — Live Visual HUD";

  const headNodes = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'));
  for (const node of headNodes) {
    if (node.tagName === "LINK") {
      const link = targetDoc.createElement("link");
      link.rel = "stylesheet";
      link.href = (node as HTMLLinkElement).href;
      targetDoc.head.appendChild(link);
    } else {
      const style = targetDoc.createElement("style");
      style.textContent = node.textContent;
      targetDoc.head.appendChild(style);
    }
  }
}

class DocumentPiPController {
  readonly store: ExternalStore<DocumentPiPWindow | null>;
  private detachPageHide: (() => void) | null = null;

  constructor() {
    this.store = new ExternalStore<DocumentPiPWindow | null>(null, {
      onDetach: () => this.close(),
    });
  }

  close = (): void => {
    this.detachPageHide?.();
    this.detachPageHide = null;
    const win = this.store.getSnapshot();
    if (win && !win.closed) {
      win.close();
    }
    this.store.setState(null);
  };

  open = async (): Promise<void> => {
    if (typeof window === "undefined" || !window.documentPictureInPicture) return;
    const current = this.store.getSnapshot();
    if (current && !current.closed) {
      current.focus();
      return;
    }

    try {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 620,
        height: 620,
      });
      mirrorStylesheets(win.document);

      const handlePageHide = () => {
        this.detachPageHide = null;
        this.store.setState(null);
      };
      win.addEventListener("pagehide", handlePageHide, { once: true });
      this.detachPageHide = () => win.removeEventListener("pagehide", handlePageHide);

      this.store.setState(win);
    } catch {
      // User dismissed or browser disallowed Document Picture-in-Picture.
    }
  };
}

export function useDocumentPiP() {
  const controllerRef = React.useRef<DocumentPiPController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new DocumentPiPController();
  }
  const controller = controllerRef.current;

  const pipSupported = React.useSyncExternalStore(
    noopSubscribe,
    getPipSupportedSnapshot,
    () => false
  );
  const isNativeMac = React.useSyncExternalStore(
    noopSubscribe,
    getNativeMacSnapshot,
    () => false
  );
  const pipWindow = React.useSyncExternalStore(
    controller.store.subscribe,
    controller.store.getSnapshot,
    () => null
  );

  return {
    pipWindow,
    pipContainer: pipWindow?.document.body ?? null,
    pipSupported,
    isNativeMac,
    isFloating: Boolean(pipWindow && !pipWindow.closed),
    openPiP: controller.open,
    closePiP: controller.close,
  };
}
