"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-[background-color,color,transform,opacity] duration-150 ease-out outline-none select-none cursor-pointer [-webkit-tap-highlight-color:transparent] disabled:pointer-events-none disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] active:scale-[0.96] disabled:active:scale-100",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--accent-solid)] text-white hover:bg-[var(--accent-hover)] shadow-[inset_0_1px_0_oklch(1_0_0/0.22)]",
        secondary:
          "bg-[var(--bg-active)] text-[var(--text-primary)] hover:bg-[oklch(1_0_0/0.14)]",
        outline:
          "border border-[var(--border-control)] bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-hover)]",
        ghost:
          "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]",
        destructive:
          "bg-[var(--status-negative)] text-white hover:opacity-90",
      },
      size: {
        xs: "h-7 rounded-[8px] px-2.5 text-[12px]",
        sm: "h-8 rounded-[8px] px-3 text-[12.5px]",
        md: "h-9 rounded-[10px] px-3.5 text-[13px]",
        icon: "h-7 w-7 rounded-[8px] p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "xs",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
