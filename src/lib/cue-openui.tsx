"use client";

import * as React from "react";
import { z } from "zod/v4";
import {
  createLibrary,
  defineComponent,
  defineFunction,
  defineAction,
  reactive,
  action,
  useStateField,
  useTriggerAction,
  useFormName,
  useIsStreaming,
} from "@openuidev/react-lang";
import {
  Check,
  Play,
  Pause,
  RotateCcw,
  Pin,
  Copy,
  ArrowUpRight,
  Clock,
} from "lucide-react";
import { Slider as UiSlider } from "@/components/ui/slider";
import { Switch as UiSwitch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";

/* ─── Formatting & Sound Helpers ─── */
function playChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.14);
      gain.gain.setValueAtTime(0.001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.45);
    });
  } catch {
    // ignore autoplay restriction
  }
}

function fmtNum(val: unknown, unit?: string): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "0";
    if (unit === "$") {
      const neg = val < 0;
      const abs = Math.abs(val);
      const formatted =
        abs >= 1000
          ? Math.round(abs).toLocaleString("en-US")
          : abs.toLocaleString("en-US", {
              minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
              maximumFractionDigits: 2,
            });
      return `${neg ? "-" : ""}$${formatted}`;
    }
    const base = Number.isInteger(val) ? val.toLocaleString("en-US") : val.toFixed(1);
    return unit ? `${base}${unit.startsWith("%") || unit.startsWith("ms") ? unit : ` ${unit}`}` : base;
  }
  return String(val);
}

/* ─── 4 Non-Colliding Custom @Functions ─── */
const CurrencyFn = defineFunction({
  name: "Currency",
  description: "Format number as currency, e.g. @Currency(39168, '$')",
  params: z.object({ amount: z.number(), symbol: z.string().optional() }),
  fn: ({ amount, symbol }) => {
    const sym = symbol ?? "$";
    const num = Number.isFinite(amount) ? amount : 0;
    const neg = num < 0;
    const abs = Math.abs(num);
    const body =
      abs >= 100 && Math.abs(abs - Math.round(abs)) < 0.005
        ? Math.round(abs).toLocaleString("en-US")
        : abs.toLocaleString("en-US", {
            minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
            maximumFractionDigits: 2,
          });
    return `${neg ? "-" : ""}${sym}${body}`;
  },
});

const PercentFn = defineFunction({
  name: "Percent",
  description: "Format number as percentage string",
  params: z.object({ value: z.number(), decimals: z.number().optional() }),
  fn: ({ value, decimals }) => {
    const d = typeof decimals === "number" ? Math.max(0, Math.min(2, Math.round(decimals))) : 1;
    return `${(Number.isFinite(value) ? value : 0).toFixed(d)}%`;
  },
});

const ClampFn = defineFunction({
  name: "Clamp",
  description: "Clamp a number between min and max",
  params: z.object({ value: z.number(), min: z.number(), max: z.number() }),
  fn: ({ value, min, max }) => Math.max(min, Math.min(max, Number.isFinite(value) ? value : min)),
});

const FormatTimeFn = defineFunction({
  name: "FormatTime",
  description: "Format seconds into MM:SS",
  params: z.object({ seconds: z.number() }),
  fn: ({ seconds }) => {
    const t = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
  },
});

/* ─── 2 Custom Actions ─── */
const CopyTextAction = defineAction({
  name: "CopyText",
  description: "Copy text to clipboard with toast confirmation",
  params: z.object({ text: z.string(), toast: z.string().optional() }),
});

const PinDecisionAction = defineAction({
  name: "PinDecision",
  description: "Pin a visual decision snapshot to the HUD session strip",
  params: z.object({ title: z.string(), summary: z.string() }),
});

/* ─── Root Shell: CueCard (Clean Borderless HUD Canvas — No Nested Box Slop) ─── */
const CueCardComp = defineComponent({
  name: "CueCard",
  description: "Root visual canvas inside Cue Heads-Up Display.",
  props: z.object({
    title: z.string(),
    subtitle: z.string().optional(),
    children: z.array(z.any()),
  }),
  component: ({ props, renderNode }) => {
    const items = Array.isArray(props.children) ? props.children : [];
    return (
      <div className="cue-panel-enter space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] [text-wrap:balance] leading-[1.25]">
              {props.title}
            </h2>
            {props.subtitle && (
              <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)] leading-[1.45] [text-wrap:pretty]">
                {props.subtitle}
              </p>
            )}
          </div>
        </div>
        <div className="space-y-4">
          {items.map((node, i) => (
            <React.Fragment key={i}>{renderNode(node)}</React.Fragment>
          ))}
        </div>
      </div>
    );
  },
});

