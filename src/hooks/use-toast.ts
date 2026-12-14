"use client";

import * as React from "react";

export function useToast(durationMs = 2200) {
  const [toast, setToast] = React.useState<string | null>(null);
  const timerRef = React.useRef<number | null>(null);

  const clear = React.useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const notify = React.useCallback(
    (message: string) => {
      clear();
      setToast(message);
      timerRef.current = window.setTimeout(() => {
        setToast((current) => (current === message ? null : current));
        timerRef.current = null;
      }, durationMs);
    },
    [clear, durationMs]
  );

  React.useEffect(() => clear, [clear]);

  return { toast, notify };
}
