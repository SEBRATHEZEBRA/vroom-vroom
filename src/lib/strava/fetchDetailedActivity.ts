import axios from "axios";
import { describeError } from "@/lib/errors";
import { auth } from "@/auth";
import type { DetailedActivity } from "@/types/activity";

// ---------------------------------------------------------------------------
// Fetch a detailed activity from Strava (includes splits, laps, HR data)
// The summary endpoint (/athlete/activities) omits these fields.
// ---------------------------------------------------------------------------

export async function fetchDetailedActivity(
  activityId: number,
): Promise<DetailedActivity | null> {
  try {
    const session = await auth();
    if (!session?.accessToken || (session as { error?: string }).error)
      return null;

    const response = await axios.get(
      `https://www.strava.com/api/v3/activities/${activityId}`,
      {
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
        },
      },
    );

    const a = response.data;

    return {
      id: a.id,
      name: a.name,
      description: a.description ?? null,
      distance: a.distance,
      moving_time: a.moving_time,
      elapsed_time: a.elapsed_time,
      total_elevation_gain: a.total_elevation_gain,
      elev_high: a.elev_high ?? 0,
      elev_low: a.elev_low ?? 0,
      start_date: a.start_date,
      start_date_local: a.start_date_local,
      timezone: a.timezone,
      sport_type: a.sport_type,
      type: a.type,
      workout_type: a.workout_type ?? null,
      average_speed: a.average_speed,
      max_speed: a.max_speed,
      has_heartrate: a.has_heartrate ?? false,
      average_heartrate: a.average_heartrate ?? null,
      max_heartrate: a.max_heartrate ?? null,
      average_cadence: a.average_cadence ?? null,
      weighted_average_watts: a.weighted_average_watts ?? null,
      calories: a.calories ?? 0,
      suffer_score: a.suffer_score ?? null,
      splits_metric: a.splits_metric ?? null,
      splits_standard: a.splits_standard ?? null,
      laps: a.laps ?? null,
      pr_count: a.pr_count ?? 0,
      achievement_count: a.achievement_count ?? 0,
      kudos_count: a.kudos_count ?? 0,
      average_temp: a.average_temp ?? null,
    };
  } catch (err) {
    console.error(
      `Error fetching detailed activity ${activityId}:`,
      describeError(err),
    );
    return null;
  }
}
