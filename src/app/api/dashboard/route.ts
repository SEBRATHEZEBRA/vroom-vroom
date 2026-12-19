import { NextResponse } from "next/server";
import { getStravaSession } from "@/lib/session";
import { fetchActivities } from "@/lib/fetchAthleteActivities";
import { computeTrainingStatus } from "@/lib/intelligence";
import {
  syncActivities,
  getCachedAnalyses,
  analyzeAndPersist,
} from "@/lib/sync";
import type { SessionAnalysis, WeekSummary } from "@/types/analysis";

// ---------------------------------------------------------------------------
// Dashboard API — aggregates recent activity data with intelligence analysis
// Returns: recent session analyses, weekly summaries, training status
//
// Flow:
//   1. Fetch recent activities from Strava (summary data)
//   2. Sync them to DB (upsert — no duplicates)
//   3. For running activities: check DB for cached analyses
//   4. Only fetch detailed data + analyze for uncached activities
//   5. Return everything
// ---------------------------------------------------------------------------

export async function GET() {
  try {
    const session = await getStravaSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { userId, accessToken } = session;
    // 1. Fetch recent activities from Strava (last 4 weeks)
    const activities = await fetchActivities(accessToken, "monthly");

    // 3. Filter to running activities (needed before cache check)
    const runActivities = activities.filter((a) =>
      ["Run", "TrailRun", "VirtualRun"].includes(a.sport_type),
    );

    const recentRuns = runActivities.slice(0, 10);
    const stravaIds = recentRuns.map((r) => r.id);

    // 2+4. Sync to DB and check cache in parallel — they are independent
    const [{ cached, uncachedStravaIds }] = await Promise.all([
      getCachedAnalyses(userId, stravaIds),
      syncActivities(userId, activities),
    ]);
    // 5. Analyze only uncached activities (the expensive part) — run in parallel
    const recentContext = runActivities.map((a) => ({
      averageSpeed: a.average_speed,
      movingTime: a.moving_time,
    }));

    // A Strava failure on one activity skips it rather than failing the
    // whole dashboard (fetchDetailedActivity already logged the error).
    await Promise.all(
      uncachedStravaIds.map(async (stravaId) => {
        try {
          const result = await analyzeAndPersist(
            session,
            stravaId,
            recentContext,
          );
          if (result) cached.set(stravaId, result.analysis);
        } catch {
          // skipped
        }
      }),
    );

    // 6. Collect analyses in order
    const analyses: SessionAnalysis[] = [];
    for (const run of recentRuns) {
      const analysis = cached.get(run.id);
      if (analysis) analyses.push(analysis);
    }

    // Build weekly summaries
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
    console.error("Error building dashboard data:", error);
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
