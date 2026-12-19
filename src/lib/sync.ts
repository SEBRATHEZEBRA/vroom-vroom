import { Prisma, type Activity } from "@prisma/client";
import { prisma, isDbAvailable, markDbFailed } from "@/lib/db";
import { describeError } from "@/lib/errors";
import { fetchDetailedActivity } from "@/lib/strava/fetchDetailedActivity";
import { StravaApiError } from "@/lib/strava/client";
import {
  fetchActivitiesBetween,
  daysAgo,
  RUN_SPORT_TYPES,
  type AthleteActivity,
} from "@/lib/fetchAthleteActivities";
import { analyzeSession } from "@/lib/intelligence";
import type { DetailedActivity } from "@/types/activity";
import type { SessionAnalysis } from "@/types/analysis";
import type { StravaSession } from "@/lib/session";

// ---------------------------------------------------------------------------
// Activity store. The database is the source of truth; Strava is synced into
// it at most every SYNC_INTERVAL_MS per user, and only for a recent window.
//
// When the database is unreachable (or the user has no DB row yet) every
// function falls back to calling Strava directly, without persisting.
// ---------------------------------------------------------------------------

/** Bump when the intelligence engine changes, to recompute cached analyses. */
export const ANALYSIS_VERSION = 1;

const SYNC_INTERVAL_MS = 5 * 60 * 1000;
/** Each sync re-reads this many days so recent edits and deletions show up. */
const RECENT_WINDOW_DAYS = 28;
/** History loaded on a user's first sync. */
const BACKFILL_DAYS = 365;
/** Runs in this many days before an activity form its analysis context. */
const CONTEXT_WINDOW_DAYS = 28;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Summary fields whose change on Strava invalidates the stored detail and analysis. */
const ANALYSIS_INPUT_FIELDS = [
  "name",
  "sportType",
  "distance",
  "movingTime",
  "elapsedTime",
  "totalElevationGain",
] as const;

/**
 * The DB can be used for this session. A purely numeric userId is a Strava
 * id, issued when the DB was down at sign-in: that user has no row yet.
 */
function canUseDb(userId: string): boolean {
  return isDbAvailable() && !/^\d+$/.test(userId);
}

function isRun(sportType: string): boolean {
  return RUN_SPORT_TYPES.includes(sportType);
}

function byStartDesc(a: AthleteActivity, b: AthleteActivity): number {
  return b.start_date.localeCompare(a.start_date);
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

// Concurrent requests for the same user on this instance share one sync.
const inflightSyncs = new Map<string, Promise<void>>();

/**
 * Bring the user's stored activities up to date with Strava, unless that
 * happened within the last SYNC_INTERVAL_MS. A Strava failure is logged and
 * the stored data is served as-is; a DB failure is thrown.
 */
async function ensureSynced(session: StravaSession): Promise<void> {
  const existing = inflightSyncs.get(session.userId);
  if (existing) return existing;

  const promise = runSync(session).finally(() =>
    inflightSyncs.delete(session.userId),
  );
  inflightSyncs.set(session.userId, promise);
  return promise;
}

async function runSync({ userId, accessToken }: StravaSession): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { lastSyncedAt: true, historySyncedAt: true },
  });
  if (!user) return;

  const now = new Date();
  if (
    user.lastSyncedAt &&
    now.getTime() - user.lastSyncedAt.getTime() < SYNC_INTERVAL_MS
  ) {
    return;
  }

  // First sync loads a year of history. Later syncs re-read the recent
  // window, reaching back to the previous sync if that was longer ago.
  const backfillStart = daysAgo(BACKFILL_DAYS);
  let windowStart = backfillStart;
  if (user.historySyncedAt && user.lastSyncedAt) {
    const sinceLastSync = new Date(user.lastSyncedAt.getTime() - DAY_MS);
    const recentStart = daysAgo(RECENT_WINDOW_DAYS);
    windowStart = sinceLastSync < recentStart ? sinceLastSync : recentStart;
    if (windowStart < backfillStart) windowStart = backfillStart;
  }

  let fetched: { activities: AthleteActivity[]; truncated: boolean };
  try {
    fetched = await fetchActivitiesBetween(accessToken, windowStart, now);
  } catch (err) {
    if (err instanceof StravaApiError) {
      console.warn("Strava sync failed, serving stored activities:", describeError(err));
      return;
    }
    throw err;
  }

  await reconcileWindow(userId, fetched.activities, windowStart, now, {
    // A truncated list is incomplete, so absence from it proves nothing.
    deleteMissing: !fetched.truncated,
  });

  await prisma.user.update({
    where: { id: userId },
    data: { lastSyncedAt: now, historySyncedAt: user.historySyncedAt ?? now },
  });
}

