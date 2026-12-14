"use client";

import * as React from "react";
import { z } from "zod/v4";
import {
  action,
  defineComponent,
  reactive,
  useFormName,
  useIsStreaming,
  useStateField,
  useTriggerAction,
} from "@openuidev/react-lang";
import { ArrowUpRight, Check, Clock, Copy, Pause, Pin, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Slider as UiSlider } from "@/components/ui/slider";
import { Switch as UiSwitch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExternalStore } from "@/lib/external-store";
import { formatDuration, formatMetricValue, playChime } from "./format";

interface CountdownSnapshot {
  remaining: number;
  running: boolean;
}

class CountdownController {
  readonly store: ExternalStore<CountdownSnapshot>;
  private intervalId: number | null = null;
  private initialSeconds: number;

  constructor(initialSeconds: number, autoStart: boolean) {
    this.initialSeconds = initialSeconds;
    this.store = new ExternalStore<CountdownSnapshot>(
      { remaining: initialSeconds, running: autoStart },
      {
        onAttach: () => {
          if (this.store.getSnapshot().running) this.startTicking();
        },
        onDetach: () => this.stopTicking(),
      }
    );
  }

  private startTicking(): void {
    if (this.intervalId !== null || typeof window === "undefined") return;
    this.intervalId = window.setInterval(() => {
      const current = this.store.getSnapshot();
      if (current.remaining <= 1) {
        this.stopTicking();
        playChime();
        this.store.setState({ remaining: 0, running: false });
      } else {
        this.store.setState({ remaining: current.remaining - 1, running: true });
      }
    }, 1000);
  }

  private stopTicking(): void {
    if (this.intervalId !== null && typeof window !== "undefined") {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  syncInitial(nextInitial: number): void {
    if (nextInitial === this.initialSeconds) return;
    this.initialSeconds = nextInitial;
    this.stopTicking();
    this.store.setState({ remaining: nextInitial, running: false });
  }

  toggle = (): void => {
    const current = this.store.getSnapshot();
    if (current.running) {
      this.stopTicking();
      this.store.setState({ ...current, running: false });
    } else {
      const nextRemaining = current.remaining <= 0 ? this.initialSeconds : current.remaining;
      this.store.setState({ remaining: nextRemaining, running: true });
      this.startTicking();
    }
  };

  reset = (): void => {
    this.stopTicking();
    this.store.setState({ remaining: this.initialSeconds, running: false });
  };
}

export const SliderComp = defineComponent({
  name: "Slider",
  description: "Two-way reactive slider bound to a numeric $variable.",
  props: z.object({
    label: z.string().describe("Control label"),
    value: reactive(z.number()).describe("Reactive numeric $variable binding"),
    min: z.number().describe("Minimum slider value"),
    max: z.number().describe("Maximum slider value"),
    step: z.number().optional().describe("Step increment (defaults to 1)"),
    unit: z.string().optional().describe("Unit suffix or '$' prefix"),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.value);
    const streaming = useIsStreaming();
    const numVal =
      typeof field.value === "number" && Number.isFinite(field.value) ? field.value : props.min;

    return (
      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[12px]">
          <span className="text-[var(--text-secondary)]">{props.label}</span>
          <span className="font-mono font-medium tabular text-[var(--text-primary)]">
            {formatMetricValue(numVal, props.unit)}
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

export const ToggleComp = defineComponent({
  name: "Toggle",
  description: "Two-way reactive boolean switch bound to a $variable.",
  props: z.object({
    label: z.string().describe("Switch title"),
    checked: reactive(z.boolean()).describe("Reactive boolean $variable binding"),
    description: z.string().optional().describe("Short helper text explaining effect"),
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

export const SelectComp = defineComponent({
  name: "Select",
  description: "Two-way reactive segmented selector bound to a string $variable.",
  props: z.object({
    label: z.string().describe("Selector label"),
    value: reactive(z.string()).describe("Reactive string $variable binding"),
    options: z.array(z.string()).describe("List of selectable option strings"),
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

export const CheckItemComp = defineComponent({
  name: "CheckItem",
  description: "Two-way reactive checklist row bound to a boolean $variable.",
  props: z.object({
    label: z.string().describe("Checklist item title"),
    checked: reactive(z.boolean()).describe("Reactive boolean $variable binding"),
    meta: z.string().optional().describe("Right-aligned effort or dollar metadata"),
  }),
  component: ({ props }) => {
    const field = useStateField(props.label, props.checked);
    const streaming = useIsStreaming();
    const isChecked = Boolean(field.value);

    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={isChecked}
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

export const TimerComp = defineComponent({
  name: "Timer",
  description: "Interactive countdown timer with Web Audio completion chime.",
  props: z.object({
    label: z.string().describe("Timer caption"),
    seconds: z.number().describe("Initial countdown length in seconds"),
    autoStart: z.boolean().optional().describe("Start ticking immediately when true"),
  }),
  component: ({ props }) => {
    const initial = Math.max(5, Math.round(Number(props.seconds) || 60));
    const entryRef = React.useRef<{ initial: number; ctrl: CountdownController } | null>(null);
    if (!entryRef.current || entryRef.current.initial !== initial) {
      entryRef.current?.ctrl.reset();
      entryRef.current = {
        initial,
        ctrl: new CountdownController(initial, Boolean(props.autoStart)),
      };
    }
    const controller = entryRef.current.ctrl;
    const serverSnapshot = React.useMemo(() => ({ remaining: initial, running: false }), [initial]);

    const { remaining, running } = React.useSyncExternalStore(
      controller.store.subscribe,
      controller.store.getSnapshot,
      () => serverSnapshot
    );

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
            {formatDuration(remaining)}
          </span>
          <Button variant="secondary" size="xs" onClick={controller.toggle}>
            {running ? <Pause className="h-3 w-3" strokeWidth={1.75} /> : <Play className="h-3 w-3" strokeWidth={1.75} />}
            {running ? "Pause" : "Start"}
          </Button>
          <Button variant="ghost" size="icon" onClick={controller.reset} aria-label="Reset timer">
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.65} />
          </Button>
        </div>
      </div>
    );
  },
});

export const ActionButtonComp = defineComponent({
  name: "ActionButton",
  description:
    "Action button (@Set, @Reset, @ToAssistant, CopyText, PinDecision). Use 'primary' on at most one button per view.",
  props: z.object({
    label: z.string().describe("Button label"),
    action: action().describe("OpenUI action to trigger on click"),
    variant: z.string().optional().describe("Visual variant: 'primary', 'secondary', or 'ghost'"),
  }),
  component: ({ props }) => {
    const triggerAction = useTriggerAction();
    const formName = useFormName();
    const streaming = useIsStreaming();
    const variant =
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
        variant={variant}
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

export const CONTROL_COMPONENTS = [
  SliderComp,
  ToggleComp,
  SelectComp,
  CheckItemComp,
  TimerComp,
  ActionButtonComp,
];
