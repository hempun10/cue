"use client";

import * as React from "react";
import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

export interface SimpleSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  className,
  "aria-label": ariaLabel,
}: SimpleSelectProps) {
  const current = options.find((o) => o.value === value);

  return (
    <BaseSelect.Root
      value={value}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange(next);
      }}
    >
      <BaseSelect.Trigger
        aria-label={ariaLabel}
        className={cn(
          "inline-flex h-8 items-center justify-between gap-2 rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 text-[12px] font-medium text-[#1D1D1F] transition-colors hover:bg-[#ECECF0] outline-none cursor-pointer focus-visible:ring-2 focus-visible:ring-[#0071E3]/30",
          className
        )}
      >
        <span className="truncate">{current?.label ?? placeholder}</span>
        <BaseSelect.Icon className="text-[#86868B]">
          <ChevronDown className="h-3.5 w-3.5" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner sideOffset={6} align="end" className="z-[60]">
          <BaseSelect.Popup className="min-w-[180px] rounded-2xl border border-black/[0.08] bg-white p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.12)] outline-none">
            <BaseSelect.List className="space-y-0.5">
              {options.map((opt) => (
                <BaseSelect.Item
                  key={opt.value}
                  value={opt.value}
                  className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-[12px] text-[#1D1D1F] outline-none select-none cursor-pointer data-[highlighted]:bg-[#F5F5F7]"
                >
                  <div className="min-w-0">
                    <BaseSelect.ItemText className="block truncate font-medium">
                      {opt.label}
                    </BaseSelect.ItemText>
                    {opt.hint && (
                      <span className="block text-[10.5px] text-[#86868B]">
                        {opt.hint}
                      </span>
                    )}
                  </div>
                  <BaseSelect.ItemIndicator className="text-[#0071E3]">
                    <Check className="h-3.5 w-3.5" />
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