/**
 * Make the user's stored activities in [windowStart, windowEnd] match what
 * Strava returned: insert new ones, update changed ones, delete removed ones.
 */
async function reconcileWindow(
  userId: string,
  activities: AthleteActivity[],
  windowStart: Date,
  windowEnd: Date,
  { deleteMissing }: { deleteMissing: boolean },
): Promise<void> {
  const stored = await prisma.activity.findMany({
    where: { userId, startDate: { gte: windowStart, lte: windowEnd } },
    select: {
      id: true,
      stravaId: true,
      name: true,
      sportType: true,
      distance: true,
      movingTime: true,
      elapsedTime: true,
      totalElevationGain: true,
      kudosCount: true,
      commentCount: true,
    },
  });
  const storedByStravaId = new Map(stored.map((s) => [s.stravaId, s]));

  const toCreate: Prisma.ActivityCreateManyInput[] = [];
  const updates: Prisma.PrismaPromise<unknown>[] = [];

  for (const a of activities) {
    const fields = summaryFields(a);
    const row = storedByStravaId.get(BigInt(a.id));

    if (!row) {
      toCreate.push({ stravaId: BigInt(a.id), userId, ...fields });
      continue;
    }

    const inputsChanged = ANALYSIS_INPUT_FIELDS.some(
      (f) => row[f] !== fields[f],
    );
    if (inputsChanged) {
      // Edited on Strava (renamed, cropped, sport changed): the stored detail
      // and analysis no longer match, so drop them to be rebuilt on demand.
      updates.push(
        prisma.activity.update({
          where: { id: row.id },
          data: { ...fields, detailed: Prisma.DbNull, detailedFetchedAt: null },
        }),
        prisma.sessionAnalysis.deleteMany({ where: { activityId: row.id } }),
      );
    } else if (
      row.kudosCount !== fields.kudosCount ||
      row.commentCount !== fields.commentCount
    ) {
      updates.push(
        prisma.activity.update({
          where: { id: row.id },
          data: {
            kudosCount: fields.kudosCount,
            commentCount: fields.commentCount,
          },
        }),
      );
    }
  }

  const fetchedIds = new Set(activities.map((a) => BigInt(a.id)));
  const removedIds = deleteMissing
    ? stored.filter((s) => !fetchedIds.has(s.stravaId)).map((s) => s.id)
    : [];

  await prisma.$transaction([
    ...(toCreate.length
      ? [prisma.activity.createMany({ data: toCreate, skipDuplicates: true })]
      : []),
    ...updates,
    ...(removedIds.length
      ? [prisma.activity.deleteMany({ where: { id: { in: removedIds } } })]
      : []),
  ]);
}

function summaryFields(a: AthleteActivity) {
  return {
    name: a.name,
    sportType: a.sport_type,
    type: a.type,
    distance: a.distance,
    movingTime: a.moving_time,
    elapsedTime: a.elapsed_time,
    totalElevationGain: a.total_elevation_gain,
    elevHigh: a.elev_high,
    elevLow: a.elev_low,
    averageSpeed: a.average_speed,
    maxSpeed: a.max_speed,
    calories: a.calories,
    kudosCount: a.kudos_count,
    commentCount: a.comment_count,
    athleteCount: a.athlete_count,
    startDate: new Date(a.start_date),
    startDateLocal: new Date(a.start_date_local),
    timezone: a.timezone,
  };
}

// ---------------------------------------------------------------------------
// Activity lists
// ---------------------------------------------------------------------------

