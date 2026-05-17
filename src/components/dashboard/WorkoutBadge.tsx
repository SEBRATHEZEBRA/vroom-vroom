"use client";

import type { WorkoutType } from "@/types/activity";
import { WORKOUT_TYPE_META } from "@/types/activity";
import { cn } from "@/lib/utils";

interface WorkoutBadgeProps {
  type: WorkoutType;
  className?: string;
}

export function WorkoutBadge({ type, className }: WorkoutBadgeProps) {
  const meta = WORKOUT_TYPE_META[type];

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        className
      )}
      style={{
        backgroundColor: `${meta.color}18`,
        color: meta.color,
        border: `1px solid ${meta.color}30`,
      }}
    >
      {meta.label}
    </span>
  );
}
