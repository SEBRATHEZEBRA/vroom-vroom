"use client";

import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  subValue?: string;
  icon?: React.ReactNode;
  trend?: "up" | "down" | "neutral";
  delay?: number;
  className?: string;
}

export function MetricCard({
  label,
  value,
  subValue,
  icon,
  trend,
  delay = 0,
  className,
}: MetricCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay, ease: "easeOut" }}
    >
      <Card className={cn("p-5", className)}>
        <div className='flex items-start justify-between'>
          <div className='space-y-1'>
            <p className='text-[10px] font-bold uppercase tracking-widest text-muted-foreground'>
              {label}
            </p>
            <div className='flex items-baseline gap-2'>
              <p className='text-2xl font-mono font-bold tracking-tight'>
                {value}
              </p>
              {trend && (
                <span
                  className={cn(
                    "text-xs font-bold",
                    trend === "up" && "text-emerald-700",
                    trend === "down" && "text-rose-700",
                    trend === "neutral" && "text-muted-foreground",
                  )}
                >
                  {trend === "up" ? "+" : trend === "down" ? "-" : ""}
                </span>
              )}
            </div>
            {subValue && (
              <p className='text-[10px] font-mono text-muted-foreground uppercase tracking-wide'>
                {subValue}
              </p>
            )}
          </div>
          {icon && <div className='text-primary/60'>{icon}</div>}
        </div>
      </Card>
    </motion.div>
  );
}