/**
 * The user's activities that started on or after `since`, newest first.
 * Served from the DB after a sync; from Strava directly if the DB is down.
 */
export async function loadActivities(
  session: StravaSession,
  since: Date,
): Promise<AthleteActivity[]> {
  if (canUseDb(session.userId)) {
    try {
      await ensureSynced(session);
      const rows = await prisma.activity.findMany({
        where: { userId: session.userId, startDate: { gte: since } },
        orderBy: { startDate: "desc" },
      });
      return rows.map(rowToSummary);
    } catch (err) {
      markDbFailed();
      console.warn("DB unavailable, reading activities from Strava:", describeError(err));
    }
  }

  const { activities } = await fetchActivitiesBetween(
    session.accessToken,
    since,
    new Date(),
  );
  return activities.sort(byStartDesc);
}

function rowToSummary(row: Activity): AthleteActivity {
  return {
    id: Number(row.stravaId),
    name: row.name,
    distance: row.distance,
    moving_time: row.movingTime,
    elapsed_time: row.elapsedTime,
    total_elevation_gain: row.totalElevationGain,
    elev_high: row.elevHigh,
    elev_low: row.elevLow,
    start_date: row.startDate.toISOString(),
    start_date_local: row.startDateLocal.toISOString(),
    timezone: row.timezone,
    sport_type: row.sportType,
    type: row.type,
    kudos_count: row.kudosCount,
    comment_count: row.commentCount,
    athlete_count: row.athleteCount,
    average_speed: row.averageSpeed,
    max_speed: row.maxSpeed,
    calories: row.calories,
  };
}

// ---------------------------------------------------------------------------
// Analyses
// ---------------------------------------------------------------------------

interface UserPrefs {
  thresholdPace: number | null;
  maxHeartRate: number | null;
  restingHR: number | null;
  sex: string | null;
}

/** Identifies the engine version and settings an analysis was computed with. */
function inputsKeyFor(prefs: UserPrefs | null): string {
  return [
    ANALYSIS_VERSION,
    prefs?.thresholdPace ?? "",
    prefs?.maxHeartRate ?? "",
    prefs?.restingHR ?? "",
    prefs?.sex ?? "",
  ].join(":");
}

interface ContextRun {
  startDate: Date;
  averageSpeed: number;
  movingTime: number;
}

/**
 * Analyze with the runs from the CONTEXT_WINDOW_DAYS up to the activity's
 * start, so the result depends only on the activity, never on which page
 * asked for it first.
 */
function analyze(
  detailed: DetailedActivity,
  prefs: UserPrefs | null,
  runs: ContextRun[],
): SessionAnalysis {
  const start = new Date(detailed.start_date).getTime();
  const recentActivities = runs
    .filter((r) => {
      const t = r.startDate.getTime();
      return t <= start && t >= start - CONTEXT_WINDOW_DAYS * DAY_MS;
    })
    .map(({ averageSpeed, movingTime }) => ({ averageSpeed, movingTime }));

  return analyzeSession(detailed, {
    thresholdPaceSecsPerKm: prefs?.thresholdPace ?? undefined,
    maxHeartRate: prefs?.maxHeartRate ?? undefined,
    restingHeartRate: prefs?.restingHR ?? undefined,
    sex: (prefs?.sex as "M" | "F") ?? null,
    recentActivities,
  });
}

async function loadPrefs(userId: string): Promise<UserPrefs | null> {
  return prisma.user.findUnique({
    where: { id: userId },
    select: { thresholdPace: true, maxHeartRate: true, restingHR: true, sex: true },
  });
}

/** The user's runs that can serve as context for activities in [from, to]. */
async function loadContextRuns(
  userId: string,
  from: Date,
  to: Date,
): Promise<ContextRun[]> {
  return prisma.activity.findMany({
    where: {
      userId,
      sportType: { in: RUN_SPORT_TYPES },
      startDate: { gte: new Date(from.getTime() - CONTEXT_WINDOW_DAYS * DAY_MS), lte: to },
    },
    select: { startDate: true, averageSpeed: true, movingTime: true },
  });
}

type RowWithAnalysis = Prisma.ActivityGetPayload<{ include: { analysis: true } }>;

