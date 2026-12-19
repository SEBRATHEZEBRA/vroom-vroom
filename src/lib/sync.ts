import { prisma, isDbAvailable, markDbFailed } from "@/lib/db";
import { fetchDetailedActivity } from "@/lib/strava/fetchDetailedActivity";
import { analyzeSession } from "@/lib/intelligence";
import type { DetailedActivity } from "@/types/activity";
import type { SessionAnalysis } from "@/types/analysis";
import type { AthleteActivity } from "@/lib/fetchAthleteActivities";
import type { StravaSession } from "@/lib/session";
import { Prisma } from "@prisma/client";

// ---------------------------------------------------------------------------
// Sync Strava activities → DB and cache SessionAnalysis results
// ---------------------------------------------------------------------------

const syncTtlMs = 5 * 60 * 1000;
const lastSyncedAt = new Map<string, number>();

function markSynced(userId: string) {
  const now = Date.now();
  // Drop expired entries so the map only holds recently active users
  for (const [id, at] of lastSyncedAt) {
    if (now - at >= syncTtlMs) lastSyncedAt.delete(id);
  }
  lastSyncedAt.set(userId, now);
}

/**
 * Upsert activities from Strava into the database for a given user.
 * Skips the DB write if the same user was synced within the last 5 minutes.
 */
export async function syncActivities(
  userId: string,
  stravaActivities: AthleteActivity[],
): Promise<void> {
  if (!isDbAvailable()) return;
  const last = lastSyncedAt.get(userId) ?? 0;
  if (Date.now() - last < syncTtlMs) return;
  try {
    await prisma.activity.createMany({
      data: stravaActivities.map((a) => ({
        stravaId: BigInt(a.id),
        userId,
        name: a.name,
        description: null,
        sportType: a.sport_type,
        type: a.sport_type,
        distance: a.distance,
        movingTime: a.moving_time,
        elapsedTime: a.elapsed_time,
        totalElevationGain: a.total_elevation_gain,
        elevHigh: a.elev_high ?? null,
        elevLow: a.elev_low ?? null,
        averageSpeed: a.average_speed,
        maxSpeed: a.max_speed,
        calories: a.calories ?? null,
        kudosCount: a.kudos_count ?? 0,
        startDate: new Date(a.start_date),
        startDateLocal: new Date(a.start_date_local),
        timezone: a.timezone ?? null,
      })),
      skipDuplicates: true,
    });
    markSynced(userId);
  } catch (err) {
    markDbFailed();
    console.warn("DB unavailable — activity sync skipped:", err);
  }
}

/**
 * For a list of Strava activity IDs, return the user's cached analyses from DB.
 * Only activities owned by `userId` are matched, so one user can never read
 * another user's analysis. Activities without an analysis are returned as
 * needing computation.
 */
export async function getCachedAnalyses(
  userId: string,
  stravaIds: number[],
): Promise<{
  cached: Map<number, SessionAnalysis>;
  uncachedStravaIds: number[];
}> {
  if (!isDbAvailable()) {
    return { cached: new Map(), uncachedStravaIds: stravaIds };
  }
  try {
    const dbActivities = await prisma.activity.findMany({
      where: {
        userId,
        stravaId: { in: stravaIds.map((id) => BigInt(id)) },
      },
      include: { analysis: true },
    });

    const cached = new Map<number, SessionAnalysis>();
    const uncachedStravaIds: number[] = [];

    for (const dbActivity of dbActivities) {
      if (dbActivity.analysis) {
        cached.set(
          Number(dbActivity.stravaId),
          dbAnalysisToSessionAnalysis(
            dbActivity.analysis,
            Number(dbActivity.stravaId),
          ),
        );
      } else {
        uncachedStravaIds.push(Number(dbActivity.stravaId));
      }
    }

    // Also include IDs not in DB at all
    for (const sid of stravaIds) {
      if (!dbActivities.some((a) => Number(a.stravaId) === sid)) {
        uncachedStravaIds.push(sid);
      }
    }

    return { cached, uncachedStravaIds };
  } catch (err) {
    console.warn(
      "DB unavailable — returning empty cache, all activities will be re-analyzed:",
      err,
    );
    return { cached: new Map(), uncachedStravaIds: stravaIds };
  }
}

/**
 * Analyze an activity via Strava detail fetch + intelligence engine,
 * then persist the result to the DB. Returns null if Strava has no such
 * activity; throws if Strava is unavailable.
 */
