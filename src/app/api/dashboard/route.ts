import { NextResponse } from "next/server";
import { getStravaSession } from "@/lib/session";
import { periodStart, RUN_SPORT_TYPES } from "@/lib/fetchAthleteActivities";
import { computeTrainingStatus } from "@/lib/intelligence";
import { loadActivities, loadAnalyses } from "@/lib/sync";
import { stravaErrorResponse } from "@/lib/strava/errorResponse";
import { describeError } from "@/lib/errors";
import type { SessionAnalysis, WeekSummary } from "@/types/analysis";

// ---------------------------------------------------------------------------
// Dashboard API — aggregates recent activity data with intelligence analysis
// Returns: recent session analyses, weekly summaries, training status
//
// Flow:
//   1. Load the last 4 weeks of activities from the DB (synced from Strava
//      at most every few minutes)
//   2. Load analyses for the 10 most recent runs: cached ones come from the
//      DB, the rest are computed and stored
// ---------------------------------------------------------------------------

export async function GET() {
  try {
    const session = await getStravaSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Newest first
    const activities = await loadActivities(session, periodStart("monthly"));
    const runActivities = activities.filter((a) =>
      RUN_SPORT_TYPES.includes(a.sport_type),
    );
    const recentRuns = runActivities.slice(0, 10);

    // An activity whose detail can't be fetched from Strava is left out
    // rather than failing the whole dashboard.
    const analysisById = await loadAnalyses(session, recentRuns);

    const analyses: SessionAnalysis[] = [];
    for (const run of recentRuns) {
      const analysis = analysisById.get(run.id);
      if (analysis) analyses.push(analysis);
    }

    const weekSummaries = buildWeekSummaries(activities);

    // Compute training status from daily loads
    const dailyLoads = analyses.map((a) => {
      const activity = runActivities.find((r) => r.id === a.activityId);
      return {
        date: activity?.start_date ?? new Date().toISOString(),
        load: a.scores.trainingLoad,
      };
    });

    const trainingStatus = computeTrainingStatus(dailyLoads);

    return NextResponse.json({
      recentSessions: analyses,
      weekSummaries,
      trainingStatus,
    });
  } catch (error) {
    const stravaResponse = stravaErrorResponse(error);
    if (stravaResponse) return stravaResponse;
    console.error("Error building dashboard data:", describeError(error));
    return NextResponse.json(
      { error: "Error building dashboard data" },
      { status: 500 },
    );
  }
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
