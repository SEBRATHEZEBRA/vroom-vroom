"use client";

import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Activity, Mountain, Timer, Gauge } from "lucide-react";

import { MetricCard } from "./MetricCard";
import { TrainingLoadChart } from "./TrainingLoadChart";
import { RecoveryIndicator } from "./RecoveryIndicator";
import { RecentSessions } from "./RecentSessions";
import { InsightsPanel } from "./InsightsPanel";
import { formatDistance, formatDuration, formatPace } from "@/lib/formatters";
import type { DashboardPayload } from "@/lib/dashboard";
import type { DetailedActivity } from "@/types/activity";

async function fetchDashboardData(): Promise<DashboardPayload> {
  const res = await fetch("/api/dashboard");
  if (!res.ok) throw new Error("Failed to fetch dashboard data");
  return res.json();
}

/** While the server syncs with Strava, re-check this often, at most this many times. */
const SYNC_POLL_MS = 3000;
const SYNC_POLL_LIMIT = 6;

export function Dashboard({
  initialData,
}: {
  initialData: DashboardPayload | null;
}) {
  const { data: dashData, isLoading: dashLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: fetchDashboardData,
    initialData: initialData ?? undefined,
    staleTime: 5 * 60 * 1000,
    // Pick up newly synced activities without a manual refresh
    refetchInterval: (query) =>
      query.state.data?.syncing &&
      query.state.dataUpdateCount <= SYNC_POLL_LIMIT
        ? SYNC_POLL_MS
        : false,
  });

  if (dashLoading) {
    return <DashboardSkeleton />;
  }

  if (!dashData) {
    return (
      <div className='flex items-center justify-center min-h-[60vh]'>
        <p className='text-muted-foreground'>Unable to load training data</p>
      </div>
    );
  }

  const { recentSessions, weekSummaries, trainingStatus, activities } = dashData;

  // Aggregate this week's stats from rawActivities
  const now = new Date();
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const mondayTs = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday,
    ),
  ).getTime();

  const thisWeekActivities = activities.filter(
    (a: { start_date: string }) => new Date(a.start_date).getTime() >= mondayTs,
  );

  const weekDistanceM = thisWeekActivities.reduce(
    (sum: number, a: { distance: number }) => sum + a.distance,
    0,
  );
  const weekElevation = thisWeekActivities.reduce(
    (sum: number, a: { total_elevation_gain: number }) =>
      sum + a.total_elevation_gain,
    0,
  );
  const weekDuration = thisWeekActivities.reduce(
    (sum: number, a: { moving_time: number }) => sum + a.moving_time,
    0,
  );
  const weekRunCount = thisWeekActivities.length;

  // Avg pace this week
  const avgPaceThisWeek =
    weekDistanceM > 0 ? weekDuration / (weekDistanceM / 1000) : 0;

  // Collect all insights from recent sessions
  const allInsights = recentSessions.flatMap((s) => s.insights);

  // Build DetailedActivity stubs from raw activities for the session list
  const activityDetails: DetailedActivity[] = activities.map(
    (a) => ({
      id: a.id,
      athlete_id: null,
      name: a.name,
      description: null,
      distance: a.distance,
      moving_time: a.moving_time,
      elapsed_time: a.elapsed_time,
      total_elevation_gain: a.total_elevation_gain,
      elev_high: a.elev_high ?? 0,
      elev_low: a.elev_low ?? 0,
      start_date: a.start_date,
      start_date_local: a.start_date_local,
      timezone: a.timezone ?? "",
      sport_type: a.sport_type,
      type: a.type,
      workout_type: null,
      average_speed: a.average_speed,
      max_speed: a.max_speed,
      has_heartrate: false,
      average_heartrate: null,
      max_heartrate: null,
      average_cadence: null,
      weighted_average_watts: null,
      calories: a.calories ?? 0,
      suffer_score: null,
      splits_metric: null,
      splits_standard: null,
      laps: null,
      pr_count: 0,
      achievement_count: 0,
      kudos_count: 0,
      average_temp: null,
    }),
  );

  return (
    <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6'>
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        <h1 className='text-3xl font-extrabold tracking-tight uppercase'>
          Session Intelligence
        </h1>
        <p className='text-xs font-mono text-muted-foreground mt-1 uppercase tracking-widest'>
          Your training at a glance
        </p>
      </motion.div>

      {/* Top metric cards */}
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        <MetricCard
          label='This Week'
          value={formatDistance(weekDistanceM)}
          subValue={`${weekRunCount} run${weekRunCount !== 1 ? "s" : ""}`}
          icon={<Activity className='h-5 w-5' />}
          delay={0.05}
        />
        <MetricCard
          label='Elevation'
          value={`${Math.round(weekElevation)}m`}
          subValue='total ascent'
          icon={<Mountain className='h-5 w-5' />}
          delay={0.1}
        />
        <MetricCard
          label='Time'
          value={formatDuration(weekDuration)}
          subValue='moving time'
          icon={<Timer className='h-5 w-5' />}
          delay={0.15}
        />
        <MetricCard
          label='Avg Pace'
          value={
            avgPaceThisWeek > 0 ? `${formatPace(avgPaceThisWeek)}/km` : "--"
          }
          subValue='this week'
          icon={<Gauge className='h-5 w-5' />}
          delay={0.2}
        />
      </div>

      {/* Main grid */}
      <div className='grid gap-6 lg:grid-cols-3'>
        {/* Left column — 2/3 width */}
        <div className='lg:col-span-2 space-y-6'>
          <TrainingLoadChart weekSummaries={weekSummaries} />
          <RecentSessions
            sessions={recentSessions}
            activities={activityDetails}
          />
        </div>

        {/* Right column — 1/3 width */}
        <div className='space-y-6'>
          <RecoveryIndicator status={trainingStatus} />
          <InsightsPanel insights={allInsights} />
        </div>
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className='mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6'>
      <div className='space-y-2'>
        <div className='h-7 w-48 rounded bg-muted animate-pulse' />
        <div className='h-4 w-36 rounded bg-muted/50 animate-pulse' />
      </div>
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className='h-24 rounded-lg border-2 border-border bg-card animate-pulse'
          />
        ))}
      </div>
      <div className='grid gap-6 lg:grid-cols-3'>
        <div className='lg:col-span-2 space-y-6'>
          <div className='h-80 rounded-lg border-2 border-border bg-card animate-pulse' />
          <div className='h-64 rounded-lg border-2 border-border bg-card animate-pulse' />
        </div>
        <div className='space-y-6'>
          <div className='h-72 rounded-lg border-2 border-border bg-card animate-pulse' />
          <div className='h-64 rounded-lg border-2 border-border bg-card animate-pulse' />
        </div>
      </div>
    </div>
  );
}
