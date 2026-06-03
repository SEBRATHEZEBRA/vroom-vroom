"use client";

import { motion } from "framer-motion";
import { Lightbulb, TrendingUp, AlertTriangle, Trophy } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import type { TrainingInsight } from "@/types/analysis";
import { cn } from "@/lib/utils";

interface InsightsPanelProps {
  insights: TrainingInsight[];
}

const INSIGHT_ICON = {
  positive: TrendingUp,
  neutral: Lightbulb,
  warning: AlertTriangle,
  achievement: Trophy,
} as const;

const INSIGHT_STYLE = {
  positive: "border-emerald-700/30 bg-emerald-600/10",
  neutral: "border-border bg-muted/30",
  warning: "border-amber-700/30 bg-amber-600/10",
  achievement: "border-sky-700/30 bg-sky-600/10",
} as const;

const ICON_STYLE = {
  positive: "text-emerald-700",
  neutral: "text-muted-foreground",
  warning: "text-amber-700",
  achievement: "text-sky-700",
} as const;

export function InsightsPanel({ insights }: InsightsPanelProps) {
  // Take the most recent / interesting insights (max 6)
  const displayInsights = insights.slice(0, 6);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.25 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Coach Insights</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='space-y-2'>
            {displayInsights.map((insight, i) => {
              const Icon = INSIGHT_ICON[insight.type];
              return (
                <motion.div
                  key={insight.id}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.3, delay: 0.06 * i }}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3",
                    INSIGHT_STYLE[insight.type],
                  )}
                >
                  <Icon
                    className={cn(
                      "h-4 w-4 mt-0.5 shrink-0",
                      ICON_STYLE[insight.type],
                    )}
                  />
                  <div className='min-w-0'>
                    <p className='text-sm font-medium leading-snug'>
                      {insight.message}
                    </p>
                    {insight.detail && (
                      <p className='mt-0.5 text-xs text-muted-foreground leading-relaxed'>
                        {insight.detail}
                      </p>
                    )}
                  </div>
                </motion.div>
              );
            })}
            {displayInsights.length === 0 && (
              <p className='text-sm text-muted-foreground text-center py-6'>
                Complete a run to see coaching insights
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
