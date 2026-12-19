-- AlterTable
ALTER TABLE "users" ADD COLUMN     "historySyncedAt" TIMESTAMP(3),
ADD COLUMN     "lastSyncedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "athleteCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "commentCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "detailed" JSONB,
ADD COLUMN     "detailedFetchedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "session_analyses" ADD COLUMN     "inputsKey" TEXT,
ADD COLUMN     "result" JSONB;

