"use client";

import * as React from "react";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { cn } from "@/lib/utils";

export const Tabs = BaseTabs.Root;

export function TabsList({
  className,
  children,
  ...props
}: React.ComponentProps<typeof BaseTabs.List>) {
  return (
    <BaseTabs.List
      className={cn(
        "relative inline-flex items-center rounded-[10px] bg-[oklch(1_0_0/0.05)] p-[3px] text-[var(--text-secondary)]",
        className
      )}
      {...props}
    >
      {children}
      <BaseTabs.Indicator className="pointer-events-none absolute left-0 top-[3px] bottom-[3px] z-0 rounded-[7px] bg-[oklch(1_0_0/0.12)] shadow-[0_1px_2px_oklch(0_0_0/0.35)] transition-all duration-200 ease-out [transform:translateX(var(--active-tab-left))] [width:var(--active-tab-width)]" />
    </BaseTabs.List>
  );
}

export function TabsTrigger({
  className,
  ...props
}: React.ComponentProps<typeof BaseTabs.Tab>) {
  return (
    <BaseTabs.Tab
      className={cn(
        "relative z-10 inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-2.5 py-1 text-[12px] font-medium text-[var(--text-secondary)] transition-colors outline-none select-none cursor-pointer data-[selected]:text-[var(--text-primary)] hover:text-[var(--text-primary)] focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]",
        className
      )}
      {...props}
    />
  );
}
