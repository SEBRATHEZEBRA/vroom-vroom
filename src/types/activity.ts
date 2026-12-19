// ---------------------------------------------------------------------------
// Extended Strava Activity Types
// ---------------------------------------------------------------------------

export interface StravaSplit {
  distance: number;
  elapsed_time: number;
  elevation_difference: number;
  moving_time: number;
  split: number;
  average_speed: number;
  average_grade_adjusted_speed: number | null;
  average_heartrate: number | null;
  pace_zone: number;
}

export interface StravaLap {
  id: number;
  name: string;
  elapsed_time: number;
  moving_time: number;
  start_date: string;
  distance: number;
  average_speed: number;
  max_speed: number;
  average_heartrate: number | null;
  max_heartrate: number | null;
  lap_index: number;
  total_elevation_gain: number;
  average_cadence: number | null;
}

export interface DetailedActivity {
  id: number;
  /** Strava id of the athlete who owns the activity. */
  athlete_id: number | null;
  name: string;
  description: string | null;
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
  type: string;
  workout_type: number | null;

  average_speed: number;
  max_speed: number;

  has_heartrate: boolean;
  average_heartrate: number | null;
  max_heartrate: number | null;

  average_cadence: number | null;
  weighted_average_watts: number | null;

  calories: number;
  suffer_score: number | null;

  splits_metric: StravaSplit[] | null;
  splits_standard: StravaSplit[] | null;
  laps: StravaLap[] | null;

  pr_count: number;
  achievement_count: number;
  kudos_count: number;

  average_temp: number | null;
}

export type WorkoutType =
  | "recovery"
  | "easy"
  | "long_run"
  | "tempo"
  | "threshold"
  | "intervals"
  | "vo2max"
  | "hill_repeats"
  | "race"
  | "unknown";

export const WORKOUT_TYPE_META: Record<
  WorkoutType,
  { label: string; color: string; description: string }
> = {
  recovery: {
    label: "Recovery",
    color: "#6ee7b7",
    description: "Very easy effort to promote active recovery",
  },
  easy: {
    label: "Easy",
    color: "#34d399",
    description: "Conversational pace, aerobic base building",
  },
  long_run: {
    label: "Long Run",
    color: "#2dd4bf",
    description: "Extended duration at moderate effort",
  },
  tempo: {
    label: "Tempo",
    color: "#fbbf24",
    description: "Comfortably hard, sustained effort",
  },
  threshold: {
    label: "Threshold",
    color: "#f59e0b",
    description: "Lactate threshold pace, race-specific fitness",
  },
  intervals: {
    label: "Intervals",
    color: "#f97316",
    description: "High-intensity repeats with recovery",
  },
  vo2max: {
    label: "VO2 Max",
    color: "#ef4444",
    description: "Near-maximal effort, maximal oxygen uptake",
  },
  hill_repeats: {
    label: "Hill Repeats",
    color: "#a855f7",
    description: "Strength & power through uphill efforts",
  },
  race: {
    label: "Race",
    color: "#ec4899",
    description: "All-out competitive effort",
  },
  unknown: {
    label: "Run",
    color: "#71717a",
    description: "Unclassified running activity",
  },
};