/** The stored analysis, if it was computed with the current inputs. */
function freshAnalysis(row: RowWithAnalysis, inputsKey: string): SessionAnalysis | null {
  const a = row.analysis;
  if (!a?.result || a.inputsKey !== inputsKey) return null;
  return a.result as unknown as SessionAnalysis;
}

/**
 * Analyses for the given activities, keyed by Strava id. Cached analyses are
 * served from the DB; the rest are computed from the stored detail, fetching
 * it from Strava only when it was never stored. An activity whose detail
 * cannot be fetched is left out.
 */
export async function loadAnalyses(
  session: StravaSession,
  activities: AthleteActivity[],
): Promise<Map<number, SessionAnalysis>> {
  if (activities.length === 0) return new Map();

  if (canUseDb(session.userId)) {
    try {
      return await loadAnalysesFromDb(session, activities);
    } catch (err) {
      markDbFailed();
      console.warn("DB unavailable, analyzing without cache:", describeError(err));
    }
  }

  // Fallback: fetch and analyze everything, persisting nothing.
  const contextRuns = activities
    .filter((a) => isRun(a.sport_type))
    .map((a) => ({
      startDate: new Date(a.start_date),
      averageSpeed: a.average_speed,
      movingTime: a.moving_time,
    }));
  const results = new Map<number, SessionAnalysis>();
  await Promise.all(
    activities.map(async (a) => {
      const detailed = await fetchDetailedActivity(session.accessToken, a.id).catch(
        () => null, // already logged; skip this activity
      );
      if (detailed) results.set(a.id, analyze(detailed, null, contextRuns));
    }),
  );
  return results;
}

async function loadAnalysesFromDb(
  { userId, accessToken }: StravaSession,
  activities: AthleteActivity[],
): Promise<Map<number, SessionAnalysis>> {
  const [rows, prefs] = await Promise.all([
    prisma.activity.findMany({
      where: { userId, stravaId: { in: activities.map((a) => BigInt(a.id)) } },
      include: { analysis: true },
    }),
    loadPrefs(userId),
  ]);
  const inputsKey = inputsKeyFor(prefs);

  const results = new Map<number, SessionAnalysis>();
  const stale: RowWithAnalysis[] = [];
  for (const row of rows) {
    const cached = freshAnalysis(row, inputsKey);
    if (cached) results.set(Number(row.stravaId), cached);
    else stale.push(row);
  }
  if (stale.length === 0) return results;

  const starts = stale.map((r) => r.startDate.getTime());
  const contextRuns = await loadContextRuns(
    userId,
    new Date(Math.min(...starts)),
    new Date(Math.max(...starts)),
  );

  await Promise.all(
    stale.map(async (row) => {
      let detailed = row.detailed as unknown as DetailedActivity | null;
      if (!detailed) {
        detailed = await fetchDetailedActivity(accessToken, Number(row.stravaId)).catch(
          () => null, // already logged; skip this activity
        );
        if (!detailed) return;
      }
      const analysis = analyze(detailed, prefs, contextRuns);
      await persist(row.id, userId, detailed, !row.detailed, analysis, inputsKey);
      results.set(Number(row.stravaId), analysis);
    }),
  );
  return results;
}

/**
 * One activity's detail and analysis, or null if Strava has no such
 * activity. Throws StravaApiError if Strava is needed and unavailable.
 */
export async function loadActivityAnalysis(
  session: StravaSession,
  stravaId: number,
): Promise<{
  activity: DetailedActivity;
  analysis: SessionAnalysis;
  fromCache: boolean;
} | null> {
  if (canUseDb(session.userId)) {
    let result;
    try {
      result = await loadActivityAnalysisFromDb(session, stravaId);
    } catch (err) {
      if (err instanceof StravaApiError) throw err;
      markDbFailed();
      console.warn("DB unavailable, analyzing without cache:", describeError(err));
    }
    if (result !== undefined) return result;
  }

  const detailed = await fetchDetailedActivity(session.accessToken, stravaId);
  if (!detailed) return null;
  return { activity: detailed, analysis: analyze(detailed, null, []), fromCache: false };
}