/* ─── Layout Primitives ─── */
const StackComp = defineComponent({
  name: "Stack",
  description: "Vertical layout stack ('sm' | 'md' | 'lg').",
  props: z.object({ gap: z.string().optional(), children: z.array(z.any()) }),
  component: ({ props, renderNode }) => {
    const gap = props.gap === "lg" ? "space-y-4" : props.gap === "sm" ? "space-y-2" : "space-y-3";
    const items = Array.isArray(props.children) ? props.children : [];
    return (
      <div className={gap}>
        {items.map((n, i) => (
          <React.Fragment key={i}>{renderNode(n)}</React.Fragment>
        ))}
      </div>
    );
  },
});

const RowComp = defineComponent({
  name: "Row",
  description: "Horizontal wrapping action/chip row ('sm' | 'md').",
  props: z.object({ gap: z.string().optional(), children: z.array(z.any()) }),
  component: ({ props, renderNode }) => {
    const items = Array.isArray(props.children) ? props.children : [];
    return (
      <div className={`flex flex-wrap items-center ${props.gap === "sm" ? "gap-2" : "gap-2.5"}`}>
        {items.map((n, i) => (
          <React.Fragment key={i}>{renderNode(n)}</React.Fragment>
        ))}
      </div>
    );
  },
});

const GridComp = defineComponent({
  name: "Grid",
  description: "Clean hairline-divided KPI or 2-column visual grid (columns: 2 | 3).",
  props: z.object({ columns: z.number().optional(), children: z.array(z.any()) }),
  component: ({ props, renderNode }) => {
    const cols = props.columns === 3 ? "grid-cols-3" : "grid-cols-2";
    const items = Array.isArray(props.children) ? props.children : [];
    return (
      <div className={`grid ${cols} gap-3`}>
        {items.map((n, i) => (
          <React.Fragment key={i}>{renderNode(n)}</React.Fragment>
        ))}
      </div>
    );
  },
});

const DividerComp = defineComponent({
  name: "Divider",
  description: "Subtle structural 1px hairline divider.",
  props: z.object({}),
  component: () => <div role="separator" className="h-px w-full bg-[var(--border-hairline)]" />,
});

const TextComp = defineComponent({
  name: "Text",
  description: "Brief callout note (keep under 1 sentence; prefer charts over prose).",
  props: z.object({ content: z.any(), tone: z.string().optional() }),
  component: ({ props }) => {
    const cls =
      props.tone === "warn"
        ? "text-[12.5px] text-[var(--status-negative)] leading-[1.45]"
        : props.tone === "accent"
          ? "text-[12.5px] font-medium text-[var(--accent-text)] leading-[1.45]"
          : "text-[12.5px] text-[var(--text-secondary)] leading-[1.45] [text-wrap:pretty]";
    return <p className={cls}>{fmtNum(props.content)}</p>;
  },
});

/* ─── Clean Hairline Metric (No Heavy Bordered Card Slop) ─── */
const MetricComp = defineComponent({
  name: "Metric",
  description: "Single live KPI with tabular-nums and semantic delta (tone: 'default' | 'positive' | 'negative' | 'accent').",
  props: z.object({
    label: z.string(),
    value: z.any(),
    delta: z.any().optional(),
    tone: z.string().optional(),
  }),
  component: ({ props }) => {
    const toneColor =
      props.tone === "positive" || props.tone === "green"
        ? "text-[var(--status-positive)]"
        : props.tone === "negative" || props.tone === "red"
          ? "text-[var(--status-negative)]"
          : props.tone === "accent" || props.tone === "amber"
            ? "text-[var(--accent-text)]"
            : "text-[var(--text-primary)]";
    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.035)] px-3.5 py-2.5">
        <span className="block text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)] truncate">
          {props.label}
        </span>
        <span className={`mt-1 block font-mono text-[20px] font-semibold tracking-[-0.02em] tabular ${toneColor}`}>
          {fmtNum(props.value)}
        </span>
        {props.delta !== undefined && props.delta !== null && String(props.delta).length > 0 && (
          <span className="mt-0.5 block text-[11.5px] text-[var(--text-secondary)] tabular truncate">
            {fmtNum(props.delta)}
          </span>
        )}
      </div>
    );
  },
});