export async function analyzeAndPersist(
  { userId, accessToken }: StravaSession,
  stravaId: number,
  recentActivities: { averageSpeed: number; movingTime: number }[],
): Promise<{ analysis: SessionAnalysis; detailed: DetailedActivity } | null> {
  const detailed = await fetchDetailedActivity(accessToken, stravaId);
  if (!detailed) return null;

  // Get user prefs from DB — non-fatal if DB is unreachable
  let user = null;
  if (isDbAvailable()) {
    try {
      user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          thresholdPace: true,
          maxHeartRate: true,
          restingHR: true,
          sex: true,
        },
      });
    } catch (err) {
      markDbFailed();
      console.warn("DB unavailable — using default analysis context:", err);
    }
  }

  const analysis = analyzeSession(detailed, {
    thresholdPaceSecsPerKm: user?.thresholdPace ?? undefined,
    maxHeartRate: user?.maxHeartRate ?? undefined,
    restingHeartRate: user?.restingHR ?? undefined,
    sex: (user?.sex as "M" | "F") ?? null,
    recentActivities,
  });

  // Persist to DB — non-fatal if DB is unreachable
  if (!isDbAvailable()) return { analysis, detailed };
  try {
    // Only write to the activity if it belongs to this user
    const dbActivity = await prisma.activity.findFirst({
      where: { stravaId: BigInt(stravaId), userId },
      select: { id: true },
    });

    if (dbActivity) {
      await prisma.activity.update({
        where: { id: dbActivity.id },
        data: {
          splitsMetric: detailed.splits_metric
            ? JSON.parse(JSON.stringify(detailed.splits_metric))
            : undefined,
          laps: detailed.laps
            ? JSON.parse(JSON.stringify(detailed.laps))
            : undefined,
          averageHeartrate: detailed.average_heartrate,
          maxHeartrate: detailed.max_heartrate,
          averageCadence: detailed.average_cadence,
          weightedAverageWatts: detailed.weighted_average_watts,
          sufferScore: detailed.suffer_score,
          prCount: detailed.pr_count ?? 0,
          achievementCount: detailed.achievement_count ?? 0,
          description: detailed.description,
          stravaWorkoutType: detailed.workout_type,
        },
      });

      const dbData = sessionAnalysisToDbData(analysis);
      await prisma.sessionAnalysis.upsert({
        where: { activityId: dbActivity.id },
        update: dbData,
        create: { activityId: dbActivity.id, userId, ...dbData },
      });
    }
  } catch (err) {
    markDbFailed();
    console.warn("DB unavailable — analysis computed but not persisted:", err);
  }

  return { analysis, detailed };
}

// ---------------------------------------------------------------------------
// Mapping helpers
// ---------------------------------------------------------------------------

interface DbSessionAnalysis {
  workoutType: string;
  workoutTypeConfidence: number;
  averagePace: number;
  fastestSplitPace: number | null;
  slowestSplitPace: number | null;
  paceCV: number;
  negativeSplitRatio: number | null;
  fadePercentage: number | null;
  gradeAdjustedPace: number | null;
  averageHR: number | null;
  maxHR: number | null;
  hrZoneDistribution: Prisma.InputJsonValue | Prisma.NullTypes.JsonNull;
  hrDrift: number | null;
  intensityFactor: number | null;
  totalAscent: number;
  totalDescent: number;
  vertPerHour: number;
  climbingPace: number | null;
  descendingPace: number | null;
  terrainDifficultyScore: number;
  isTrailRun: boolean;
  climbingEfficiency: number | null;
  descentEfficiency: number | null;
  elevationGainPerKm: number | null;
  trainingLoad: number;
  recoveryImpact: number;
  fatigueContribution: number;
  sessionQuality: number;
  trimp: number;
  estimatedTSS: number;
  insights: Prisma.InputJsonValue;
}

function sessionAnalysisToDbData(a: SessionAnalysis): DbSessionAnalysis {
  return {
    workoutType: a.workoutType,
    workoutTypeConfidence: a.workoutTypeConfidence,
    averagePace: a.pace.averagePaceSecsPerKm,
    fastestSplitPace: a.pace.fastestSplitPace,
    slowestSplitPace: a.pace.slowestSplitPace,
    paceCV: a.pace.paceCV,
    negativeSplitRatio: a.pace.negativeSplitRatio,
    fadePercentage: a.pace.fadePercentage,
    gradeAdjustedPace: a.pace.gradeAdjustedPace,
    averageHR: a.heartRate?.averageHR ?? null,
    maxHR: a.heartRate?.maxHR ?? null,
    hrZoneDistribution: a.heartRate?.hrZoneDistribution ?? Prisma.JsonNull,
    hrDrift: a.heartRate?.hrDrift ?? null,
    intensityFactor: a.heartRate?.intensityFactor ?? null,
    totalAscent: a.elevation.totalAscent,
    totalDescent: a.elevation.totalDescent,
    vertPerHour: a.elevation.vertPerHour,
    climbingPace: a.elevation.climbingPaceSecsPerKm,
    descendingPace: a.elevation.descendingPaceSecsPerKm,
    terrainDifficultyScore: a.elevation.terrainDifficultyScore,
    isTrailRun: a.trail?.isTrailRun ?? false,
    climbingEfficiency: a.trail?.climbingEfficiency ?? null,
    descentEfficiency: a.trail?.descentEfficiency ?? null,
    elevationGainPerKm: a.trail?.elevationGainPerKm ?? null,
    trainingLoad: a.scores.trainingLoad,
    recoveryImpact: a.scores.recoveryImpact,
    fatigueContribution: a.scores.fatigueContribution,
    sessionQuality: a.scores.sessionQuality,
    trimp: a.load.trimp,
    estimatedTSS: a.load.estimatedTSS,
    insights: a.insights as unknown as Prisma.InputJsonValue,
  };
}

