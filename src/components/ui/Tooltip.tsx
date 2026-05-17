"use client";

import { cn } from "@/lib/utils";

interface TooltipProps {
  label: string;
  description: string;
  children?: React.ReactNode;
  className?: string;
}

export function Tooltip({
  label,
  description,
  children,
  className,
}: TooltipProps) {
  return (
    <span
      className={cn("group/tip relative inline-flex cursor-help", className)}
    >
      {children ?? (
        <span className='border-b border-dotted border-muted-foreground/40'>
          {label}
        </span>
      )}
      <span
        role='tooltip'
        className='pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 w-52 -translate-x-1/2 rounded-lg border border-border bg-popover px-3 py-2 text-xs leading-relaxed text-popover-foreground opacity-0 shadow-md transition-opacity duration-150 group-hover/tip:opacity-100'
      >
        <span className='font-medium text-foreground'>{label}</span>
        <br />
        {description}
      </span>
    </span>
  );
}
