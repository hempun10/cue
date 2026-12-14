"use client";

import * as React from "react";
import { z } from "zod/v4";
import { defineComponent } from "@openuidev/react-lang";
import { formatMetricValue } from "./format";

export const CueCardComp = defineComponent({
  name: "CueCard",
  description: "Root visual container rendered inside the Cue floating overlay.",
  props: z.object({
    title: z.string().describe("Short card headline"),
    subtitle: z.string().optional().describe("One-line context subtitle"),
    children: z.array(z.any()).describe("Child OpenUI components"),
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

export const StackComp = defineComponent({
  name: "Stack",
  description: "Vertical layout stack with spacing ('sm' | 'md' | 'lg').",
  props: z.object({
    gap: z.string().optional().describe("Vertical gap: 'sm', 'md', or 'lg'"),
    children: z.array(z.any()).describe("Stacked child components"),
  }),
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

export const RowComp = defineComponent({
  name: "Row",
  description: "Horizontal wrapping row for action buttons or chips ('sm' | 'md').",
  props: z.object({
    gap: z.string().optional().describe("Horizontal gap: 'sm' or 'md'"),
    children: z.array(z.any()).describe("Inline child components"),
  }),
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

export const GridComp = defineComponent({
  name: "Grid",
  description: "Two- or three-column grid for KPIs or side-by-side controls.",
  props: z.object({
    columns: z.number().optional().describe("Number of columns: 2 or 3"),
    children: z.array(z.any()).describe("Grid child components"),
  }),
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

export const DividerComp = defineComponent({
  name: "Divider",
  description: "Subtle 1px structural hairline divider.",
  props: z.object({}),
  component: () => <div role="separator" className="h-px w-full bg-[var(--border-hairline)]" />,
});

export const TextComp = defineComponent({
  name: "Text",
  description: "Brief callout note (keep under one sentence; prefer visual charts over prose).",
  props: z.object({
    content: z.any().describe("Text or reactive expression to display"),
    tone: z.string().optional().describe("Visual tone: 'default', 'accent', or 'warn'"),
  }),
  component: ({ props }) => {
    const cls =
      props.tone === "warn"
        ? "text-[12.5px] text-[var(--status-negative)] leading-[1.45]"
        : props.tone === "accent"
          ? "text-[12.5px] font-medium text-[var(--accent-text)] leading-[1.45]"
          : "text-[12.5px] text-[var(--text-secondary)] leading-[1.45] [text-wrap:pretty]";
    return <p className={cls}>{formatMetricValue(props.content)}</p>;
  },
});

export const MetricComp = defineComponent({
  name: "Metric",
  description: "Single live KPI tile with tabular numerals and optional semantic delta.",
  props: z.object({
    label: z.string().describe("Short uppercase KPI label"),
    value: z.any().describe("Primary reactive value or formatted string"),
    delta: z.any().optional().describe("Unit or delta subtitle"),
    tone: z
      .string()
      .optional()
      .describe("Semantic color tone: 'default', 'positive', 'negative', or 'accent'"),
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
        <span
          className={`mt-1 block font-mono text-[20px] font-semibold tracking-[-0.02em] tabular ${toneColor}`}
        >
          {formatMetricValue(props.value)}
        </span>
        {props.delta !== undefined && props.delta !== null && String(props.delta).length > 0 && (
          <span className="mt-0.5 block text-[11.5px] text-[var(--text-secondary)] tabular truncate">
            {formatMetricValue(props.delta)}
          </span>
        )}
      </div>
    );
  },
});

export const LAYOUT_COMPONENTS = [
  CueCardComp,
  StackComp,
  RowComp,
  GridComp,
  DividerComp,
  TextComp,
  MetricComp,
];
