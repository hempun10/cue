"use client";

import { z } from "zod/v4";
import { defineAction, defineFunction } from "@openuidev/react-lang";
import { formatCurrencyValue, formatDuration } from "./format";

export const CurrencyFn = defineFunction({
  name: "Currency",
  description: "Format a numeric amount as currency, e.g. @Currency(39168, '$').",
  params: z.object({
    amount: z.number().describe("Numeric value to format"),
    symbol: z.string().optional().describe("Currency prefix symbol (defaults to '$')"),
  }),
  fn: ({ amount, symbol }) => formatCurrencyValue(amount, symbol ?? "$"),
});

export const PercentFn = defineFunction({
  name: "Percent",
  description: "Format a number as a percentage string.",
  params: z.object({
    value: z.number().describe("Numeric percentage value"),
    decimals: z.number().optional().describe("Decimal precision between 0 and 2"),
  }),
  fn: ({ value, decimals }) => {
    const precision =
      typeof decimals === "number" ? Math.max(0, Math.min(2, Math.round(decimals))) : 1;
    return `${(Number.isFinite(value) ? value : 0).toFixed(precision)}%`;
  },
});

export const ClampFn = defineFunction({
  name: "Clamp",
  description: "Clamp a number between min and max bounds.",
  params: z.object({
    value: z.number().describe("Input number"),
    min: z.number().describe("Lower bound"),
    max: z.number().describe("Upper bound"),
  }),
  fn: ({ value, min, max }) => Math.max(min, Math.min(max, Number.isFinite(value) ? value : min)),
});

export const FormatTimeFn = defineFunction({
  name: "FormatTime",
  description: "Format a duration in seconds as MM:SS.",
  params: z.object({
    seconds: z.number().describe("Duration in seconds"),
  }),
  fn: ({ seconds }) => formatDuration(seconds),
});

export const CopyTextAction = defineAction({
  name: "CopyText",
  description: "Copy text to the clipboard and display a short toast message.",
  params: z.object({
    text: z.string().describe("Plain text copied to clipboard"),
    toast: z.string().optional().describe("Confirmation toast label"),
  }),
});

export const PinDecisionAction = defineAction({
  name: "PinDecision",
  description: "Pin a decision snapshot to the active HUD session strip.",
  params: z.object({
    title: z.string().describe("Short title for the pinned decision"),
    summary: z.string().describe("One-line summary of the decision"),
  }),
});

export const CUE_FUNCTIONS = [CurrencyFn, PercentFn, ClampFn, FormatTimeFn];
export const CUE_ACTIONS = [CopyTextAction, PinDecisionAction];
