"use client";

import * as React from "react";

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

interface DocumentPiPWindow extends Window {
  document: Document;
}

declare global {
  interface Window {
    documentPictureInPicture?: {
      requestWindow: (opts?: { width?: number; height?: number }) => Promise<DocumentPiPWindow>;
      window: DocumentPiPWindow | null;
    };
    __CUE_NATIVE__?: {
      version: string;
      platform: string;
    };
    webkit?: {
      messageHandlers?: {
        cueNative?: {
          postMessage: (msg: Record<string, unknown>) => void;
        };
      };
    };
    __cueNativeEvent?: (payload: {
      type: "transcript" | "screen" | "status" | "error";
      text?: string;
      isFinal?: boolean;
      dataUrl?: string;
      status?: string;
      message?: string;
    }) => void;
  }
}

export function useDocumentPiP() {
  const [pipWindow, setPipWindow] = React.useState<DocumentPiPWindow | null>(null);
  const [pipSupported, setPipSupported] = React.useState(false);
  const [isNativeMac, setIsNativeMac] = React.useState(false);

  React.useEffect(() => {
    setPipSupported(typeof window !== "undefined" && "documentPictureInPicture" in window);
    setIsNativeMac(typeof window !== "undefined" && Boolean(window.__CUE_NATIVE__));
  }, []);

  const closePiP = React.useCallback(() => {
    if (pipWindow && !pipWindow.closed) {
      pipWindow.close();
    }
    setPipWindow(null);
  }, [pipWindow]);

  const openPiP = React.useCallback(async () => {
    if (!window.documentPictureInPicture) return;
    if (pipWindow && !pipWindow.closed) {
      pipWindow.focus();
      return;
    }

    try {
      const win = await window.documentPictureInPicture.requestWindow({
        width: 620,
        height: 620,
      });

      // Mirror root classes and inline CSS vars (Next.js fonts, Tailwind v4 theme)
      win.document.documentElement.className = document.documentElement.className;
      win.document.documentElement.style.cssText = document.documentElement.style.cssText;
      win.document.body.className = "bg-[var(--bg-canvas)] text-[var(--text-primary)] antialiased m-0 p-2 overflow-x-hidden";
      win.document.title = "Cue — Live Visual HUD";

      // Clone every stylesheet & inline style node into PiP window
      const headNodes = Array.from(
        document.querySelectorAll('link[rel="stylesheet"], style')
      );
      for (const node of headNodes) {
        if (node.tagName === "LINK") {
          const link = win.document.createElement("link");
          link.rel = "stylesheet";
          link.href = (node as HTMLLinkElement).href;
          win.document.head.appendChild(link);
        } else {
          const style = win.document.createElement("style");
          style.textContent = node.textContent;
          win.document.head.appendChild(style);
        }
      }

      win.addEventListener("pagehide", () => {
        setPipWindow(null);
      });

      setPipWindow(win);
    } catch {
      // User dismissed or browser disallowed PiP
    }
  }, [pipWindow]);

  return {
    pipWindow,
    pipContainer: pipWindow?.document.body ?? null,
    pipSupported,
    isNativeMac,
    isFloating: Boolean(pipWindow && !pipWindow.closed),
    openPiP,
    closePiP,
  };
}
