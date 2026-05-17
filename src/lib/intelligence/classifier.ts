import type {
  DetailedActivity,
  StravaSplit,
  WorkoutType,
} from "@/types/activity";
import { metersPerSecToSecsPerKm } from "@/lib/formatters";

// ---------------------------------------------------------------------------
// Workout Type Classifier
//
// Classification is based on sports-science heuristics:
//  - Pace relative to estimated threshold
//  - Heart rate zone distribution (when available)
//  - Pace variability (CV of splits)
//  - Duration
//  - Elevation profile
//  - Activity name keywords (Strava users often label workouts)
//
// The classifier returns a type and confidence score (0-1).
// ---------------------------------------------------------------------------

interface ClassificationResult {
  type: WorkoutType;
  confidence: number;
}

const RACE_KEYWORDS = [
  "race",
  "marathon",
  "half marathon",
  "10k",
  "5k",
  "parkrun",
  "ultra",
  "trail race",
  "comp",
  "competition",
  "event",
];

const INTERVAL_KEYWORDS = [
  "interval",
  "repeat",
  "rep",
  "fartlek",
  "speed",
  "track",
  "400m",
  "800m",
  "1000m",
  "1200m",
  "1600m",
  "mile repeat",
];

const TEMPO_KEYWORDS = ["tempo", "threshold", "lt", "lactate"];

const HILL_KEYWORDS = ["hill", "hills", "climb", "vert", "elevation"];

