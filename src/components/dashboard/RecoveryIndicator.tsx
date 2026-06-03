"use client";

import { motion } from "framer-motion";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { TrainingStatus } from "@/types/analysis";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/Tooltip";

interface RecoveryIndicatorProps {
  status: TrainingStatus;
}

const STATUS_CONFIG = {
  fresh: {
    label: "Fresh",
    color: "text-emerald-700",
    bg: "bg-emerald-600",
    ring: "ring-emerald-600/30",
  },
  optimal: {
    label: "Optimal",
    color: "text-sky-700",
    bg: "bg-sky-600",
    ring: "ring-sky-600/30",
  },
  fatigued: {
    label: "Fatigued",
    color: "text-amber-700",
    bg: "bg-amber-600",
    ring: "ring-amber-600/30",
  },
  overreaching: {
    label: "Overreaching",
    color: "text-rose-700",
    bg: "bg-rose-600",
    ring: "ring-rose-600/30",
  },
} as const;

export function RecoveryIndicator({ status }: RecoveryIndicatorProps) {
  const config = STATUS_CONFIG[status.fatigueLevel];
  const raceReadinessAngle = (status.raceReadiness / 100) * 180;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.3 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Training Status</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='flex flex-col items-center gap-4'>
            {/* Radial gauge */}
            <div className='relative h-32 w-32'>
              <svg viewBox='0 0 120 70' className='w-full h-full'>
                {/* Background arc */}
                <path
                  d='M 10 65 A 50 50 0 0 1 110 65'
                  fill='none'
                  stroke='hsl(var(--muted))'
                  strokeWidth='8'
                  strokeLinecap='round'
                />
                {/* Active arc */}
                <motion.path
                  d='M 10 65 A 50 50 0 0 1 110 65'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='8'
                  strokeLinecap='round'
                  className={config.color}
                  strokeOpacity={0.9}
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: raceReadinessAngle / 180 }}
                  transition={{ duration: 1.2, delay: 0.5, ease: "easeOut" }}
                />
              </svg>
              <div className='absolute inset-0 flex flex-col items-center justify-end pb-1'>
                <span className='text-2xl font-bold'>
                  {status.raceReadiness}
                </span>
                <Tooltip
                  label='Readiness'
                  description='Overall race-readiness score (0–100) combining fitness level and current freshness.'
                  className='text-[10px] text-muted-foreground uppercase tracking-wider'
                />
              </div>
            </div>

            {/* Status label */}
            <div
              className={cn(
                "inline-flex items-center gap-2 rounded-full px-3 py-1 ring-1",
                config.ring,
              )}
            >
              <div className={cn("h-2 w-2 rounded-full", config.bg)} />
              <span className={cn("text-sm font-medium", config.color)}>
                {config.label}
              </span>
            </div>

            {/* Metrics row */}
            <div className='grid grid-cols-3 gap-4 w-full mt-2'>
              <div className='text-center'>
                <p className='text-lg font-semibold'>
                  {status.acuteLoad.toFixed(0)}
                </p>
                <p className='text-[10px] text-muted-foreground uppercase tracking-wider'>
                  <Tooltip
                    label='Fatigue'
                    description='Short-term training stress from the past ~7 days. Higher = more accumulated fatigue.'
                  />
                </p>
              </div>
              <div className='text-center'>
                <p className='text-lg font-semibold'>
                  {status.chronicLoad.toFixed(0)}
                </p>
                <p className='text-[10px] text-muted-foreground uppercase tracking-wider'>
                  <Tooltip
                    label='Fitness'
                    description='Long-term training load built over ~6 weeks. Higher = greater aerobic fitness.'
                  />
                </p>
              </div>
              <div className='text-center'>
                <p
                  className={cn(
                    "text-lg font-semibold",
                    status.trainingStressBalance > 0
                      ? "text-emerald-700"
                      : "text-amber-700",
                  )}
                >
                  {status.trainingStressBalance > 0 ? "+" : ""}
                  {status.trainingStressBalance.toFixed(0)}
                </p>
                <p className='text-[10px] text-muted-foreground uppercase tracking-wider'>
                  <Tooltip
                    label='Form'
                    description='Balance between fitness and fatigue. Positive = fresh and race-ready; negative = carrying fatigue.'
                  />
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
