-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "stravaId" INTEGER NOT NULL,
    "firstName" TEXT,
    "lastName" TEXT,
    "profileImage" TEXT,
    "sex" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "thresholdPace" DOUBLE PRECISION,
    "maxHeartRate" INTEGER,
    "restingHR" INTEGER,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activities" (
    "id" TEXT NOT NULL,
    "stravaId" BIGINT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sportType" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "stravaWorkoutType" INTEGER,
    "distance" DOUBLE PRECISION NOT NULL,
    "movingTime" INTEGER NOT NULL,
    "elapsedTime" INTEGER NOT NULL,
    "totalElevationGain" DOUBLE PRECISION NOT NULL,
    "elevHigh" DOUBLE PRECISION,
    "elevLow" DOUBLE PRECISION,
    "averageSpeed" DOUBLE PRECISION NOT NULL,
    "maxSpeed" DOUBLE PRECISION NOT NULL,
    "averageHeartrate" DOUBLE PRECISION,
    "maxHeartrate" DOUBLE PRECISION,
    "averageCadence" DOUBLE PRECISION,
    "weightedAverageWatts" DOUBLE PRECISION,
    "calories" DOUBLE PRECISION,
    "sufferScore" INTEGER,
    "startDate" TIMESTAMP(3) NOT NULL,
    "startDateLocal" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT,
    "splitsMetric" JSONB,
    "laps" JSONB,
    "prCount" INTEGER NOT NULL DEFAULT 0,
    "achievementCount" INTEGER NOT NULL DEFAULT 0,
    "kudosCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_analyses" (
    "id" TEXT NOT NULL,
    "activityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "workoutType" TEXT NOT NULL,
    "workoutTypeConfidence" DOUBLE PRECISION NOT NULL,
    "averagePace" DOUBLE PRECISION NOT NULL,
    "fastestSplitPace" DOUBLE PRECISION,
    "slowestSplitPace" DOUBLE PRECISION,
    "paceCV" DOUBLE PRECISION NOT NULL,
    "negativeSplitRatio" DOUBLE PRECISION,
    "fadePercentage" DOUBLE PRECISION,
    "gradeAdjustedPace" DOUBLE PRECISION,
    "averageHR" DOUBLE PRECISION,
    "maxHR" DOUBLE PRECISION,
    "hrZoneDistribution" JSONB,
    "hrDrift" DOUBLE PRECISION,
    "intensityFactor" DOUBLE PRECISION,
    "totalAscent" DOUBLE PRECISION NOT NULL,
    "totalDescent" DOUBLE PRECISION NOT NULL,
    "vertPerHour" DOUBLE PRECISION NOT NULL,
    "climbingPace" DOUBLE PRECISION,
    "descendingPace" DOUBLE PRECISION,
    "terrainDifficultyScore" DOUBLE PRECISION NOT NULL,
    "isTrailRun" BOOLEAN NOT NULL DEFAULT false,
    "climbingEfficiency" DOUBLE PRECISION,
    "descentEfficiency" DOUBLE PRECISION,
    "elevationGainPerKm" DOUBLE PRECISION,
    "trainingLoad" DOUBLE PRECISION NOT NULL,
    "recoveryImpact" DOUBLE PRECISION NOT NULL,
    "fatigueContribution" DOUBLE PRECISION NOT NULL,
    "sessionQuality" DOUBLE PRECISION NOT NULL,
    "trimp" DOUBLE PRECISION NOT NULL,
    "estimatedTSS" DOUBLE PRECISION NOT NULL,
    "insights" JSONB NOT NULL,
    "analyzedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "session_analyses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_stravaId_key" ON "users"("stravaId");

-- CreateIndex
CREATE UNIQUE INDEX "activities_stravaId_key" ON "activities"("stravaId");

-- CreateIndex
CREATE INDEX "activities_userId_startDate_idx" ON "activities"("userId", "startDate");

-- CreateIndex
CREATE INDEX "activities_startDate_idx" ON "activities"("startDate");

-- CreateIndex
CREATE UNIQUE INDEX "session_analyses_activityId_key" ON "session_analyses"("activityId");

-- CreateIndex
CREATE INDEX "session_analyses_userId_analyzedAt_idx" ON "session_analyses"("userId", "analyzedAt");

-- CreateIndex
CREATE INDEX "session_analyses_workoutType_idx" ON "session_analyses"("workoutType");

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_analyses" ADD CONSTRAINT "session_analyses_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_analyses" ADD CONSTRAINT "session_analyses_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