function dbAnalysisToSessionAnalysis(
  db: {
    workoutType: string;
    workoutTypeConfidence: number;
    averagePace: number;
    fastestSplitPace: number | null;
    slowestSplitPace: number | null;
    paceCV: number;
    negativeSplitRatio: number | null;
    fadePercentage: number | null;
    gradeAdjustedPace: number | null;
    averageHR: number | null;
    maxHR: number | null;
    hrZoneDistribution: unknown;
    hrDrift: number | null;
    intensityFactor: number | null;
    totalAscent: number;
    totalDescent: number;
    vertPerHour: number;
    climbingPace: number | null;
    descendingPace: number | null;
    terrainDifficultyScore: number;
    isTrailRun: boolean;
    climbingEfficiency: number | null;
    descentEfficiency: number | null;
    elevationGainPerKm: number | null;
    trainingLoad: number;
    recoveryImpact: number;
    fatigueContribution: number;
    sessionQuality: number;
    trimp: number;
    estimatedTSS: number;
    insights: unknown;
    analyzedAt: Date;
  },
  stravaId: number,
): SessionAnalysis {
  return {
    activityId: stravaId,
    workoutType: db.workoutType as SessionAnalysis["workoutType"],
    workoutTypeConfidence: db.workoutTypeConfidence,
    pace: {
      averagePaceSecsPerKm: db.averagePace,
      fastestSplitPace: db.fastestSplitPace ?? 0,
      slowestSplitPace: db.slowestSplitPace ?? 0,
      paceCV: db.paceCV,
      negativeSplitRatio: db.negativeSplitRatio ?? 1,
      fadePercentage: db.fadePercentage ?? 0,
      gradeAdjustedPace: db.gradeAdjustedPace,
    },
    heartRate:
      db.averageHR != null
        ? {
            averageHR: db.averageHR,
            maxHR: db.maxHR ?? 0,
            hrZoneDistribution: (db.hrZoneDistribution as number[]) ?? [
              0, 0, 0, 0, 0,
            ],
            hrDrift: db.hrDrift ?? 0,
            estimatedHRMax: db.maxHR ?? 190,
            intensityFactor: db.intensityFactor ?? 0,
          }
        : null,
    elevation: {
      totalAscent: db.totalAscent,
      totalDescent: db.totalDescent,
      elevationRange: db.totalAscent,
      vertPerHour: db.vertPerHour,
      climbingPaceSecsPerKm: db.climbingPace,
      descendingPaceSecsPerKm: db.descendingPace,
      averageGrade: 0,
      terrainDifficultyScore: db.terrainDifficultyScore,
    },
    trail: db.isTrailRun
      ? {
          isTrailRun: true,
          verticalAscent: db.totalAscent,
          verticalDescent: db.totalDescent,
          climbingEfficiency: db.climbingEfficiency ?? 0,
          descentEfficiency: db.descentEfficiency ?? 0,
          gradeAdjustedPace: db.gradeAdjustedPace ?? db.averagePace,
          terrainScore: db.terrainDifficultyScore,
          elevationGainPerKm: db.elevationGainPerKm ?? 0,
        }
      : null,
    load: {
      trimp: db.trimp,
      estimatedTSS: db.estimatedTSS,
      intensityFactor: db.intensityFactor ?? 0,
      durationScore: 0,
    },
    scores: {
      trainingLoad: db.trainingLoad,
      recoveryImpact: db.recoveryImpact,
      fatigueContribution: db.fatigueContribution,
      sessionQuality: db.sessionQuality,
    },
    insights: (db.insights as SessionAnalysis["insights"]) ?? [],
    analyzedAt: db.analyzedAt.toISOString(),
  };
}