/* ─── 1. REAL LIVE SVG AREA / SPLINE CHART (Bends at 60fps with $variables!) ─── */
function smoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

// CSS `d` transition lets the spline morph smoothly when $variables change.
const morph = (d: string) =>
  ({ d: `path("${d}")`, transition: "d 520ms cubic-bezier(0.22, 1, 0.36, 1)" }) as React.CSSProperties;

const AreaChartComp = defineComponent({
  name: "AreaChart",
  description:
    "Interactive smooth SVG spline/area chart supporting 1 or 2 reactive numeric series with hover inspection. Bends live as $variables change.",
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    seriesA: z.array(z.number()),
    seriesALabel: z.string(),
    seriesB: z.array(z.number()).optional(),
    seriesBLabel: z.string().optional(),
    unit: z.string().optional(),
  }),
  component: ({ props }) => {
    const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
    const uid = React.useId().replace(/:/g, "");
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const a = Array.isArray(props.seriesA) ? props.seriesA.map((n) => Number(n) || 0) : [];
    const b = Array.isArray(props.seriesB) ? props.seriesB.map((n) => Number(n) || 0) : [];
    const hasB = b.length === a.length && b.length > 1;

    const allVals = [...a, ...(hasB ? b : [])];
    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(1, ...allVals) * 1.12;
    const span = Math.max(1, maxVal - minVal);

    const W = 520;
    const H = 134;
    const padL = 8;
    const padR = 8;
    const padT = 10;
    const padB = 22;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const toPts = (arr: number[]) =>
      arr.map((v, i) => ({
        x: padL + (arr.length <= 1 ? plotW / 2 : (i / (arr.length - 1)) * plotW),
        y: padT + plotH - ((v - minVal) / span) * plotH,
        v,
      }));

    const ptsA = toPts(a);
    const ptsB = hasB ? toPts(b) : [];
    const lineA = smoothPath(ptsA);
    const areaA =
      ptsA.length > 1
        ? `${lineA} L ${ptsA[ptsA.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsA[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : "";
    const lineB = hasB ? smoothPath(ptsB) : "";

    const activeIdx = hoverIdx !== null && hoverIdx < a.length ? hoverIdx : a.length - 1;
    const activeA = a[activeIdx] ?? 0;
    const activeB = hasB ? b[activeIdx] ?? 0 : null;
    const activeLbl = labels[activeIdx] ?? "";

    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.03)] p-3.5 space-y-2.5">
        {/* Chart Header & Live Hover Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--text-primary)]">
            {props.title}
          </span>
          <div className="flex items-center gap-3 text-[11.5px] tabular">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-solid)]" />
              <span>{props.seriesALabel}:</span>
              <strong className="font-mono font-semibold text-[var(--text-primary)]">
                {fmtNum(activeA, props.unit)}
              </strong>
            </span>
            {hasB && props.seriesBLabel && activeB !== null && (
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--chart-secondary)]" />
                <span>{props.seriesBLabel}:</span>
                <strong className="font-mono font-semibold text-[var(--text-primary)]">
                  {fmtNum(activeB, props.unit)}
                </strong>
              </span>
            )}
            {activeLbl && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">({activeLbl})</span>
            )}
          </div>
        </div>

        {/* Interactive SVG Plot */}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[126px] overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-solid)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--accent-solid)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines */}
          {[0, 0.5, 1].map((t) => {
            const y = padT + plotH * t;
            return (
              <line
                key={t}
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="oklch(1 0 0 / 0.07)"
                strokeWidth="1"
                strokeDasharray={t === 1 ? undefined : "3 4"}
              />
            );
          })}

          {/* Area Fill + Primary Spline */}
          {areaA && <path d={areaA} style={morph(areaA)} fill={`url(#grad-${uid})`} />}
          {lineA && (
            <path
              d={lineA}
              style={morph(lineA)}
              fill="none"
              stroke="var(--accent-solid)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {/* Optional Secondary Comparison Spline */}
          {lineB && (
            <path
              d={lineB}
              style={morph(lineB)}
              fill="none"
              stroke="var(--chart-secondary)"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
          )}

          {/* Hover Crosshair & Nodes */}
          {ptsA[activeIdx] && (
            <g>
              <line
                x1={ptsA[activeIdx].x}
                y1={padT}
                x2={ptsA[activeIdx].x}
                y2={padT + plotH}
                stroke="oklch(1 0 0 / 0.18)"
                strokeWidth="1"
              />
              <circle
                cx={ptsA[activeIdx].x}
                cy={ptsA[activeIdx].y}
                r="4.5"
                fill="var(--accent-solid)"
                stroke="var(--n-950)"
                strokeWidth="2"
              />
              {hasB && ptsB[activeIdx] && (
                <circle
                  cx={ptsB[activeIdx].x}
                  cy={ptsB[activeIdx].y}
                  r="4"
                  fill="var(--chart-secondary)"
                  stroke="var(--n-950)"
                  strokeWidth="2"
                />
              )}
            </g>
          )}

          {/* X-axis labels */}
          {ptsA.map((pt, i) => (
            <text
              key={i}
              x={pt.x}
              y={H - 4}
              textAnchor={i === 0 ? "start" : i === ptsA.length - 1 ? "end" : "middle"}
              fill={i === activeIdx ? "var(--text-primary)" : "var(--text-muted)"}
              fontSize="10.5"
              fontFamily="var(--font-mono), monospace"
            >
              {labels[i] ?? ""}
            </text>
          ))}

          {/* Invisible hit columns for smooth hover inspection */}
          {ptsA.map((pt, i) => {
            const colW = plotW / Math.max(1, ptsA.length);
            return (
              <rect
                key={`hit-${i}`}
                x={Math.max(0, pt.x - colW / 2)}
                y={0}
                width={colW}
                height={H}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}
        </svg>
      </div>
    );
  },
});

/* ─── 2. REAL LIVE SVG DONUT RING BREAKDOWN ─── */
const RING_COLORS = [
  "var(--accent-solid)",
  "var(--chart-secondary)",
  "var(--status-positive)",
  "var(--chart-tertiary)",
];

const DonutChartComp = defineComponent({
  name: "DonutChart",
  description:
    "Crisp SVG donut ring breakdown with live center metric and tabular percentage legend.",
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    values: z.array(z.number()),
    centerLabel: z.string(),
    centerValue: z.any(),
    unit: z.string().optional(),
  }),
  component: ({ props }) => {
    const [activeIdx, setActiveIdx] = React.useState<number | null>(null);
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values) ? props.values.map((v) => Math.max(0, Number(v) || 0)) : [];
    const total = Math.max(0.0001, values.reduce((a, b) => a + b, 0));

    const size = 132;
    const r = 49;
    const circ = 2 * Math.PI * r;
    let accum = 0;

    const slices = values.map((v, idx) => {
      const frac = v / total;
      const len = Math.max(0, frac * circ - 3);
      const offset = -accum * circ;
      accum += frac;
      return {
        label: labels[idx] ?? `Item ${idx + 1}`,
        value: v,
        pct: Math.round(frac * 100),
        len,
        offset,
        color: RING_COLORS[idx % RING_COLORS.length],
      };
    });

    const hovered = activeIdx !== null ? slices[activeIdx] : null;

    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.03)] p-3.5">
        <span className="block text-[12px] font-medium text-[var(--text-primary)] mb-3">
          {props.title}
        </span>
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
              <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke="oklch(1 0 0 / 0.07)"
                strokeWidth="12"
              />
              {slices.map((s, idx) => (
                <circle
                  key={idx}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={activeIdx === idx ? "14" : "11.5"}
                  strokeDasharray={`${s.len} ${circ}`}
                  strokeDashoffset={s.offset}
                  strokeLinecap="round"
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onMouseLeave={() => setActiveIdx(null)}
                />
              ))}
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className="text-[10px] uppercase tracking-[0.05em] text-[var(--text-muted)] truncate max-w-[82px]">
                {hovered ? hovered.label : props.centerLabel}
              </span>
              <span className="font-mono text-[15px] font-semibold tabular text-[var(--text-primary)]">
                {hovered ? fmtNum(hovered.value, props.unit) : fmtNum(props.centerValue)}
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2">
            {slices.map((s, idx) => (
              <div
                key={idx}
                onMouseEnter={() => setActiveIdx(idx)}
                onMouseLeave={() => setActiveIdx(null)}
                className="flex items-center justify-between gap-2 rounded-[6px] px-2 py-1 hover:bg-[var(--bg-hover)] transition-colors cursor-default"
              >
                <span className="inline-flex items-center gap-2 min-w-0 text-[12px] text-[var(--text-primary)]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: s.color }} />
                  <span className="truncate">{s.label}</span>
                </span>
                <span className="flex items-center gap-2.5 shrink-0 font-mono text-[12px] tabular">
                  <span className="text-[var(--text-primary)] font-medium">{fmtNum(s.value, props.unit)}</span>
                  <span className="w-8 text-right text-[var(--text-muted)]">{s.pct}%</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  },
});

/* ─── 3. GROUPED / PROPORTIONAL BAR VISUAL ─── */
const CompareBarsComp = defineComponent({
  name: "CompareBars",
  description: "Clean proportional visual bar comparison with tabular readouts.",
  props: z.object({
    title: z.string(),
    labels: z.array(z.string()),
    values: z.array(z.number()),
    unit: z.string().optional(),
  }),
  component: ({ props }) => {
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values) ? props.values.map((v) => Number(v) || 0) : [];
    const maxVal = Math.max(1, ...values.map((v) => Math.abs(v)));
    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.03)] p-3.5 space-y-2.5">
        <span className="block text-[12px] font-medium text-[var(--text-primary)]">{props.title}</span>
        <div className="space-y-2.5">
          {labels.map((lbl, idx) => {
            const v = values[idx] ?? 0;
            const pct = Math.max(4, Math.min(100, (Math.abs(v) / maxVal) * 100));
            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-[12px]">
                  <span className="text-[var(--text-secondary)] truncate pr-2">{lbl}</span>
                  <span className="font-mono font-medium tabular text-[var(--text-primary)] shrink-0">
                    {fmtNum(v, props.unit)}
                  </span>
                </div>
                <div className="h-[6px] w-full rounded-full bg-[oklch(1_0_0/0.07)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-200 ease-out"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: RING_COLORS[idx % RING_COLORS.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
});

/* ─── 4. BORDERLESS HAIRLINE COMPARISON MATRIX ─── */
const CompareMatrixComp = defineComponent({
  name: "CompareMatrix",
  description: "Scannable hairline-ruled comparison table (columns: string[], rows: string[][]).",
  props: z.object({
    columns: z.array(z.string()),
    rows: z.array(z.array(z.string())),
  }),
  component: ({ props }) => {
    const cols = Array.isArray(props.columns) ? props.columns : [];
    const rows = Array.isArray(props.rows) ? props.rows : [];
    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.03)] overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-hairline)]">
              {cols.map((c, i) => (
                <th
                  key={i}
                  className="px-3.5 py-2 text-[11px] font-medium uppercase tracking-[0.05em] text-[var(--text-muted)]"
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-hairline)]">
            {rows.map((r, ri) => (
              <tr key={ri} className="hover:bg-[var(--bg-hover)] transition-colors">
                {(Array.isArray(r) ? r : []).map((cell, ci) => (
                  <td
                    key={ci}
                    className={
                      ci === 0
                        ? "px-3.5 py-2 text-[12px] font-medium text-[var(--text-primary)]"
                        : "px-3.5 py-2 text-[12px] text-[var(--text-secondary)] tabular"
                    }
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  },
});

/* ─── 5. HORIZONTAL PROGRESS METER ─── */
const BarMeterComp = defineComponent({
  name: "BarMeter",
  description: "Horizontal utilization meter wired to a reactive value and max.",
  props: z.object({
    label: z.string(),
    value: z.number(),
    max: z.number(),
    unit: z.string().optional(),
    tone: z.string().optional(),
  }),
  component: ({ props }) => {
    const max = Math.max(0.0001, Number(props.max) || 100);
    const val = Number(props.value) || 0;
    const pct = Math.max(0, Math.min(100, (val / max) * 100));
    const fill =
      props.tone === "negative" || props.tone === "red"
        ? "var(--status-negative)"
        : props.tone === "positive" || props.tone === "green"
          ? "var(--status-positive)"
          : "var(--accent-solid)";
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[var(--text-secondary)]">{props.label}</span>
          <span className="font-mono tabular text-[var(--text-primary)]">
            {fmtNum(val, props.unit)} / {fmtNum(max, props.unit)}
          </span>
        </div>
        <div className="h-[6px] w-full overflow-hidden rounded-full bg-[oklch(1_0_0/0.08)]">
          <div
            className="h-full rounded-full transition-all duration-200 ease-out"
            style={{ width: `${pct}%`, backgroundColor: fill }}
          />
        </div>
      </div>
    );
  },
});

/* ─── 6. REACTIVE CONTROLS (Base UI + $variables) ─── */
const SliderComp = defineComponent({
  name: "Slider",
  description: "Two-way reactive slider bound to a $variable.",
  props: z.object({
    label: z.string(),
    value: reactive(z.number()),
    min: z.number(),
    max: z.number(),
    step: z.number().optional(),
    unit: z.string().optional(),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.value);
    const streaming = useIsStreaming();
    const numVal = typeof field.value === "number" && Number.isFinite(field.value) ? field.value : props.min;
    return (
      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[var(--text-secondary)]">{props.label}</span>
          <span className="font-mono font-medium tabular text-[var(--text-primary)]">
            {fmtNum(numVal, props.unit)}
          </span>
        </div>
        <UiSlider
          value={numVal}
          min={props.min}
          max={props.max}
          step={props.step && props.step > 0 ? props.step : 1}
          onValueChange={(next) => {
            if (!streaming) field.setValue(next);
          }}
          aria-label={props.label}
        />
      </div>
    );
  },
});

const ToggleComp = defineComponent({
  name: "Toggle",
  description: "Two-way reactive boolean switch bound to a $variable.",
  props: z.object({
    label: z.string(),
    checked: reactive(z.boolean()),
    description: z.string().optional(),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.checked);
    const streaming = useIsStreaming();
    const checked = Boolean(field.value);
    return (
      <div className="flex items-center justify-between gap-3 py-1">
        <div className="min-w-0">
          <span className="block text-[12.5px] font-medium text-[var(--text-primary)]">
            {props.label}
          </span>
          {props.description && (
            <span className="block text-[11.5px] text-[var(--text-muted)] mt-0.5">
              {props.description}
            </span>
          )}
        </div>
        <UiSwitch
          checked={checked}
          onCheckedChange={(next) => {
            if (!streaming) field.setValue(next);
          }}
          aria-label={props.label}
        />
      </div>
    );
  },
});

const SelectComp = defineComponent({
  name: "Select",
  description: "Two-way reactive segmented option selector bound to a $variable.",
  props: z.object({
    label: z.string(),
    value: reactive(z.string()),
    options: z.array(z.string()),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.value);
    const streaming = useIsStreaming();
    const opts = Array.isArray(props.options) && props.options.length > 0 ? props.options : ["Option"];
    const curr = typeof field.value === "string" && opts.includes(field.value) ? field.value : opts[0];
    return (
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12px] text-[var(--text-secondary)] shrink-0">{props.label}</span>
        <Tabs
          value={curr}
          onValueChange={(next) => {
            if (!streaming && typeof next === "string") field.setValue(next);
          }}
        >
          <TabsList>
            {opts.map((opt) => (
              <TabsTrigger key={opt} value={opt}>
                {opt}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>
    );
  },
});

const CheckItemComp = defineComponent({
  name: "CheckItem",
  description: "Two-way reactive checklist row bound to a boolean $variable.",
  props: z.object({
    label: z.string(),
    checked: reactive(z.boolean()),
    meta: z.string().optional(),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.checked);
    const streaming = useIsStreaming();
    const isChecked = Boolean(field.value);
    return (
      <button
        type="button"
        onClick={() => {
          if (!streaming) field.setValue(!isChecked);
        }}
        className="flex w-full items-center justify-between gap-3 rounded-[8px] px-2.5 py-2 text-left hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={
              isChecked
                ? "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] bg-[var(--status-positive)] text-[var(--n-950)]"
                : "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border border-[var(--border-control)]"
            }
          >
            {isChecked && <Check className="h-3 w-3" strokeWidth={2.5} />}
          </span>
          <span
            className={
              isChecked
                ? "text-[12.5px] text-[var(--text-primary)] truncate"
                : "text-[12.5px] text-[var(--text-muted)] line-through truncate"
            }
          >
            {props.label}
          </span>
        </div>
        {props.meta && (
          <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular">
            {props.meta}
          </span>
        )}
      </button>
    );
  },
});

const TimerComp = defineComponent({
  name: "Timer",
  description: "Interactive countdown timer with Web Audio chime.",
  props: z.object({
    label: z.string(),
    seconds: z.number(),
    autoStart: z.boolean().optional(),
  }),
  component: ({ props }) => {
    const initial = Math.max(5, Math.round(Number(props.seconds) || 60));
    const [remaining, setRemaining] = React.useState(initial);
    const [running, setRunning] = React.useState(Boolean(props.autoStart));

    React.useEffect(() => setRemaining(initial), [initial]);

    React.useEffect(() => {
      if (!running) return;
      const id = window.setInterval(() => {
        setRemaining((prev) => {
          if (prev <= 1) {
            setRunning(false);
            playChime();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => window.clearInterval(id);
    }, [running]);

    const mins = Math.floor(remaining / 60);
    const secs = remaining % 60;

    return (
      <div className="flex items-center justify-between gap-3 rounded-[10px] bg-[oklch(1_0_0/0.035)] px-3.5 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="h-4 w-4 text-[var(--accent-text)] shrink-0" strokeWidth={1.65} />
          <span className="text-[12.5px] font-medium text-[var(--text-primary)] truncate">
            {props.label}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-[16px] font-semibold tabular text-[var(--text-primary)]">
            {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          </span>
          <Button variant="secondary" size="xs" onClick={() => setRunning((r) => !r)}>
            {running ? <Pause className="h-3 w-3" strokeWidth={1.75} /> : <Play className="h-3 w-3" strokeWidth={1.75} />}
            {running ? "Pause" : "Start"}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setRunning(false);
              setRemaining(initial);
            }}
            aria-label="Reset timer"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
          </Button>
        </div>
      </div>
    );
  },
});

const ActionButtonComp = defineComponent({
  name: "ActionButton",
  description: "Action button (@Set, @Reset, @ToAssistant, CopyText, PinDecision). Use 'primary' for at most ONE button per view.",
  props: z.object({
    label: z.string(),
    action: action(),
    variant: z.string().optional(),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    const formName = useFormName();
    const streaming = useIsStreaming();
    const v =
      props.variant === "primary"
        ? "primary"
        : props.variant === "ghost"
          ? "ghost"
          : "secondary";
    const lower = props.label.toLowerCase();
    const icon = lower.includes("copy") ? (
      <Copy className="h-3 w-3" strokeWidth={1.7} />
    ) : lower.includes("pin") || lower.includes("lock") ? (
      <Pin className="h-3 w-3" strokeWidth={1.7} />
    ) : (
      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.7} />
    );

    return (
      <Button
        variant={v}
        size="xs"
        disabled={streaming}
        onClick={() => triggerAction(props.label, formName, props.action)}
      >
        <span>{props.label}</span>
        {icon}
      </Button>
    );
  },
});

export const cueLibrary = createLibrary({
  root: "CueCard",
  components: [
    CueCardComp,
    StackComp,
    RowComp,
    GridComp,
    DividerComp,
    TextComp,
    MetricComp,
    AreaChartComp,
    DonutChartComp,
    CompareBarsComp,
    CompareMatrixComp,
    BarMeterComp,
    SliderComp,
    ToggleComp,
    SelectComp,
    CheckItemComp,
    TimerComp,
    ActionButtonComp,
  ],
  functions: [CurrencyFn, PercentFn, ClampFn, FormatTimeFn],
  actions: [CopyTextAction, PinDecisionAction],
});
