import type { DetailedActivity } from "@/types/activity";
import type { SessionAnalysis, HeartRateMetrics } from "@/types/analysis";
import { analyzePace, estimateThresholdPace } from "./paceAnalysis";
import { classifyWorkout } from "./classifier";
import { computeTrainingLoad, computeSessionScores } from "./trainingLoad";
import { analyzeElevation, analyzeTrail } from "./trail";
import { generateInsights } from "./insights";
import { metersPerSecToSecsPerKm } from "@/lib/formatters";

// ---------------------------------------------------------------------------
// Session Intelligence — Main Orchestrator
//
// Takes a DetailedActivity (from Strava) and optionally historical context,
// then produces a full SessionAnalysis with:
//   - Workout classification
//   - Pace metrics
//   - Heart rate analysis
//   - Elevation & trail metrics
//   - Training load scores
//   - Natural language insights
// ---------------------------------------------------------------------------

interface AnalysisContext {
  thresholdPaceSecsPerKm?: number;
  maxHeartRate?: number;
  restingHeartRate?: number;
  sex?: "M" | "F" | null;
  recentActivities?: { averageSpeed: number; movingTime: number }[];
}

export function analyzeSession(
  activity: DetailedActivity,
  context: AnalysisContext = {}
): SessionAnalysis {
  // Estimate threshold pace from history or use provided value
  const thresholdPace =
    context.thresholdPaceSecsPerKm ??
    (context.recentActivities && context.recentActivities.length >= 5
      ? estimateThresholdPace(context.recentActivities)
      : 330); // default ~5:30/km

  const avgPace = metersPerSecToSecsPerKm(activity.average_speed);
  const paceRatio = thresholdPace > 0 ? avgPace / thresholdPace : 1;
  const durationMin = activity.moving_time / 60;
  const distanceKm = activity.distance / 1000;

  // 1. Classify workout type
  const classification = classifyWorkout(activity, thresholdPace);

  // 2. Analyze pace
  const pace = analyzePace(
    activity.average_speed,
    activity.distance,
    activity.moving_time,
    activity.splits_metric
  );

  // 3. Analyze heart rate (if available)
  let heartRate: HeartRateMetrics | null = null;
  if (activity.has_heartrate && activity.average_heartrate && activity.max_heartrate) {
    const estMaxHR = context.maxHeartRate ?? Math.max(activity.max_heartrate, 190);
    const restHR = context.restingHeartRate ?? 55;
    const hrReserve = estMaxHR - restHR;

    // HR zone distribution from splits
    const hrZones = [0, 0, 0, 0, 0]; // zones 1-5
    if (activity.splits_metric) {
      const splitsWithHR = activity.splits_metric.filter(
        (s) => s.average_heartrate != null
      );
      for (const split of splitsWithHR) {
        const hrPct = ((split.average_heartrate! - restHR) / hrReserve) * 100;
        if (hrPct < 60) hrZones[0]++;
        else if (hrPct < 70) hrZones[1]++;
        else if (hrPct < 80) hrZones[2]++;
        else if (hrPct < 90) hrZones[3]++;
        else hrZones[4]++;
      }
      const total = splitsWithHR.length || 1;
      for (let i = 0; i < 5; i++) hrZones[i] = (hrZones[i] / total) * 100;
    }

    // HR drift: compare first-half avg HR to second-half avg HR
    let hrDrift = 0;
    if (activity.splits_metric) {
      const splitsWithHR = activity.splits_metric.filter(
        (s) => s.average_heartrate != null
      );
      if (splitsWithHR.length >= 4) {
        const mid = Math.floor(splitsWithHR.length / 2);
        const firstHalfHR =
          splitsWithHR.slice(0, mid).reduce((s, sp) => s + sp.average_heartrate!, 0) / mid;
        const secondHalfHR =
          splitsWithHR.slice(mid).reduce((s, sp) => s + sp.average_heartrate!, 0) /
          (splitsWithHR.length - mid);
        hrDrift = firstHalfHR > 0 ? ((secondHalfHR - firstHalfHR) / firstHalfHR) * 100 : 0;
      }
    }

    heartRate = {
      averageHR: activity.average_heartrate,
      maxHR: activity.max_heartrate,
      hrZoneDistribution: hrZones,
      hrDrift: Math.round(hrDrift * 10) / 10,
      estimatedHRMax: estMaxHR,
      intensityFactor:
        hrReserve > 0
          ? (activity.average_heartrate - restHR) / hrReserve
          : 0,
    };
  }

  // 4. Elevation analysis
  const elevation = analyzeElevation(
    activity.total_elevation_gain,
    activity.elev_high,
    activity.elev_low,
    activity.distance,
    activity.moving_time,
    activity.splits_metric
  );

  // 5. Trail analysis
  const trail = analyzeTrail(
    elevation,
    activity.distance,
    activity.moving_time,
    activity.splits_metric,
    activity.sport_type,
    pace.gradeAdjustedPace
  );

  // 6. Training load
  const load = computeTrainingLoad(
    activity.moving_time,
    activity.average_heartrate,
    activity.max_heartrate,
    context.restingHeartRate ?? 55,
    paceRatio,
    context.sex ?? null
  );

  // 7. Session scores
  const scores = computeSessionScores(
    load,
    classification.type,
    pace.paceCV,
    pace.fadePercentage,
    durationMin
  );

  // 8. Generate insights
  const insights = generateInsights(
    classification.type,
    pace,
    heartRate,
    elevation,
    trail,
    load,
    scores,
    durationMin,
    distanceKm
  );

  return {
    activityId: activity.id,
    workoutType: classification.type,
    workoutTypeConfidence: classification.confidence,
    pace,
    heartRate,
    elevation,
    trail,
    load,
    scores,
    insights,
    analyzedAt: new Date().toISOString(),
  };
}

export { estimateThresholdPace } from "./paceAnalysis";
export { computeTrainingStatus } from "./trainingLoad";
