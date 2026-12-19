import { stravaGet } from "@/lib/strava/client";

// Strava's maximum page size
const PER_PAGE = 200;
const MAX_PAGES = 5;

export const ACTIVITY_PERIODS = ["weekly", "monthly", "annual"] as const;
export type ActivityPeriod = (typeof ACTIVITY_PERIODS)[number];

export function isActivityPeriod(value: string): value is ActivityPeriod {
  return (ACTIVITY_PERIODS as readonly string[]).includes(value);
}

export interface AthleteActivity {
  id: number;
  name: string;
  distance: number;
  moving_time: number;
  elapsed_time: number;
  total_elevation_gain: number;
  elev_high: number | null;
  elev_low: number | null;
  start_date: string;
  start_date_local: string;
  timezone: string | null;
  sport_type: string;
  type: string;
  kudos_count: number;
  comment_count: number;
  athlete_count: number;
  average_speed: number;
  max_speed: number;
  calories: number | null;
}

export const RUN_SPORT_TYPES = ["Run", "TrailRun", "VirtualRun"];

/** Midnight UTC, `days` days ago. */
export function daysAgo(days: number): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days),
  );
}

/** Start of the window a period covers. */
export function periodStart(period: ActivityPeriod): Date {
  switch (period) {
    case "weekly":
      // Most recent Monday at 00:00 UTC
      return daysAgo((new Date().getUTCDay() + 6) % 7);
    case "monthly":
      // 4 full weeks
      return daysAgo(28);
    case "annual":
      return new Date(Date.UTC(new Date().getUTCFullYear(), 0, 1));
  }
}

/**
 * Fetch the athlete's activities that started between `after` and `before`.
 * Throws StravaApiError when Strava fails, so callers can tell an outage
 * from an empty list. `truncated` is true when the page limit was hit and
 * the list is incomplete.
 */
export async function fetchActivitiesBetween(
  accessToken: string,
  after: Date,
  before: Date,
): Promise<{ activities: AthleteActivity[]; truncated: boolean }> {
  const params = {
    after: Math.floor(after.getTime() / 1000),
    before: Math.floor(before.getTime() / 1000),
  };

  // Bounded pagination: Strava rate-limits the whole app (~100 requests per
  // 15 minutes), so never let a single request page indefinitely.
  let hasMoreData = false,
    page = 1;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw Strava payload, mapped below
  const raw: any[] = [];
  do {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pageData = await stravaGet<any[]>(accessToken, "/athlete/activities", {
      ...params,
      page,
      per_page: PER_PAGE,
    });
    hasMoreData = pageData.length === PER_PAGE;
    raw.push(...pageData);
    ++page;
  } while (hasMoreData && page <= MAX_PAGES);

  if (hasMoreData) {
    console.warn(
      `Activity list truncated at ${MAX_PAGES * PER_PAGE} activities since ${after.toISOString()}`,
    );
  }

  const activities: AthleteActivity[] = raw.map((a) => ({
    id: a.id,
    name: a.name,
    distance: a.distance,
    moving_time: a.moving_time,
    elapsed_time: a.elapsed_time,
    total_elevation_gain: a.total_elevation_gain,
    elev_high: a.elev_high ?? null,
    elev_low: a.elev_low ?? null,
    start_date: a.start_date,
    start_date_local: a.start_date_local,
    timezone: a.timezone ?? null,
    sport_type: a.sport_type,
    type: a.type ?? a.sport_type,
    kudos_count: a.kudos_count ?? 0,
    comment_count: a.comment_count ?? 0,
    athlete_count: a.athlete_count ?? 1,
    average_speed: a.average_speed,
    max_speed: a.max_speed,
    calories: a.calories ?? null,
  }));

  return { activities, truncated: hasMoreData };
}
