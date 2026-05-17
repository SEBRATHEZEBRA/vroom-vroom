import type { TrainingLoadMetrics, SessionScores } from "@/types/analysis";
import type { WorkoutType } from "@/types/activity";

// ---------------------------------------------------------------------------
// Training Load & Scoring
//
// Based on Banister's TRIMP model and Coggan's TSS adapted for running.
//
// TRIMP = duration(min) × ΔHR_ratio × gender_multiplier × e^(b × ΔHR_ratio)
// When HR is unavailable, we estimate from pace-based intensity.
//
// TSS (Training Stress Score) approximation for running:
// TSS = (duration_secs × NGP × IF) / (FTP × 3600) × 100
// Simplified: TSS ≈ (duration_min / 60) × IF² × 100
// ---------------------------------------------------------------------------

const RECOVERY_HOURS_BY_TYPE: Record<WorkoutType, number> = {
  recovery: 12,
  easy: 18,
  long_run: 36,
  tempo: 30,
  threshold: 36,
  intervals: 30,
  vo2max: 36,
  hill_repeats: 30,
  race: 48,
  unknown: 24,
};

export function computeTrainingLoad(
  movingTimeSecs: number,
  averageHR: number | null,
  maxHR: number | null,
  restingHR: number,
  paceRatio: number, // avgPace / thresholdPace — < 1 = faster than threshold
  sex: "M" | "F" | null
): TrainingLoadMetrics {
  const durationMin = movingTimeSecs / 60;

  let trimp: number;
  let intensityFactor: number;

  if (averageHR && maxHR && maxHR > restingHR) {
    // HR-based TRIMP (Banister 1991)
    const deltaHR = (averageHR - restingHR) / (maxHR - restingHR);
    const clampedDeltaHR = Math.max(0, Math.min(1, deltaHR));
    const b = sex === "F" ? 1.67 : 1.92;
    const k = sex === "F" ? 0.86 : 0.64;
    trimp = durationMin * clampedDeltaHR * k * Math.exp(b * clampedDeltaHR);
    intensityFactor = clampedDeltaHR;
  } else {
    // Pace-based TRIMP estimate (when no HR data)
    // Intensity is inversely proportional to pace ratio
    intensityFactor = Math.max(0.3, Math.min(1.2, 1 / paceRatio));
    trimp = durationMin * intensityFactor * 0.64 * Math.exp(1.92 * intensityFactor);
  }

  // TSS estimate: simplified pace-based
  const estimatedTSS = (durationMin / 60) * intensityFactor ** 2 * 100;

  // Duration score (normalized 0-100): 30min=25, 60min=50, 120min=85, 180min=100
  const durationScore = Math.min(100, (durationMin / 180) * 100);

  return {
    trimp: Math.round(trimp * 10) / 10,
    estimatedTSS: Math.round(estimatedTSS * 10) / 10,
    intensityFactor: Math.round(intensityFactor * 1000) / 1000,
    durationScore: Math.round(durationScore),
  };
}

export function computeSessionScores(
  load: TrainingLoadMetrics,
  workoutType: WorkoutType,
  paceCV: number,
  fadePercentage: number,
  durationMin: number
): SessionScores {
  // Training load: composite of TRIMP (weighted heavier) and TSS
  const trainingLoad = Math.round(load.trimp * 0.6 + load.estimatedTSS * 0.4);

  // Recovery impact (0-100): based on workout type and training load
  const baseRecovery = RECOVERY_HOURS_BY_TYPE[workoutType];
  const loadMultiplier = Math.min(2, trainingLoad / 80);
  const recoveryImpact = Math.min(100, Math.round((baseRecovery / 48) * 100 * loadMultiplier));

  // Fatigue contribution (0-100)
  const fatigueContribution = Math.min(
    100,
    Math.round(load.intensityFactor * 50 + (durationMin / 120) * 50)
  );

  // Session quality (0-100): how well-executed the session was
  // Higher quality = consistent pace for steady runs, appropriate effort
  let qualityScore = 70; // baseline

  // Reward consistent pacing for steady-state runs
  const steadyTypes: WorkoutType[] = ["easy", "long_run", "tempo", "threshold", "recovery"];
  if (steadyTypes.includes(workoutType)) {
    // Low CV = consistent = good
    qualityScore += Math.max(0, (0.08 - paceCV) * 200);
    // Low fade = good
    qualityScore -= Math.max(0, fadePercentage * 0.5);
  }

  // For intervals, some variability is expected and good
  if (workoutType === "intervals" || workoutType === "vo2max") {
    qualityScore += Math.min(15, paceCV * 50);
  }

  // Bonus for negative splits
  if (fadePercentage < 0) {
    qualityScore += Math.min(10, Math.abs(fadePercentage) * 0.3);
  }

  const sessionQuality = Math.max(0, Math.min(100, Math.round(qualityScore)));

  return {
    trainingLoad,
    recoveryImpact,
    fatigueContribution,
    sessionQuality,
  };
}

// ---------------------------------------------------------------------------
// Acute / Chronic Training Load (ATL / CTL)
// Uses exponentially-weighted moving averages
// ---------------------------------------------------------------------------

export function computeTrainingStatus(
  dailyLoads: { date: string; load: number }[]
): {
  acuteLoad: number;
  chronicLoad: number;
  trainingStressBalance: number;
  fatigueLevel: "fresh" | "optimal" | "fatigued" | "overreaching";
  raceReadiness: number;
} {
  if (dailyLoads.length === 0) {
    return {
      acuteLoad: 0,
      chronicLoad: 0,
      trainingStressBalance: 0,
      fatigueLevel: "fresh",
      raceReadiness: 50,
    };
  }

  const ATL_DAYS = 7;
  const CTL_DAYS = 42;

  // Sort by date ascending
  const sorted = [...dailyLoads].sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  );

  let atl = 0;
  let ctl = 0;
  const atlDecay = 2 / (ATL_DAYS + 1);
  const ctlDecay = 2 / (CTL_DAYS + 1);

  for (const day of sorted) {
    atl = atl * (1 - atlDecay) + day.load * atlDecay;
    ctl = ctl * (1 - ctlDecay) + day.load * ctlDecay;
  }

  const tsb = ctl - atl;

  let fatigueLevel: "fresh" | "optimal" | "fatigued" | "overreaching";
  if (tsb > 15) fatigueLevel = "fresh";
  else if (tsb > -10) fatigueLevel = "optimal";
  else if (tsb > -30) fatigueLevel = "fatigued";
  else fatigueLevel = "overreaching";

  // Race readiness: peaks when TSB is slightly positive (tapered)
  // Optimal range: TSB between 5 and 25 with decent CTL
  const tsbComponent = Math.max(0, 50 + tsb * 1.5);
  const fitnessComponent = Math.min(50, ctl * 0.5);
  const raceReadiness = Math.min(100, Math.round(tsbComponent + fitnessComponent));

  return {
    acuteLoad: Math.round(atl * 10) / 10,
    chronicLoad: Math.round(ctl * 10) / 10,
    trainingStressBalance: Math.round(tsb * 10) / 10,
    fatigueLevel,
    raceReadiness,
  };
}
