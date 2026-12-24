-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('FIXED_PRICE', 'TIME_AND_MATERIALS', 'RETAINER', 'INTERNAL');

-- CreateEnum
CREATE TYPE "StatusChangeSource" AS ENUM ('APP', 'GITHUB', 'MCP', 'IMPORT', 'BACKFILL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AlertType" ADD VALUE 'DELIVERY_SLIP';
ALTER TYPE "AlertType" ADD VALUE 'MARGIN_RISK';

-- AlterTable
ALTER TABLE "Project" ADD COLUMN     "contractType" "ContractType" NOT NULL DEFAULT 'INTERNAL',
ADD COLUMN     "contractValue" DOUBLE PRECISION,
ADD COLUMN     "targetDate" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Issue" ADD COLUMN     "completedAt" TIMESTAMP(3),
ADD COLUMN     "startedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "IssueStatusChange" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "fromStatus" "IssueStatus",
    "toStatus" "IssueStatus" NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedBy" TEXT,
    "source" "StatusChangeSource" NOT NULL DEFAULT 'APP',

    CONSTRAINT "IssueStatusChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "IssueStatusChange_projectId_changedAt_idx" ON "IssueStatusChange"("projectId", "changedAt");

-- CreateIndex
CREATE INDEX "IssueStatusChange_issueId_changedAt_idx" ON "IssueStatusChange"("issueId", "changedAt");

-- CreateIndex
CREATE INDEX "IssueStatusChange_projectId_toStatus_changedAt_idx" ON "IssueStatusChange"("projectId", "toStatus", "changedAt");

-- CreateIndex
CREATE INDEX "Issue_projectId_completedAt_idx" ON "Issue"("projectId", "completedAt");

-- AddForeignKey
ALTER TABLE "IssueStatusChange" ADD CONSTRAINT "IssueStatusChange_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueStatusChange" ADD CONSTRAINT "IssueStatusChange_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: issues already DONE before this migration get an approximate
-- completion time (their last update). Marked as BACKFILL so forecasts and
-- backtests can tell measured history from approximated history.
UPDATE "Issue" SET "completedAt" = "updatedAt" WHERE "status" = 'DONE' AND "completedAt" IS NULL;

INSERT INTO "IssueStatusChange" ("id", "issueId", "projectId", "fromStatus", "toStatus", "changedAt", "changedBy", "source")
SELECT gen_random_uuid()::text, i."id", i."projectId", NULL, 'DONE', i."updatedAt", NULL, 'BACKFILL'
FROM "Issue" i
WHERE i."status" = 'DONE';
