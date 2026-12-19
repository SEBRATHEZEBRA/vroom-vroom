import { after } from "next/server";
import { Prisma } from "@prisma/client";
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
// Reads never wait for a sync except the user's very first one: later syncs
// run after the response is sent, and the response says one is under way.
//
// When the database is unreachable (or the user has no DB row yet) every
// function falls back to calling Strava directly, without persisting.
// ---------------------------------------------------------------------------

/** Bump when the intelligence engine changes, to recompute cached analyses. */
export const ANALYSIS_VERSION = 1;

const SYNC_INTERVAL_MS = 5 * 60 * 1000;
/**
 * How long a started sync holds the lock. It also spaces out retries after
 * a failed sync, since a failure leaves the lock to expire on its own.
 */
const SYNC_LOCK_MS = 60 * 1000;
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
// User state: sync bookkeeping and analysis settings, read in one query
// ---------------------------------------------------------------------------

const USER_STATE_SELECT = {
  stravaId: true,
  lastSyncedAt: true,
  historySyncedAt: true,
  syncStartedAt: true,
  thresholdPace: true,
  maxHeartRate: true,
  restingHR: true,
  sex: true,
} satisfies Prisma.UserSelect;

type UserState = Prisma.UserGetPayload<{ select: typeof USER_STATE_SELECT }>;

