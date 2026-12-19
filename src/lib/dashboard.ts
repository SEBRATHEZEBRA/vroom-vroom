import { periodStart, RUN_SPORT_TYPES, type AthleteActivity } from "@/lib/fetchAthleteActivities";
import { computeTrainingStatus } from "@/lib/intelligence";
import { loadActivities } from "@/lib/sync";
import type { StravaSession } from "@/lib/session";
import type { DashboardData, SessionAnalysis, WeekSummary } from "@/types/analysis";

// ---------------------------------------------------------------------------
// Dashboard data — shared by the server-rendered page and /api/dashboard.
// Returns recent session analyses, weekly summaries, training status, and
// the last 4 weeks of activities (for this week's totals), all from one load.
// ---------------------------------------------------------------------------

const RECENT_RUNS = 10;

export interface DashboardPayload extends DashboardData {
  /** The last 4 weeks of activities, newest first. */
  activities: AthleteActivity[];
  /** A Strava sync is under way: refetch shortly for newer data. */
  syncing: boolean;
}

export async function getDashboardData(
  session: StravaSession,
): Promise<DashboardPayload> {
  const { activities, analyses: analysisById, syncing } = await loadActivities(
    session,
    periodStart("monthly"),
    { analyzeRecentRuns: RECENT_RUNS },
  );

  const runActivities = activities.filter((a) =>
    RUN_SPORT_TYPES.includes(a.sport_type),
  );
  const recentRuns = runActivities.slice(0, RECENT_RUNS);

  // A run whose detail couldn't be fetched from Strava is left out rather
  // than failing the whole dashboard.
  const recentSessions: SessionAnalysis[] = [];
  for (const run of recentRuns) {
    const analysis = analysisById.get(run.id);
    if (analysis) recentSessions.push(analysis);
  }

  // Compute training status from daily loads
  const dailyLoads = recentSessions.map((a) => {
    const activity = runActivities.find((r) => r.id === a.activityId);
    return {
      date: activity?.start_date ?? new Date().toISOString(),
      load: a.scores.trainingLoad,
    };
  });

  return {
    recentSessions,
    weekSummaries: buildWeekSummaries(activities),
    trainingStatus: computeTrainingStatus(dailyLoads),
    activities,
    syncing,
  };
}

function buildWeekSummaries(
  activities: {
    distance: number;
    total_elevation_gain: number;
    moving_time: number;
    start_date: string;
  }[],
): WeekSummary[] {
  const weekMap = new Map<string, WeekSummary>();

  // Pre-fill the last 4 weeks so empty weeks still appear on the chart
  const now = new Date();
  const todayDaysSinceMonday = (now.getUTCDay() + 6) % 7;
  const thisMonday = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - todayDaysSinceMonday,
    ),
  );

  for (let i = 3; i >= 0; i--) {
    const monday = new Date(thisMonday);
    monday.setUTCDate(thisMonday.getUTCDate() - i * 7);
    const weekKey = monday.toISOString().split("T")[0];
    weekMap.set(weekKey, {
      weekStart: weekKey,
      totalDistanceKm: 0,
      totalElevationGain: 0,
      totalDurationMinutes: 0,
      activityCount: 0,
      averageTrainingLoad: 0,
    });
  }

  for (const activity of activities) {
    const date = new Date(activity.start_date);
    const daysSinceMonday = (date.getUTCDay() + 6) % 7;
    const monday = new Date(date);
    monday.setUTCDate(date.getUTCDate() - daysSinceMonday);
    const weekKey = monday.toISOString().split("T")[0];

    const existing = weekMap.get(weekKey) ?? {
      weekStart: weekKey,
      totalDistanceKm: 0,
      totalElevationGain: 0,
      totalDurationMinutes: 0,
      activityCount: 0,
      averageTrainingLoad: 0,
    };

    existing.totalDistanceKm += activity.distance / 1000;
    existing.totalElevationGain += activity.total_elevation_gain;
    existing.totalDurationMinutes += activity.moving_time / 60;
    existing.activityCount += 1;

    weekMap.set(weekKey, existing);
  }

  return Array.from(weekMap.values()).sort((a, b) =>
    a.weekStart.localeCompare(b.weekStart),
  );
}
