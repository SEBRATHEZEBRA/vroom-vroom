import type { StravaSplit } from "@/types/activity";
import type { PaceMetrics } from "@/types/analysis";
import { metersPerSecToSecsPerKm } from "@/lib/formatters";

// ---------------------------------------------------------------------------
// Pace Analysis
// Computes pace consistency, negative splits, fade, and grade-adjusted pace
// from Strava split data or summary metrics.
// ---------------------------------------------------------------------------

export function analyzePace(
  averageSpeed: number,
  distance: number,
  movingTime: number,
  splits: StravaSplit[] | null
): PaceMetrics {
  const avgPace = metersPerSecToSecsPerKm(averageSpeed);

  if (!splits || splits.length < 2) {
    return {
      averagePaceSecsPerKm: avgPace,
      fastestSplitPace: avgPace,
      slowestSplitPace: avgPace,
      paceCV: 0,
      negativeSplitRatio: 1,
      fadePercentage: 0,
      gradeAdjustedPace: null,
    };
  }

  const splitPaces = splits.map((s) => metersPerSecToSecsPerKm(s.average_speed));
  const fastestSplitPace = Math.min(...splitPaces);
  const slowestSplitPace = Math.max(...splitPaces);

  // Coefficient of variation — measures pace consistency
  const mean = splitPaces.reduce((a, b) => a + b, 0) / splitPaces.length;
  const variance =
    splitPaces.reduce((sum, p) => sum + (p - mean) ** 2, 0) / splitPaces.length;
  const stdDev = Math.sqrt(variance);
  const paceCV = mean > 0 ? stdDev / mean : 0;

  // Negative split ratio: second half avg pace / first half avg pace
  // < 1 means the second half was faster (negative split = good)
  const midpoint = Math.floor(splitPaces.length / 2);
  const firstHalfAvg =
    splitPaces.slice(0, midpoint).reduce((a, b) => a + b, 0) / midpoint;
  const secondHalfAvg =
    splitPaces.slice(midpoint).reduce((a, b) => a + b, 0) /
    (splitPaces.length - midpoint);
  const negativeSplitRatio = firstHalfAvg > 0 ? secondHalfAvg / firstHalfAvg : 1;

  // Fade percentage: how much slower the final third is vs the first third
  const thirdLength = Math.max(1, Math.floor(splitPaces.length / 3));
  const firstThirdAvg =
    splitPaces.slice(0, thirdLength).reduce((a, b) => a + b, 0) / thirdLength;
  const lastThirdAvg =
    splitPaces.slice(-thirdLength).reduce((a, b) => a + b, 0) / thirdLength;
  const fadePercentage =
    firstThirdAvg > 0
      ? ((lastThirdAvg - firstThirdAvg) / firstThirdAvg) * 100
      : 0;

  // Grade-adjusted pace from Strava (if available in splits)
  let gradeAdjustedPace: number | null = null;
  const gapSplits = splits.filter((s) => s.average_grade_adjusted_speed != null);
  if (gapSplits.length > 0) {
    const totalGapSpeed =
      gapSplits.reduce((sum, s) => sum + (s.average_grade_adjusted_speed ?? 0), 0) /
      gapSplits.length;
    gradeAdjustedPace = metersPerSecToSecsPerKm(totalGapSpeed);
  }

  return {
    averagePaceSecsPerKm: avgPace,
    fastestSplitPace,
    slowestSplitPace,
    paceCV,
    negativeSplitRatio,
    fadePercentage,
    gradeAdjustedPace,
  };
}

// ---------------------------------------------------------------------------
// Estimate threshold pace from a collection of activities
// Uses the 80th percentile of paces from runs > 20 min as a rough proxy
// ---------------------------------------------------------------------------
export function estimateThresholdPace(
  activities: { averageSpeed: number; movingTime: number }[]
): number {
  const qualifyingPaces = activities
    .filter((a) => a.movingTime >= 1200) // runs > 20 min
    .map((a) => metersPerSecToSecsPerKm(a.averageSpeed))
    .filter((p) => p > 0 && isFinite(p))
    .sort((a, b) => a - b); // fastest first (lowest secs/km)

  if (qualifyingPaces.length === 0) return 330; // default: ~5:30/km

  // 20th percentile of pace = fast end = threshold estimate
  const idx = Math.floor(qualifyingPaces.length * 0.2);
  return qualifyingPaces[Math.min(idx, qualifyingPaces.length - 1)];
}
