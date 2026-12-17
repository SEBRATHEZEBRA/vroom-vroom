import axios from "axios";
import { describeError } from "@/lib/errors";
import { fetchAthleteInfo } from "@/lib/fetchAthleteInfo";
import { auth } from "@/auth";

export interface ActivityTotals {
  distance: number; // Distance in meters
  achievement_count: number; // Count of achievements
  count: number; // Number of activities
  elapsed_time: number; // Total elapsed time in seconds
  elevation_gain: number; // Total elevation gain in meters
  moving_time: number; // Total moving time in seconds
}

export interface AthleteStatsResponse {
  recent_run_totals: ActivityTotals | null;
  all_run_totals: ActivityTotals | null;
  ytd_run_totals: ActivityTotals | null;
  recent_ride_totals: ActivityTotals | null;
  all_ride_totals: ActivityTotals | null;
  ytd_ride_totals: ActivityTotals | null;
  recent_swim_totals: ActivityTotals | null;
  all_swim_totals: ActivityTotals | null;
  ytd_swim_totals: ActivityTotals | null;
  biggest_ride_distance: number | null;
  biggest_climb_elevation_gain: number | null;
}

export const fetchAthleteStats = async (
  setAthleteStats: React.Dispatch<
    React.SetStateAction<AthleteStatsResponse | null>
  >,
): Promise<void> => {
  try {
    const session = await auth();
    if (!session?.accessToken || (session as { error?: string }).error) return;

    const athleteData = await fetchAthleteInfo();
    const response = await axios.get(
      `https://www.strava.com/api/v3/athletes/${athleteData?.id}/stats`,
      {
        headers: {
          Authorization: `Bearer ${session?.accessToken}`,
        },
      },
    );
    setAthleteStats(response.data);
  } catch (err) {
    console.error("Error fetching athlete stats:", describeError(err));
  }
};
