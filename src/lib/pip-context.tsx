"use client";

import * as React from "react";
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

export function useDocumentPiP() {
  const [pipWindow, setPipWindow] = React.useState<DocumentPiPWindow | null>(null);
  const [pipSupported, setPipSupported] = React.useState(false);
  const [isNativeMac, setIsNativeMac] = React.useState(false);

  React.useEffect(() => {
    setPipSupported(typeof window !== "undefined" && "documentPictureInPicture" in window);
    setIsNativeMac(typeof window !== "undefined" && Boolean(window.__CUE_NATIVE__));
  }, []);

  // Ensure any floating PiP window closes cleanly if the host component unmounts.
  React.useEffect(() => {
    if (!pipWindow) return;
    const handlePageHide = () => setPipWindow(null);
    pipWindow.addEventListener("pagehide", handlePageHide);
    return () => {
      pipWindow.removeEventListener("pagehide", handlePageHide);
    };
  }, [pipWindow]);

  const closePiP = React.useCallback(() => {
    setPipWindow((current) => {
      if (current && !current.closed) {
        current.close();
      }
      return null;
    });
  }, []);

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
      mirrorStylesheets(win.document);
      setPipWindow(win);
    } catch {
      // User dismissed or browser disallowed Document Picture-in-Picture.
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
