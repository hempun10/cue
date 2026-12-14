let sharedAudioCtx: AudioContext | null = null;

/**
 * Plays a short two-note Web Audio chime using a lazily shared AudioContext
 * so repeated timer completions never exhaust browser audio context limits.
 */
export function playChime(): void {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const start = now + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  } catch {
    // Ignore autoplay restriction errors in restricted browser contexts.
  }
}

export function formatCurrencyValue(amount: number, symbol = "$"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const sign = safe < 0 ? "-" : "";
  const abs = Math.abs(safe);
  const body =
    abs >= 100 && Math.abs(abs - Math.round(abs)) < 0.005
      ? Math.round(abs).toLocaleString("en-US")
      : abs.toLocaleString("en-US", {
          minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
          maximumFractionDigits: 2,
        });
  return `${sign}${symbol}${body}`;
}

export function formatMetricValue(val: unknown, unit?: string): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "0";
    if (unit === "$") {
      const sign = val < 0 ? "-" : "";
      const abs = Math.abs(val);
      const formatted =
        abs >= 1000
          ? Math.round(abs).toLocaleString("en-US")
          : abs.toLocaleString("en-US", {
              minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
              maximumFractionDigits: 2,
            });
      return `${sign}$${formatted}`;
    }
    const base = Number.isInteger(val) ? val.toLocaleString("en-US") : val.toFixed(1);
    if (!unit) return base;
    return unit.startsWith("%") || unit.startsWith("ms") ? `${base}${unit}` : `${base} ${unit}`;
  }
  return String(val);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
