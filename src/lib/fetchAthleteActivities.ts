import { describeError } from "@/lib/errors";
import { stravaGet } from "@/lib/strava/client";

const PER_PAGE = 100;
const MAX_PAGES = 10;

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
  elev_high: number;
  elev_low: number;
  start_date: string;
  start_date_local: string;
  timezone: string;
  sport_type: string;
  kudos_count: number;
  comment_count: number;
  athlete_count: number;
  average_speed: number;
  max_speed: number;
  calories: number;
}

const weeklyParams = () => {
  const now = new Date();

  // Get the most recent Monday at 00:00 UTC
  const daysSinceMonday = (now.getUTCDay() + 6) % 7;
  const lastMonday = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() - daysSinceMonday,
    ),
  );

  // Convert to UNIX timestamp (seconds)
  const afterTimestamp = Math.floor(lastMonday.getTime() / 1000);
  const beforeTimestamp = Math.floor(Date.now() / 1000);

  return {
    after: afterTimestamp,
    before: beforeTimestamp,
  };
};

const monthlyParams = () => {
  const now = new Date();

  // Get 28 days ago (4 full weeks) at 00:00 UTC
  const fourWeeksAgo = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 28),
  );

  // Convert to UNIX timestamps (seconds)
  const afterTimestamp = Math.floor(fourWeeksAgo.getTime() / 1000);
  const beforeTimestamp = Math.floor(Date.now() / 1000);

  return {
    after: afterTimestamp,
    before: beforeTimestamp,
  };
};

const annualParams = () => {
  const now = new Date();

  // Get the first day of the current year at 00:00 UTC
  const firstDayOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));

  // Convert to UNIX timestamps (seconds)
  const afterTimestamp = Math.floor(firstDayOfYear.getTime() / 1000);
  const beforeTimestamp = Math.floor(Date.now() / 1000);

  return {
    after: afterTimestamp,
    before: beforeTimestamp,
  };
};

export const fetchActivities = async (
  accessToken: string,
  period: ActivityPeriod,
): Promise<AthleteActivity[]> => {
  try {
    let params;
    switch (period) {
      case "weekly":
        params = weeklyParams();
        break;
      case "monthly":
        params = monthlyParams();
        break;
      case "annual":
        params = annualParams();
        break;
      default:
        throw new Error(`Invalid period: ${period}`);
    }

    // Bounded pagination: Strava rate-limits the whole app (~100 requests per
    // 15 minutes), so never let a single request page indefinitely.
    let hasMoreData = false,
      page = 1;
    const allActivities: AthleteActivity[] = [];
    do {
      const pageData = await stravaGet<AthleteActivity[]>(
        accessToken,
        "/athlete/activities",
        { ...params, page, per_page: PER_PAGE },
      );
      hasMoreData = pageData.length === PER_PAGE;
      allActivities.push(...pageData);
      ++page;
    } while (hasMoreData && page <= MAX_PAGES);

    if (hasMoreData) {
      console.warn(
        `Activity list truncated at ${MAX_PAGES * PER_PAGE} for period "${period}"`,
      );
    }

    const activities: AthleteActivity[] = allActivities.map(
      (activity: AthleteActivity) => {
        return {
          id: activity.id,
          name: activity.name,
          distance: activity.distance,
          moving_time: activity.moving_time,
          elapsed_time: activity.elapsed_time,
          total_elevation_gain: activity.total_elevation_gain,
          elev_high: activity.elev_high,
          elev_low: activity.elev_low,
          start_date: activity.start_date,
          start_date_local: activity.start_date_local,
          timezone: activity.timezone,
          sport_type: activity.sport_type,
          kudos_count: activity.kudos_count,
          comment_count: activity.comment_count,
          athlete_count: activity.athlete_count,
          average_speed: activity.average_speed,
          max_speed: activity.max_speed,
          calories: activity.calories,
        };
      },
    );

    return activities;
  } catch (err) {
    console.error("Error fetching athlete activities:", describeError(err));

    return [];
  }
};
