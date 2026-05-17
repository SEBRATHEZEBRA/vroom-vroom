import type { StravaSplit } from "@/types/activity";
import type { ElevationMetrics, TrailMetrics } from "@/types/analysis";
import { metersPerSecToSecsPerKm } from "@/lib/formatters";

// ---------------------------------------------------------------------------
// Trail Running Analytics
//
// Trail runners care about:
//  - Vertical ascent metrics (VAM — Velocità Ascensionale Media)
//  - Climbing & descending efficiency
//  - Grade-adjusted pacing
//  - Terrain difficulty scoring
//  - Vert per hour trends
//
// These metrics differentiate this app from generic road-running analytics.
// ---------------------------------------------------------------------------

const TRAIL_ELEV_THRESHOLD = 20; // m/km — above this is considered trail territory

export function analyzeElevation(
  totalAscent: number,
  elevHigh: number,
  elevLow: number,
  distanceM: number,
  movingTimeSecs: number,
  splits: StravaSplit[] | null,
): ElevationMetrics {
  const distanceKm = distanceM / 1000;
  const totalDescent = Math.max(
    0,
    totalAscent - (elevHigh - elevLow) + totalAscent * 0.1,
  );

  // VAM: meters gained per hour (key metric for trail/mountain runners)
  const movingTimeHours = movingTimeSecs / 3600;
  const vertPerHour = movingTimeHours > 0 ? totalAscent / movingTimeHours : 0;

  // Average grade: rough estimate from total elevation gain vs distance
  const averageGrade = distanceM > 0 ? (totalAscent / distanceM) * 100 : 0;

  let climbingPace: number | null = null;
  let descendingPace: number | null = null;

  if (splits && splits.length > 0) {
    // Separate uphill and downhill splits
    const uphillSplits = splits.filter((s) => s.elevation_difference > 5);
    const downhillSplits = splits.filter((s) => s.elevation_difference < -5);

    if (uphillSplits.length > 0) {
      const avgClimbSpeed =
        uphillSplits.reduce((sum, s) => sum + s.average_speed, 0) /
        uphillSplits.length;
      climbingPace = metersPerSecToSecsPerKm(avgClimbSpeed);
    }

    if (downhillSplits.length > 0) {
      const avgDescentSpeed =
        downhillSplits.reduce((sum, s) => sum + s.average_speed, 0) /
        downhillSplits.length;
      descendingPace = metersPerSecToSecsPerKm(avgDescentSpeed);
    }
  }

  // Terrain difficulty score (0-100)
  // Based on: elevation gain/km, grade variability, total vert
  const elevPerKm = distanceKm > 0 ? totalAscent / distanceKm : 0;
  const elevRange = elevHigh - elevLow;

  let terrainDifficultyScore = 0;
  terrainDifficultyScore += Math.min(40, elevPerKm * 0.6); // vert per km component
  terrainDifficultyScore += Math.min(30, (elevRange / 1000) * 30); // elevation range
  terrainDifficultyScore += Math.min(30, averageGrade * 3); // steepness

  // Add variability bonus if splits show changing grades
  if (splits && splits.length > 2) {
    const gradeChanges = splits.reduce((count, s, i) => {
      if (i === 0) return count;
      const prevElev = splits[i - 1].elevation_difference;
      const currElev = s.elevation_difference;
      return count + (Math.sign(prevElev) !== Math.sign(currElev) ? 1 : 0);
    }, 0);
    const changeRatio = gradeChanges / splits.length;
    terrainDifficultyScore += changeRatio * 15;
  }

  terrainDifficultyScore = Math.min(100, Math.round(terrainDifficultyScore));

  return {
    totalAscent: Math.round(totalAscent),
    totalDescent: Math.round(totalDescent),
    elevationRange: Math.round(elevRange),
    vertPerHour: Math.round(vertPerHour),
    climbingPaceSecsPerKm: climbingPace,
    descendingPaceSecsPerKm: descendingPace,
    averageGrade: Math.round(averageGrade * 10) / 10,
    terrainDifficultyScore,
  };
}

export function analyzeTrail(
  elevation: ElevationMetrics,
  distanceM: number,
  movingTimeSecs: number,
  splits: StravaSplit[] | null,
  sportType: string,
  gradeAdjustedPace: number | null,
): TrailMetrics | null {
  const distanceKm = distanceM / 1000;
  const elevGainPerKm = distanceKm > 0 ? elevation.totalAscent / distanceKm : 0;

  // Determine if this is a trail run
  const isTrailBySportType = sportType.toLowerCase().includes("trail");
  const isTrailByTerrain = elevGainPerKm > TRAIL_ELEV_THRESHOLD;
  const isTrailRun = isTrailBySportType || isTrailByTerrain;

  if (!isTrailRun) return null;

  // Climbing efficiency: vert gained per minute while actively climbing
  let climbingEfficiency = 0;
  let descentEfficiency = 0;

  if (splits && splits.length > 0) {
    const uphillSplits = splits.filter((s) => s.elevation_difference > 5);
    const downhillSplits = splits.filter((s) => s.elevation_difference < -5);

    if (uphillSplits.length > 0) {
      const totalClimbVert = uphillSplits.reduce(
        (s, sp) => s + sp.elevation_difference,
        0,
      );
      const totalClimbTime = uphillSplits.reduce(
        (s, sp) => s + sp.moving_time,
        0,
      );
      climbingEfficiency =
        totalClimbTime > 0 ? totalClimbVert / (totalClimbTime / 60) : 0;
    }

    if (downhillSplits.length > 0) {
      const avgDescentSpeed =
        downhillSplits.reduce((s, sp) => s + sp.average_speed, 0) /
        downhillSplits.length;
      descentEfficiency = avgDescentSpeed;
    }
  } else {
    // Estimate from overall metrics
    climbingEfficiency = elevation.vertPerHour / 60;
    descentEfficiency = 0;
  }

  // Grade-adjusted pace: use Strava's GAP if available, otherwise estimate
  const gap =
    gradeAdjustedPace ??
    (elevation.climbingPaceSecsPerKm
      ? elevation.climbingPaceSecsPerKm * 0.85 // rough GAP correction
      : metersPerSecToSecsPerKm(distanceM / movingTimeSecs));

  return {
    isTrailRun: true,
    verticalAscent: elevation.totalAscent,
    verticalDescent: elevation.totalDescent,
    climbingEfficiency: Math.round(climbingEfficiency * 10) / 10,
    descentEfficiency: Math.round(descentEfficiency * 100) / 100,
    gradeAdjustedPace: Math.round(gap),
    terrainScore: elevation.terrainDifficultyScore,
    elevationGainPerKm: Math.round(elevGainPerKm * 10) / 10,
  };
}