export function classifyWorkout(
  activity: DetailedActivity,
  thresholdPaceSecsPerKm: number,
): ClassificationResult {
  const avgPace = metersPerSecToSecsPerKm(activity.average_speed);
  const durationMin = activity.moving_time / 60;
  const distanceKm = activity.distance / 1000;
  const name = (activity.name || "").toLowerCase();

  // Pace ratio: < 1 means faster than threshold
  const paceRatio = avgPace / thresholdPaceSecsPerKm;

  // Strava's own workout_type hint (0/10=default, 1/11=race, 2/12=long_run, 3/13=workout)
  const stravaHint = activity.workout_type;

  // Elevation intensity
  const elevPerKm =
    distanceKm > 0 ? activity.total_elevation_gain / distanceKm : 0;
  // Split analysis for pace variability
  const splits = activity.splits_metric;
  const paceCV = splits ? computePaceCV(splits) : 0;
  const hasAlternatingSplits = splits
    ? detectAlternatingSplits(splits, thresholdPaceSecsPerKm)
    : false;

  // -----------------------------------------------------------------------
  // 1. Race detection (highest priority)
  // -----------------------------------------------------------------------
  if (stravaHint === 1 || stravaHint === 11) {
    return { type: "race", confidence: 0.95 };
  }
  if (RACE_KEYWORDS.some((kw) => name.includes(kw))) {
    if (paceRatio < 1.05) return { type: "race", confidence: 0.85 };
  }
  // Very high sustained effort with high suffer score
  if (
    activity.suffer_score &&
    activity.suffer_score > 150 &&
    paceRatio < 1.0 &&
    paceCV < 0.08
  ) {
    return { type: "race", confidence: 0.75 };
  }

  // -----------------------------------------------------------------------
  // 2. Interval / VO2max detection
  // -----------------------------------------------------------------------
  if (INTERVAL_KEYWORDS.some((kw) => name.includes(kw))) {
    return { type: "intervals", confidence: 0.85 };
  }
  if (hasAlternatingSplits && paceCV > 0.12) {
    return { type: "intervals", confidence: 0.8 };
  }
  // High pace variability with some very fast splits
  if (
    paceCV > 0.15 &&
    splits &&
    splits.some(
      (s) =>
        metersPerSecToSecsPerKm(s.average_speed) < thresholdPaceSecsPerKm * 0.9,
    )
  ) {
    return { type: "intervals", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // 3. Hill repeats
  // -----------------------------------------------------------------------
  if (HILL_KEYWORDS.some((kw) => name.includes(kw)) && elevPerKm > 30) {
    return { type: "hill_repeats", confidence: 0.8 };
  }
  if (splits && detectRepeatedClimbing(splits) && elevPerKm > 40) {
    return { type: "hill_repeats", confidence: 0.75 };
  }

  // -----------------------------------------------------------------------
  // 4. VO2max (very fast, short-to-moderate duration, low variability)
  // -----------------------------------------------------------------------
  if (
    paceRatio < 0.88 &&
    durationMin >= 10 &&
    durationMin <= 40 &&
    paceCV < 0.1
  ) {
    return { type: "vo2max", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // 5. Threshold
  // -----------------------------------------------------------------------
  if (TEMPO_KEYWORDS.some((kw) => name.includes(kw))) {
    return { type: "threshold", confidence: 0.8 };
  }
  if (
    paceRatio >= 0.92 &&
    paceRatio <= 1.05 &&
    paceCV < 0.08 &&
    durationMin >= 15
  ) {
    return { type: "threshold", confidence: 0.75 };
  }

  // -----------------------------------------------------------------------
  // 6. Tempo (comfortably hard, slightly above threshold)
  // -----------------------------------------------------------------------
  if (
    paceRatio >= 1.0 &&
    paceRatio <= 1.12 &&
    paceCV < 0.08 &&
    durationMin >= 20
  ) {
    return { type: "tempo", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // 7. Long run (easy-to-moderate pace, long duration)
  // -----------------------------------------------------------------------
  if (stravaHint === 2 || stravaHint === 12) {
    return { type: "long_run", confidence: 0.85 };
  }
  if (durationMin >= 75 && paceRatio > 1.1) {
    return { type: "long_run", confidence: 0.8 };
  }
  if (durationMin >= 90) {
    return { type: "long_run", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // 8. Recovery (very easy pace, short-to-moderate duration)
  // -----------------------------------------------------------------------
  if (paceRatio > 1.35 && durationMin <= 50) {
    return { type: "recovery", confidence: 0.75 };
  }
  if (
    paceRatio > 1.3 &&
    activity.average_heartrate &&
    activity.average_heartrate < 140
  ) {
    return { type: "recovery", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // 9. Easy run (default for moderate-paced, moderate-duration)
  // -----------------------------------------------------------------------
  if (paceRatio > 1.12) {
    return { type: "easy", confidence: 0.7 };
  }

  // -----------------------------------------------------------------------
  // Fallback
  // -----------------------------------------------------------------------
  return { type: "easy", confidence: 0.5 };
}

// ---------------------------------------------------------------------------
// Helper: Coefficient of variation of split paces
// ---------------------------------------------------------------------------
function computePaceCV(splits: StravaSplit[]): number {
  if (splits.length < 2) return 0;
  const paces = splits.map((s) => metersPerSecToSecsPerKm(s.average_speed));
  const mean = paces.reduce((a, b) => a + b, 0) / paces.length;
  if (mean === 0) return 0;
  const variance =
    paces.reduce((sum, p) => sum + (p - mean) ** 2, 0) / paces.length;
  return Math.sqrt(variance) / mean;
}

// ---------------------------------------------------------------------------
// Helper: Detect alternating fast/slow splits (interval signature)
// Looks for at least 3 fast splits interspersed with recovery splits
// ---------------------------------------------------------------------------
function detectAlternatingSplits(
  splits: StravaSplit[],
  thresholdPace: number,
): boolean {
  let fastCount = 0;
  let alternations = 0;
  let lastWasFast = false;

  for (const split of splits) {
    const pace = metersPerSecToSecsPerKm(split.average_speed);
    const isFast = pace < thresholdPace * 1.0;

    if (isFast) fastCount++;
    if (isFast !== lastWasFast && splits.indexOf(split) > 0) {
      alternations++;
    }
    lastWasFast = isFast;
  }

  return fastCount >= 3 && alternations >= 4;
}

// ---------------------------------------------------------------------------
// Helper: Detect repeated climbing patterns (hill repeat signature)
// ---------------------------------------------------------------------------
function detectRepeatedClimbing(splits: StravaSplit[]): boolean {
  let climbCount = 0;
  let lastWasClimb = false;

  for (const split of splits) {
    const isClimb = split.elevation_difference > 15;
    if (isClimb && !lastWasClimb) climbCount++;
    lastWasClimb = isClimb;
  }

  return climbCount >= 3;
}
