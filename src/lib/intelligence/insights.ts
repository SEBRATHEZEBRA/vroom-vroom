import type { WorkoutType } from "@/types/activity";
import type {
  PaceMetrics,
  HeartRateMetrics,
  ElevationMetrics,
  TrailMetrics,
  TrainingLoadMetrics,
  SessionScores,
  TrainingInsight,
} from "@/types/analysis";
import { formatPace } from "@/lib/formatters";

// ---------------------------------------------------------------------------
// Insight Generator
//
// Produces contextual, coach-quality observations about each session.
// Each insight has a type (positive/neutral/warning/achievement),
// a category (pace/endurance/efficiency/recovery/trail/fitness/form),
// and a human-readable message.
//
// The generator considers:
//  - Workout classification
//  - Pace metrics (fade, consistency, negative splits)
//  - Heart rate behavior (drift, zone distribution)
//  - Elevation / trail performance
//  - Training load relative to recent history
// ---------------------------------------------------------------------------

let insightCounter = 0;
function nextId(): string {
  return `insight_${++insightCounter}_${Date.now()}`;
}

export function generateInsights(
  workoutType: WorkoutType,
  pace: PaceMetrics,
  hr: HeartRateMetrics | null,
  elevation: ElevationMetrics,
  trail: TrailMetrics | null,
  load: TrainingLoadMetrics,
  scores: SessionScores,
  durationMin: number,
  distanceKm: number
): TrainingInsight[] {
  const insights: TrainingInsight[] = [];

  // -----------------------------------------------------------------------
  // Pace insights
  // -----------------------------------------------------------------------

  // Negative split detection
  if (pace.negativeSplitRatio < 0.97) {
    insights.push({
      id: nextId(),
      type: "positive",
      category: "pace",
      message: "Strong negative split — you finished faster than you started.",
      detail: `Second half was ${Math.round((1 - pace.negativeSplitRatio) * 100)}% faster than the first half. This shows excellent pacing discipline.`,
    });
  }

  // Positive split / fade warning
  if (pace.fadePercentage > 8) {
    insights.push({
      id: nextId(),
      type: "warning",
      category: "pace",
      message: "You faded significantly in the final third of the workout.",
      detail: `Your pace slowed by ${Math.round(pace.fadePercentage)}% in the last third. Consider starting more conservatively or addressing fueling.`,
    });
  } else if (pace.fadePercentage > 4 && pace.fadePercentage <= 8) {
    insights.push({
      id: nextId(),
      type: "neutral",
      category: "pace",
      message: "Slight pace fade in the closing kilometers.",
      detail: `${Math.round(pace.fadePercentage)}% slowdown in the final third — within normal range for this effort level.`,
    });
  }

  // Pace consistency
  if (pace.paceCV < 0.04 && durationMin > 20) {
    insights.push({
      id: nextId(),
      type: "achievement",
      category: "pace",
      message: "Exceptionally consistent pacing throughout this run.",
      detail: `Pace variation of only ${(pace.paceCV * 100).toFixed(1)}%. This is elite-level consistency.`,
    });
  } else if (pace.paceCV < 0.07 && durationMin > 20) {
    insights.push({
      id: nextId(),
      type: "positive",
      category: "pace",
      message: "Good pacing — you held a steady effort.",
      detail: `Pace variation of ${(pace.paceCV * 100).toFixed(1)}% indicates well-controlled effort.`,
    });
  }

  // -----------------------------------------------------------------------
  // Heart rate insights
  // -----------------------------------------------------------------------
  if (hr) {
    // HR drift: significant cardiac drift suggests aerobic fatigue
    if (hr.hrDrift > 8) {
      insights.push({
        id: nextId(),
        type: "warning",
        category: "efficiency",
        message: "Notable cardiac drift detected.",
        detail: `Heart rate drifted up ${Math.round(hr.hrDrift)}% at the same pace. This could indicate dehydration, heat stress, or aerobic fatigue.`,
      });
    } else if (hr.hrDrift < 3 && durationMin > 30) {
      insights.push({
        id: nextId(),
        type: "positive",
        category: "efficiency",
        message: "Your aerobic efficiency is looking strong.",
        detail: `Minimal cardiac drift (${Math.round(hr.hrDrift)}%) over ${Math.round(durationMin)} minutes — a sign of good aerobic fitness.`,
      });
    }

    // Zone distribution context
    if (hr.hrZoneDistribution.length >= 5) {
      const easyZonePercent = hr.hrZoneDistribution[0] + hr.hrZoneDistribution[1];
      const hardZonePercent = hr.hrZoneDistribution[3] + hr.hrZoneDistribution[4];

      if (workoutType === "easy" && hardZonePercent > 20) {
        insights.push({
          id: nextId(),
          type: "warning",
          category: "recovery",
          message: "This easy run was harder than intended.",
          detail: `${Math.round(hardZonePercent)}% of time spent in zones 4-5. Easy runs should be mostly in zones 1-2 to build aerobic base without accumulating fatigue.`,
        });
      }

      if (workoutType === "recovery" && easyZonePercent > 85) {
        insights.push({
          id: nextId(),
          type: "positive",
          category: "recovery",
          message: "Well-executed recovery run.",
          detail: `${Math.round(easyZonePercent)}% in easy zones — perfect for active recovery.`,
        });
      }
    }
  }

  // -----------------------------------------------------------------------
  // Endurance & duration insights
  // -----------------------------------------------------------------------
  if (workoutType === "long_run" && durationMin > 90) {
    insights.push({
      id: nextId(),
      type: "positive",
      category: "endurance",
      message: `Solid long run — ${Math.round(durationMin)} minutes of sustained aerobic work.`,
      detail: `${distanceKm.toFixed(1)} km at ${formatPace(pace.averagePaceSecsPerKm)}/km. This builds your endurance engine.`,
    });
  }

  // -----------------------------------------------------------------------
  // Trail-specific insights
  // -----------------------------------------------------------------------
  if (trail) {
    if (trail.verticalAscent > 500) {
      insights.push({
        id: nextId(),
        type: "achievement",
        category: "trail",
        message: `${Math.round(trail.verticalAscent)}m of climbing — serious vertical work.`,
        detail: `Vert rate: ${elevation.vertPerHour} m/hr. ${trail.elevationGainPerKm > 50 ? "This was a steep, demanding route." : "Moderate terrain with consistent climbing."}`,
      });
    }

    if (trail.climbingEfficiency > 15) {
      insights.push({
        id: nextId(),
        type: "positive",
        category: "trail",
        message: "Strong climbing efficiency.",
        detail: `Gaining ${trail.climbingEfficiency.toFixed(1)}m/min on uphill sections. Good power-to-weight on climbs.`,
      });
    }

    if (trail.terrainScore > 60) {
      insights.push({
        id: nextId(),
        type: "neutral",
        category: "trail",
        message: `High terrain difficulty (${trail.terrainScore}/100).`,
        detail: `${trail.elevationGainPerKm.toFixed(0)}m gain/km with varied grades. Pace comparisons to flat runs are not meaningful for this session.`,
      });
    }
  }

  // -----------------------------------------------------------------------
  // Training load insights
  // -----------------------------------------------------------------------
  if (load.intensityFactor > 0.95) {
    insights.push({
      id: nextId(),
      type: "warning",
      category: "fitness",
      message: "This was a very high-intensity session.",
      detail: `Intensity factor of ${load.intensityFactor.toFixed(2)} — close to or above your threshold. Ensure adequate recovery before the next hard effort.`,
    });
  }

  if (scores.sessionQuality >= 85) {
    insights.push({
      id: nextId(),
      type: "achievement",
      category: "form",
      message: "Excellent session execution.",
      detail: `Quality score: ${scores.sessionQuality}/100. Consistent effort, good pacing, and appropriate intensity for a ${workoutType.replace("_", " ")} session.`,
    });
  }

  if (scores.recoveryImpact > 75) {
    insights.push({
      id: nextId(),
      type: "warning",
      category: "recovery",
      message: "High recovery demand — consider an easy day tomorrow.",
      detail: `This session has a recovery impact of ${scores.recoveryImpact}/100. Your body will need time to adapt.`,
    });
  }

  // Ensure at least one insight
  if (insights.length === 0) {
    insights.push({
      id: nextId(),
      type: "neutral",
      category: "fitness",
      message: `${distanceKm.toFixed(1)} km ${workoutType.replace("_", " ")} logged.`,
      detail: `Avg pace: ${formatPace(pace.averagePaceSecsPerKm)}/km. Training load: ${scores.trainingLoad}.`,
    });
  }

  return insights;
}
