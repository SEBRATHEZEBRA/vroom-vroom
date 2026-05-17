"use client";

import { motion } from "framer-motion";
import { Mountain, Timer, TrendingUp, Heart, Zap } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { WorkoutBadge } from "./WorkoutBadge";
import type { SessionAnalysis } from "@/types/analysis";
import type { DetailedActivity } from "@/types/activity";
import { formatPace, formatDuration, formatDistance } from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/components/ui/Tooltip";

interface RecentSessionsProps {
  sessions: SessionAnalysis[];
  activities: DetailedActivity[];
}

export function RecentSessions({ sessions, activities }: RecentSessionsProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.15 }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Recent Sessions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className='space-y-3'>
            {sessions.map((session, i) => {
              const activity = activities.find(
                (a) => a.id === session.activityId,
              );
              if (!activity) return null;

              return (
                <SessionRow
                  key={session.activityId}
                  session={session}
                  activity={activity}
                  index={i}
                />
              );
            })}
            {sessions.length === 0 && (
              <p className='text-sm text-muted-foreground text-center py-8'>
                No recent sessions to display
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function SessionRow({
  session,
  activity,
  index,
}: {
  session: SessionAnalysis;
  activity: DetailedActivity;
  index: number;
}) {
  const date = new Date(activity.start_date_local);
  const dayStr = date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });

  const topInsight = session.insights[0];

  return (
    <motion.div
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: 0.1 * index }}
      className='group relative flex items-start gap-4 rounded-lg border border-transparent p-3 transition-colors hover:border-border hover:bg-muted/30'
    >
      {/* Date column */}
      <div className='flex flex-col items-center min-w-[48px] pt-0.5'>
        <span className='text-xs text-muted-foreground'>
          {dayStr.split(",")[0]?.trim()}
        </span>
        <span className='text-lg font-bold leading-tight'>
          {date.getDate()}
        </span>
        <span className='text-[10px] text-muted-foreground uppercase'>
          {date.toLocaleDateString("en-GB", { month: "short" })}
        </span>
      </div>

      {/* Content */}
      <div className='flex-1 min-w-0'>
        <div className='flex items-center gap-2 mb-1'>
          <span className='text-sm font-medium truncate'>{activity.name}</span>
          <WorkoutBadge type={session.workoutType} />
        </div>

        {/* Metrics row */}
        <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground'>
          <span className='flex items-center gap-1'>
            <TrendingUp className='h-3 w-3' />
            {formatDistance(activity.distance)}
          </span>
          <span className='flex items-center gap-1'>
            <Timer className='h-3 w-3' />
            {formatDuration(activity.moving_time)}
          </span>
          <span className='flex items-center gap-1'>
            <Zap className='h-3 w-3' />
            {formatPace(session.pace.averagePaceSecsPerKm)}/km
          </span>
          {activity.total_elevation_gain > 50 && (
            <span className='flex items-center gap-1'>
              <Mountain className='h-3 w-3' />
              {Math.round(activity.total_elevation_gain)}m
            </span>
          )}
          {activity.average_heartrate && (
            <span className='flex items-center gap-1'>
              <Heart className='h-3 w-3' />
              {Math.round(activity.average_heartrate)} bpm
            </span>
          )}
        </div>

        {/* Insight */}
        {topInsight && (
          <p
            className={cn(
              "mt-1.5 text-xs leading-relaxed",
              topInsight.type === "positive" && "text-emerald-400/80",
              topInsight.type === "warning" && "text-amber-400/80",
              topInsight.type === "achievement" && "text-sky-400/80",
              topInsight.type === "neutral" && "text-muted-foreground",
            )}
          >
            {topInsight.message}
          </p>
        )}
      </div>

      {/* Scores */}
      <div className='flex flex-col items-end gap-1 min-w-[60px]'>
        <div className='flex items-center gap-1'>
          <span className='text-xs text-muted-foreground'>
            <Tooltip
              label='Load'
              description='Combined training stress of this session from intensity and duration (TRIMP + TSS).'
            />
          </span>
          <span className='text-sm font-semibold'>
            {session.scores.trainingLoad}
          </span>
        </div>
        <div className='flex items-center gap-1'>
          <span className='text-xs text-muted-foreground'>
            <Tooltip
              label='Quality'
              description='How well-executed the session was — pacing consistency, appropriate effort, and negative splits.'
            />
          </span>
          <span
            className={cn(
              "text-sm font-semibold",
              session.scores.sessionQuality >= 80 && "text-emerald-400",
              session.scores.sessionQuality >= 60 &&
                session.scores.sessionQuality < 80 &&
                "text-sky-400",
              session.scores.sessionQuality < 60 && "text-amber-400",
            )}
          >
            {session.scores.sessionQuality}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
