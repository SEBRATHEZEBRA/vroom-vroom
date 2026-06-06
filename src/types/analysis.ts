import type { WorkoutType } from "./activity";

// ---------------------------------------------------------------------------
// Session Analysis — the core output of the intelligence engine
// ---------------------------------------------------------------------------

export interface PaceMetrics {
  averagePaceSecsPerKm: number;
  fastestSplitPace: number;
  slowestSplitPace: number;
  paceCV: number; // coefficient of variation (0-1), lower = more consistent
  negativeSplitRatio: number; // second-half pace / first-half pace, < 1 = negative split
  fadePercentage: number; // how much slower the final third was vs first third
  gradeAdjustedPace: number | null;
}

export interface HeartRateMetrics {
  averageHR: number;
  maxHR: number;
  hrZoneDistribution: number[]; // percentage in zones 1-5
  hrDrift: number; // % increase in HR from first to second half at same pace
  estimatedHRMax: number;
  intensityFactor: number; // avg HR / threshold HR estimate (0-1+)
}

export interface ElevationMetrics {
  totalAscent: number;
  totalDescent: number;
  elevationRange: number;
  vertPerHour: number; // VAM — meters gained per hour
  climbingPaceSecsPerKm: number | null; // pace on uphill splits
  descendingPaceSecsPerKm: number | null;
  averageGrade: number;
  terrainDifficultyScore: number; // 0-100 based on vert, grade variability
}

export interface TrailMetrics {
  isTrailRun: boolean;
  verticalAscent: number;
  verticalDescent: number;
  climbingEfficiency: number; // vert per minute while climbing
  descentEfficiency: number; // pace on downhill segments
  gradeAdjustedPace: number;
  terrainScore: number; // 0-100
  elevationGainPerKm: number;
}

export interface TrainingLoadMetrics {
  trimp: number; // Training Impulse
  estimatedTSS: number; // Training Stress Score (pace-based)
  intensityFactor: number; // 0-1+
  durationScore: number; // normalized duration contribution
}

export interface SessionScores {
  trainingLoad: number; // 0-300+ (composite of TRIMP / TSS)
  recoveryImpact: number; // 0-100 (how much recovery this session requires)
  fatigueContribution: number; // 0-100
  sessionQuality: number; // 0-100 (how well executed)
}

export interface TrainingInsight {
  id: string;
  type: "positive" | "neutral" | "warning" | "achievement";
  category:
    | "pace"
    | "endurance"
    | "efficiency"
    | "recovery"
    | "trail"
    | "fitness"
    | "form";
  message: string;
  detail: string | null;
}

export interface SessionAnalysis {
  activityId: number;
  workoutType: WorkoutType;
  workoutTypeConfidence: number; // 0-1

  pace: PaceMetrics;
  heartRate: HeartRateMetrics | null;
  elevation: ElevationMetrics;
  trail: TrailMetrics | null;
  load: TrainingLoadMetrics;
  scores: SessionScores;
  insights: TrainingInsight[];

  analyzedAt: string;
}

// ---------------------------------------------------------------------------
// Dashboard aggregate types
// ---------------------------------------------------------------------------

export interface WeekSummary {
  weekStart: string;
  totalDistanceKm: number;
  totalElevationGain: number;
  totalDurationMinutes: number;
  activityCount: number;
  averageTrainingLoad: number;
}

export interface TrainingStatus {
  acuteLoad: number; // ATL — 7-day rolling
  chronicLoad: number; // CTL — 42-day rolling
  trainingStressBalance: number; // TSB = CTL - ATL
  fatigueLevel: "fresh" | "optimal" | "fatigued" | "overreaching";
  raceReadiness: number; // 0-100
}

export interface DashboardData {
  recentSessions: SessionAnalysis[];
  weekSummaries: WeekSummary[];
  trainingStatus: TrainingStatus;
}