function loadUserState(userId: string): Promise<UserState | null> {
  return prisma.user.findUnique({ where: { id: userId }, select: USER_STATE_SELECT });
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

/**
 * Start a sync if the user's data is due for one. The first sync runs inline,
 * since until it finishes there is nothing to show; later ones run after the
 * response. Returns whether a sync is still under way when this returns.
 */
async function scheduleSync(
  session: StravaSession,
  user: UserState,
): Promise<{ syncing: boolean; ranInline: boolean }> {
  const now = Date.now();
  if (user.syncStartedAt && now - user.syncStartedAt.getTime() < SYNC_LOCK_MS) {
    return { syncing: true, ranInline: false };
  }
  if (user.lastSyncedAt && now - user.lastSyncedAt.getTime() < SYNC_INTERVAL_MS) {
    return { syncing: false, ranInline: false };
  }

  if (!user.historySyncedAt) {
    const outcome = await runSync(session, user);
    return { syncing: outcome === "busy", ranInline: outcome === "done" };
  }

  after(async () => {
    try {
      await runSync(session, user);
    } catch (err) {
      markDbFailed();
      console.warn("Background sync failed:", describeError(err));
    }
  });
  return { syncing: true, ranInline: false };
}

/**
 * Sync the user's activities from Strava. Returns "busy" if another request
 * already holds the sync lock, "failed" if Strava couldn't be reached (the
 * lock is then left to expire, delaying the retry), and "done" otherwise.
 * Throws on DB failure.
 */
async function runSync(
  { userId, accessToken }: StravaSession,
  user: UserState,
): Promise<"done" | "busy" | "failed"> {
  const now = new Date();

  // Take the lock, unless another request holds it or has just synced.
  // Atomic, so two server instances never sync the same user at once.
  const { count } = await prisma.user.updateMany({
    where: {
      id: userId,
      AND: [
        {
          OR: [
            { syncStartedAt: null },
            { syncStartedAt: { lt: new Date(now.getTime() - SYNC_LOCK_MS) } },
          ],
        },
        {
          OR: [
            { lastSyncedAt: null },
            { lastSyncedAt: { lt: new Date(now.getTime() - SYNC_INTERVAL_MS) } },
          ],
        },
      ],
    },
    data: { syncStartedAt: now },
  });
  if (count === 0) return "busy";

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

  // The Strava list and the stored rows are independent: fetch both at once.
  const [fetched, stored] = await Promise.all([
    fetchActivitiesBetween(accessToken, windowStart, now).catch((err) => {
      if (err instanceof StravaApiError) return err;
      throw err;
    }),
    loadStoredWindow(userId, windowStart, now),
  ]);
  if (fetched instanceof StravaApiError) {
    console.warn("Strava sync failed, serving stored activities:", describeError(fetched));
    return "failed";
  }

  await reconcileWindow(userId, fetched.activities, stored, {
    // A truncated list is incomplete, so absence from it proves nothing.
    deleteMissing: !fetched.truncated,
    // Saved in the same transaction, which also releases the lock.
    userUpdate: {
      lastSyncedAt: now,
      historySyncedAt: user.historySyncedAt ?? now,
      syncStartedAt: null,
    },
  });
  return "done";
}

function loadStoredWindow(userId: string, windowStart: Date, windowEnd: Date) {
  return prisma.activity.findMany({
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
}

type StoredWindowRow = Awaited<ReturnType<typeof loadStoredWindow>>[number];

/**
 * Make the user's stored activities in the synced window match what Strava
 * returned: insert new ones, update changed ones, delete removed ones. All
 * writes go in one transaction with a fixed number of statements, however
 * many activities changed.
 */
async function reconcileWindow(
  userId: string,
  activities: AthleteActivity[],
  stored: StoredWindowRow[],
  {
    deleteMissing,
    userUpdate,
  }: { deleteMissing: boolean; userUpdate: Prisma.UserUpdateInput },
): Promise<void> {
  const storedByStravaId = new Map(stored.map((s) => [s.stravaId, s]));

  const toCreate: Prisma.ActivityCreateManyInput[] = [];
  const edited: { id: string; fields: ReturnType<typeof summaryFields> }[] = [];
  const counts: { id: string; kudos: number; comments: number }[] = [];

  for (const a of activities) {
    const fields = summaryFields(a);
    const row = storedByStravaId.get(BigInt(a.id));

    if (!row) {
      toCreate.push({ stravaId: BigInt(a.id), userId, ...fields });
    } else if (ANALYSIS_INPUT_FIELDS.some((f) => row[f] !== fields[f])) {
      edited.push({ id: row.id, fields });
    } else if (
      row.kudosCount !== fields.kudosCount ||
      row.commentCount !== fields.commentCount
    ) {
      counts.push({ id: row.id, kudos: fields.kudosCount, comments: fields.commentCount });
    }
  }

  const fetchedIds = new Set(activities.map((a) => BigInt(a.id)));
  const removedIds = deleteMissing
    ? stored.filter((s) => !fetchedIds.has(s.stravaId)).map((s) => s.id)
    : [];

  const writes: Prisma.PrismaPromise<unknown>[] = [];
  if (toCreate.length) {
    writes.push(prisma.activity.createMany({ data: toCreate, skipDuplicates: true }));
  }
  if (edited.length) {
    // Edited on Strava (renamed, cropped, sport changed): the stored detail
    // and analysis no longer match, so drop them to be rebuilt on demand.
    // Edits are rare, so these stay one update per activity.
    for (const { id, fields } of edited) {
      writes.push(
        prisma.activity.update({
          where: { id },
          data: { ...fields, detailed: Prisma.DbNull, detailedFetchedAt: null },
        }),
      );
    }
    writes.push(
      prisma.sessionAnalysis.deleteMany({
        where: { activityId: { in: edited.map((e) => e.id) } },
      }),
    );
  }
  if (counts.length) {
    // Kudos and comment counts change often: one statement for all of them.
    const values = Prisma.join(
      counts.map((c) => Prisma.sql`(${c.id}, ${c.kudos}::int, ${c.comments}::int)`),
    );
    writes.push(prisma.$executeRaw`
      UPDATE "activities" AS a
      SET "kudosCount" = v.kudos, "commentCount" = v.comments, "updatedAt" = NOW()
      FROM (VALUES ${values}) AS v(id, kudos, comments)
      WHERE a.id = v.id
    `);
  }
  if (removedIds.length) {
    writes.push(prisma.activity.deleteMany({ where: { id: { in: removedIds } } }));
  }
  writes.push(prisma.user.update({ where: { id: userId }, data: userUpdate }));

  await prisma.$transaction(writes);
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
// Reads
// ---------------------------------------------------------------------------

/** Only the columns a summary needs, never the large JSON detail. */
const SUMMARY_SELECT = {
  stravaId: true,
  name: true,
  distance: true,
  movingTime: true,
  elapsedTime: true,
  totalElevationGain: true,
  elevHigh: true,
  elevLow: true,
  startDate: true,
  startDateLocal: true,
  timezone: true,
  sportType: true,
  type: true,
  kudosCount: true,
  commentCount: true,
  athleteCount: true,
  averageSpeed: true,
  maxSpeed: true,
  calories: true,
} satisfies Prisma.ActivitySelect;

type SummaryRow = Prisma.ActivityGetPayload<{ select: typeof SUMMARY_SELECT }>;

function rowToSummary(row: SummaryRow): AthleteActivity {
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

export interface ActivitySnapshot {
  /** Activities since the requested date, newest first. */
  activities: AthleteActivity[];
  /** Analyses of the most recent runs requested, keyed by Strava id. */
  analyses: Map<number, SessionAnalysis>;
  /** A sync with Strava is under way: newer data may be available shortly. */
  syncing: boolean;
}

/**
 * The user's activities that started on or after `since`, plus analyses of
 * the `analyzeRecentRuns` most recent runs among them.
 *
 * In the usual case (synced recently, analyses cached) this is a single
 * round of parallel DB queries. Served from Strava directly if the DB is down.
 */
export async function loadActivities(
  session: StravaSession,
  since: Date,
  { analyzeRecentRuns = 0 }: { analyzeRecentRuns?: number } = {},
): Promise<ActivitySnapshot> {
  if (canUseDb(session.userId)) {
    try {
      const snapshot = await loadActivitiesFromDb(session, since, analyzeRecentRuns);
      if (snapshot) return snapshot;
    } catch (err) {
      if (err instanceof StravaApiError) throw err;
      markDbFailed();
      console.warn("DB unavailable, reading activities from Strava:", describeError(err));
    }
  }

  // Fallback: everything from Strava, persisting nothing.
  const { activities } = await fetchActivitiesBetween(session.accessToken, since, new Date());
  activities.sort(byStartDesc);
  const runs = activities.filter((a) => isRun(a.sport_type));
  const contextRuns = runs.map((a) => ({
    startDate: new Date(a.start_date),
    averageSpeed: a.average_speed,
    movingTime: a.moving_time,
  }));
  const analyses = new Map<number, SessionAnalysis>();
  await Promise.all(
    runs.slice(0, analyzeRecentRuns).map(async (a) => {
      const detailed = await fetchDetailedActivity(session.accessToken, a.id).catch(
        () => null, // already logged; skip this activity
      );
      if (detailed) analyses.set(a.id, analyze(detailed, null, contextRuns));
    }),
  );
  return { activities, analyses, syncing: false };
}

/** Returns null when the user has no DB row, so the caller falls back. */
async function loadActivitiesFromDb(
  session: StravaSession,
  since: Date,
  analyzeRecentRuns: number,
  afterInlineSync = false,
): Promise<ActivitySnapshot | null> {
  const { userId } = session;

  // One round trip: user state, summaries and cached analyses in parallel.
  const [user, rows, storedAnalyses] = await Promise.all([
    loadUserState(userId),
    prisma.activity.findMany({
      where: { userId, startDate: { gte: since } },
      orderBy: { startDate: "desc" },
      select: SUMMARY_SELECT,
    }),
    analyzeRecentRuns > 0
      ? prisma.sessionAnalysis.findMany({
          where: { userId, activity: { startDate: { gte: since } } },
          select: { result: true, inputsKey: true },
        })
      : Promise.resolve([]),
  ]);
  if (!user) return null;

  let syncing = false;
  if (!afterInlineSync) {
    const scheduled = await scheduleSync(session, user);
    if (scheduled.ranInline) {
      // The first sync just stored the user's history: read it back.
      return loadActivitiesFromDb(session, since, analyzeRecentRuns, true);
    }
    syncing = scheduled.syncing;
  }

  const activities = rows.map(rowToSummary);
  const analyses = await ensureAnalyses(
    session,
    user,
    activities,
    storedAnalyses,
    analyzeRecentRuns,
  );
  return { activities, analyses, syncing };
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

/** The stored analysis, if it was computed with the current inputs. */
function freshAnalysis(
  stored: { result: Prisma.JsonValue; inputsKey: string | null } | null | undefined,
  inputsKey: string,
): SessionAnalysis | null {
  if (!stored?.result || stored.inputsKey !== inputsKey) return null;
  return stored.result as unknown as SessionAnalysis;
}

/**
 * Analyses of the `count` most recent runs in `activities`. Fresh stored
 * analyses are used as they are; the rest are computed from the stored
 * detail, fetching it from Strava only when it was never stored, and saved.
 * A run whose detail cannot be fetched is left out.
 */
async function ensureAnalyses(
  { userId, accessToken }: StravaSession,
  prefs: UserPrefs,
  activities: AthleteActivity[],
  storedAnalyses: { result: Prisma.JsonValue; inputsKey: string | null }[],
  count: number,
): Promise<Map<number, SessionAnalysis>> {
  const results = new Map<number, SessionAnalysis>();
  if (count === 0) return results;

  const inputsKey = inputsKeyFor(prefs);
  for (const stored of storedAnalyses) {
    const analysis = freshAnalysis(stored, inputsKey);
    if (analysis) results.set(analysis.activityId, analysis);
  }

  const recentRuns = activities.filter((a) => isRun(a.sport_type)).slice(0, count);
  const staleIds = recentRuns.filter((a) => !results.has(a.id)).map((a) => a.id);
  // Keep only the analyses that were asked for
  for (const id of [...results.keys()]) {
    if (!recentRuns.some((r) => r.id === id)) results.delete(id);
  }
  if (staleIds.length === 0) return results;

  // Only now load the (large) stored detail, and only for these runs.
  const starts = recentRuns
    .filter((a) => staleIds.includes(a.id))
    .map((a) => new Date(a.start_date).getTime());
  const [rows, contextRuns] = await Promise.all([
    prisma.activity.findMany({
      where: { userId, stravaId: { in: staleIds.map((id) => BigInt(id)) } },
      select: { id: true, stravaId: true, detailed: true },
    }),
    loadContextRuns(userId, new Date(Math.min(...starts)), new Date(Math.max(...starts))),
  ]);

  await Promise.all(
    rows.map(async (row) => {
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
  const [row, user] = await Promise.all([
    prisma.activity.findFirst({
      where: { userId, stravaId: BigInt(stravaId) },
      select: {
        id: true,
        detailed: true,
        analysis: { select: { result: true, inputsKey: true } },
      },
    }),
    loadUserState(userId),
  ]);
  const inputsKey = inputsKeyFor(user);

  const stored = row?.detailed as unknown as DetailedActivity | null | undefined;
  const cached = freshAnalysis(row?.analysis, inputsKey);
  if (stored && cached) return { activity: stored, analysis: cached, fromCache: true };

  const detailed = stored ?? (await fetchDetailedActivity(accessToken, stravaId));
  if (!detailed) return null;

  const start = new Date(detailed.start_date);
  const contextRuns = await loadContextRuns(userId, start, start);
  const analysis = analyze(detailed, user, contextRuns);

  let activityId = row?.id;
  // Not synced yet (e.g. older than the backfill). Store it only if it is
  // this user's own activity, never someone else's that Strava let us read.
  if (!activityId && user && detailed.athlete_id === user.stravaId) {
    const created = await prisma.activity.upsert({
      where: { stravaId: BigInt(stravaId) },
      update: {},
      create: { stravaId: BigInt(stravaId), userId, ...summaryFields(detailToSummary(detailed)) },
      select: { id: true, userId: true },
    });
    if (created.userId === userId) activityId = created.id;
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