async function loadActivityAnalysisFromDb(
  { userId, accessToken }: StravaSession,
  stravaId: number,
) {
  const [row, prefs] = await Promise.all([
    prisma.activity.findFirst({
      where: { userId, stravaId: BigInt(stravaId) },
      include: { analysis: true },
    }),
    loadPrefs(userId),
  ]);
  const inputsKey = inputsKeyFor(prefs);

  const stored = row?.detailed as unknown as DetailedActivity | null | undefined;
  const cached = row && freshAnalysis(row, inputsKey);
  if (stored && cached) return { activity: stored, analysis: cached, fromCache: true };

  const detailed = stored ?? (await fetchDetailedActivity(accessToken, stravaId));
  if (!detailed) return null;

  const start = new Date(detailed.start_date);
  const contextRuns = await loadContextRuns(userId, start, start);
  const analysis = analyze(detailed, prefs, contextRuns);

  let activityId = row?.id;
  if (!activityId) {
    // Not synced yet (e.g. older than the backfill). Store it only if it is
    // this user's own activity, never someone else's that Strava let us read.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { stravaId: true },
    });
    if (user && detailed.athlete_id === user.stravaId) {
      const created = await prisma.activity.upsert({
        where: { stravaId: BigInt(stravaId) },
        update: {},
        create: { stravaId: BigInt(stravaId), userId, ...summaryFields(detailToSummary(detailed)) },
        select: { id: true, userId: true },
      });
      if (created.userId === userId) activityId = created.id;
    }
  }
  if (activityId) {
    await persist(activityId, userId, detailed, !stored, analysis, inputsKey);
  }

  return { activity: detailed, analysis, fromCache: false };
}

function detailToSummary(d: DetailedActivity): AthleteActivity {
  return {
    id: d.id,
    name: d.name,
    distance: d.distance,
    moving_time: d.moving_time,
    elapsed_time: d.elapsed_time,
    total_elevation_gain: d.total_elevation_gain,
    elev_high: d.elev_high,
    elev_low: d.elev_low,
    start_date: d.start_date,
    start_date_local: d.start_date_local,
    timezone: d.timezone,
    sport_type: d.sport_type,
    type: d.type,
    kudos_count: d.kudos_count,
    comment_count: 0,
    athlete_count: 1,
    average_speed: d.average_speed,
    max_speed: d.max_speed,
    calories: d.calories,
  };
}

/** Store an analysis, plus the activity detail when it was freshly fetched. */
async function persist(
  activityId: string,
  userId: string,
  detailed: DetailedActivity,
  detailIsNew: boolean,
  analysis: SessionAnalysis,
  inputsKey: string,
): Promise<void> {
  const data = {
    ...sessionAnalysisToDbData(analysis),
    result: analysis as unknown as Prisma.InputJsonValue,
    inputsKey,
    analyzedAt: new Date(),
  };
  await prisma.$transaction([
    ...(detailIsNew
      ? [
          prisma.activity.update({
            where: { id: activityId },
            data: { ...detailFields(detailed), detailedFetchedAt: new Date() },
          }),
        ]
      : []),
    prisma.sessionAnalysis.upsert({
      where: { activityId },
      update: data,
      create: { activityId, userId, ...data },
    }),
  ]);
}

function detailFields(d: DetailedActivity) {
  return {
    detailed: d as unknown as Prisma.InputJsonValue,
    description: d.description,
    stravaWorkoutType: d.workout_type,
    averageHeartrate: d.average_heartrate,
    maxHeartrate: d.max_heartrate,
    averageCadence: d.average_cadence,
    weightedAverageWatts: d.weighted_average_watts,
    sufferScore: d.suffer_score,
    calories: d.calories,
    prCount: d.pr_count ?? 0,
    achievementCount: d.achievement_count ?? 0,
    splitsMetric: d.splits_metric
      ? (d.splits_metric as unknown as Prisma.InputJsonValue)
      : Prisma.DbNull,
    laps: d.laps ? (d.laps as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
  };
}

/** Queryable columns; the full result is stored separately as JSON. */
function sessionAnalysisToDbData(a: SessionAnalysis) {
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
