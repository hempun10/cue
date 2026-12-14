"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "border-white/[0.1] bg-white/[0.06] text-[#E5E5EA]",
        amber: "border-[#F5A524]/30 bg-[#F5A524]/12 text-[#FBBF24]",
        red: "border-[#E53935]/35 bg-[#E53935]/14 text-[#FF6B6B]",
        green: "border-emerald-500/30 bg-emerald-500/12 text-emerald-300",
        blue: "border-sky-400/30 bg-sky-400/12 text-sky-300",
        mono: "border-white/[0.12] bg-[#0B0B0D] text-[#D4D4D8] font-mono tabular-nums",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
