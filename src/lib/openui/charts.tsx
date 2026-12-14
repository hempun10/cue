"use client";

import * as React from "react";
import { z } from "zod/v4";
import { defineComponent } from "@openuidev/react-lang";
import { formatMetricValue } from "./format";

const RING_COLORS = [
  "var(--accent-solid)",
  "var(--chart-secondary)",
  "var(--status-positive)",
  "var(--chart-tertiary)",
] as const;

interface Point2D {
  x: number;
  y: number;
  v: number;
}

function safeCoord(n: number): string {
  return (Number.isFinite(n) ? n : 0).toFixed(1);
}

function buildSmoothPath(pts: Point2D[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${safeCoord(pts[0].x)} ${safeCoord(pts[0].y)}`;
  let d = `M ${safeCoord(pts[0].x)} ${safeCoord(pts[0].y)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = safeCoord((p0.x + p1.x) / 2);
    d += ` C ${cx} ${safeCoord(p0.y)}, ${cx} ${safeCoord(p1.y)}, ${safeCoord(p1.x)} ${safeCoord(p1.y)}`;
  }
  return d;
}

function morphStyle(d: string): React.CSSProperties {
  return {
    d: `path("${d}")`,
    transition: "d 520ms cubic-bezier(0.22, 1, 0.36, 1)",
  } as React.CSSProperties;
}

export const AreaChartComp = defineComponent({
  name: "AreaChart",
  description:
    "Interactive smooth SVG spline/area chart supporting 1 or 2 reactive numeric series with hover inspection. Bends live as $variables change.",
  props: z.object({
    title: z.string().describe("Short chart title"),
    labels: z.array(z.string()).describe("X-axis tick labels"),
    seriesA: z.array(z.number()).describe("Primary numeric data points"),
    seriesALabel: z.string().describe("Legend label for seriesA"),
    seriesB: z.array(z.number()).optional().describe("Optional comparison series matching seriesA length"),
    seriesBLabel: z.string().optional().describe("Legend label for seriesB"),
    unit: z.string().optional().describe("Unit suffix or '$' prefix for readouts"),
  }),
  component: ({ props }) => {
    const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
    const uid = React.useId().replace(/:/g, "");
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const seriesA = Array.isArray(props.seriesA) ? props.seriesA.map((n) => Number(n) || 0) : [];
    const seriesB = Array.isArray(props.seriesB) ? props.seriesB.map((n) => Number(n) || 0) : [];
    const hasB = seriesB.length === seriesA.length && seriesB.length > 1;

    const allVals = [...seriesA, ...(hasB ? seriesB : [])];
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

    const toPoints = (arr: number[]): Point2D[] =>
      arr.map((v, i) => ({
        x: padL + (arr.length <= 1 ? plotW / 2 : (i / (arr.length - 1)) * plotW),
        y: padT + plotH - ((v - minVal) / span) * plotH,
        v,
      }));

    const ptsA = toPoints(seriesA);
    const ptsB = hasB ? toPoints(seriesB) : [];
    const lineA = buildSmoothPath(ptsA);
    const areaA =
      ptsA.length > 1
        ? `${lineA} L ${ptsA[ptsA.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsA[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : "";
    const lineB = hasB ? buildSmoothPath(ptsB) : "";

    const activeIdx = hoverIdx !== null && hoverIdx < seriesA.length ? hoverIdx : seriesA.length - 1;
    const activeA = seriesA[activeIdx] ?? 0;
    const activeB = hasB ? seriesB[activeIdx] ?? 0 : null;
    const activeLbl = labels[activeIdx] ?? "";

    return (
      <div className="rounded-[10px] bg-[oklch(1_0_0/0.03)] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-[var(--text-primary)]">{props.title}</span>
          <div className="flex items-center gap-3 text-[11.5px] tabular">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[var(--accent-solid)]" />
              <span>{props.seriesALabel}:</span>
              <strong className="font-mono font-semibold text-[var(--text-primary)]">
                {formatMetricValue(activeA, props.unit)}
              </strong>
            </span>
            {hasB && props.seriesBLabel && activeB !== null && (
              <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--chart-secondary)]" />
                <span>{props.seriesBLabel}:</span>
                <strong className="font-mono font-semibold text-[var(--text-primary)]">
                  {formatMetricValue(activeB, props.unit)}
                </strong>
              </span>
            )}
            {activeLbl && (
              <span className="font-mono text-[11px] text-[var(--text-muted)]">({activeLbl})</span>
            )}
          </div>
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-[126px] overflow-visible select-none"
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={props.title}
        >
          <defs>
            <linearGradient id={`grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent-solid)" stopOpacity="0.34" />
              <stop offset="100%" stopColor="var(--accent-solid)" stopOpacity="0.01" />
            </linearGradient>
          </defs>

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

          {areaA && <path d={areaA} style={morphStyle(areaA)} fill={`url(#grad-${uid})`} />}
          {lineA && (
            <path
              d={lineA}
              style={morphStyle(lineA)}
              fill="none"
              stroke="var(--accent-solid)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          )}

          {lineB && (
            <path
              d={lineB}
              style={morphStyle(lineB)}
              fill="none"
              stroke="var(--chart-secondary)"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinecap="round"
            />
          )}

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

export const DonutChartComp = defineComponent({
  name: "DonutChart",
  description:
    "Interactive SVG donut ring breakdown with live center metric and tabular percentage legend.",
  props: z.object({
    title: z.string().describe("Chart heading"),
    labels: z.array(z.string()).describe("Category labels"),
    values: z.array(z.number()).describe("Positive numeric value per category"),
    centerLabel: z.string().describe("Default center caption"),
    centerValue: z.any().describe("Default center KPI value"),
    unit: z.string().optional().describe("Unit suffix or '$' prefix"),
  }),
  component: ({ props }) => {
    const [activeIdx, setActiveIdx] = React.useState<number | null>(null);
    const labels = Array.isArray(props.labels) ? props.labels : [];
    const values = Array.isArray(props.values)
      ? props.values.map((v) => Math.max(0, Number(v) || 0))
      : [];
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
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="-rotate-90"
              role="img"
              aria-label={props.title}
            >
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
                {hovered ? formatMetricValue(hovered.value, props.unit) : formatMetricValue(props.centerValue)}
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
                  <span className="text-[var(--text-primary)] font-medium">
                    {formatMetricValue(s.value, props.unit)}
                  </span>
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

export const CompareBarsComp = defineComponent({
  name: "CompareBars",
  description: "Proportional horizontal bar comparison with tabular value readouts.",
  props: z.object({
    title: z.string().describe("Chart heading"),
    labels: z.array(z.string()).describe("Row labels"),
    values: z.array(z.number()).describe("Numeric values aligned with labels"),
    unit: z.string().optional().describe("Unit suffix or '$' prefix"),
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
                    {formatMetricValue(v, props.unit)}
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

export const CompareMatrixComp = defineComponent({
  name: "CompareMatrix",
  description: "Scannable hairline-ruled comparison table.",
  props: z.object({
    columns: z.array(z.string()).describe("Column headers"),
    rows: z.array(z.array(z.string())).describe("2D array of string cell values"),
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

export const BarMeterComp = defineComponent({
  name: "BarMeter",
  description: "Horizontal utilization meter wired to a reactive value and max target.",
  props: z.object({
    label: z.string().describe("Meter caption"),
    value: z.number().describe("Current reactive value"),
    max: z.number().describe("Target maximum value"),
    unit: z.string().optional().describe("Unit suffix or '$' prefix"),
    tone: z.string().optional().describe("Fill color tone: 'accent', 'positive', or 'negative'"),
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
            {formatMetricValue(val, props.unit)} / {formatMetricValue(max, props.unit)}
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

export const CHART_COMPONENTS = [
  AreaChartComp,
  DonutChartComp,
  CompareBarsComp,
  CompareMatrixComp,
  BarMeterComp,
];
