"use client";

import * as React from "react";
import { Slider as BaseSlider } from "@base-ui/react/slider";
import { cn } from "@/lib/utils";

export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onValueChange: (value: number) => void;
  className?: string;
  "aria-label"?: string;
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onValueChange,
  className,
  "aria-label": ariaLabel,
}: SliderProps) {
  return (
    <BaseSlider.Root
      value={value}
      min={min}
      max={max}
      step={step}
      onValueChange={(next) => {
        const num = Array.isArray(next) ? next[0] : next;
        if (typeof num === "number") onValueChange(num);
      }}
      className={cn("relative flex w-full touch-none select-none items-center py-2", className)}
    >
      <BaseSlider.Control className="flex w-full items-center cursor-pointer">
        <BaseSlider.Track className="relative h-[4px] w-full grow rounded-full bg-[oklch(1_0_0/0.12)]">
          <BaseSlider.Indicator className="h-full rounded-full bg-[var(--accent-solid)]" />
          <BaseSlider.Thumb
            aria-label={ariaLabel}
            className="block h-[14px] w-[14px] rounded-full bg-[var(--text-primary)] shadow-[0_1px_4px_oklch(0_0_0/0.6),0_0_0_1px_oklch(0_0_0/0.25)] outline-none transition-transform duration-150 ease-out hover:scale-110 focus-visible:ring-4 focus-visible:ring-[var(--accent-ring)]"
          />
        </BaseSlider.Track>
      </BaseSlider.Control>
    </BaseSlider.Root>
  );
}
