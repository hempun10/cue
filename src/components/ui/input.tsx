"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type = "text", ...props }, ref) => {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        "flex h-10 w-full rounded-xl border border-black/[0.1] bg-[#F5F5F7] px-3.5 py-2 text-[13px] text-[#1D1D1F] placeholder:text-[#86868B] outline-none transition-all focus:border-[#0071E3] focus:bg-white focus:ring-4 focus:ring-[#0071E3]/10 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
});
Input.displayName = "Input";
