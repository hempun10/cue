"use client";

import * as React from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
  "aria-label"?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  className,
  "aria-label": ariaLabel,
}: SwitchProps) {
  return (
    <BaseSwitch.Root
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex h-[20px] w-[34px] shrink-0 cursor-pointer items-center rounded-full bg-[oklch(1_0_0/0.14)] p-[2px] transition-colors duration-150 ease-out outline-none data-[checked]:bg-[var(--accent-solid)] focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]",
        className
      )}
    >
      <BaseSwitch.Thumb className="block h-[16px] w-[16px] rounded-full bg-white shadow-xs transition-transform duration-150 ease-out data-[checked]:translate-x-[14px]" />
    </BaseSwitch.Root>
  );
}
