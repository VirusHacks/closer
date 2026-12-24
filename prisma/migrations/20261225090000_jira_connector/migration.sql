-- Jira connector (additive only)
ALTER TYPE "StatusChangeSource" ADD VALUE IF NOT EXISTS 'JIRA';

ALTER TABLE "Issue" ADD COLUMN "externalSource" TEXT;
ALTER TABLE "Issue" ADD COLUMN "externalKey" TEXT;
ALTER TABLE "Issue" ADD COLUMN "externalUrl" TEXT;
CREATE UNIQUE INDEX "Issue_projectId_externalKey_key" ON "Issue"("projectId", "externalKey");

ALTER TABLE "Sprint" ADD COLUMN "externalId" TEXT;

CREATE TABLE "JiraConnection" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "baseUrl" TEXT NOT NULL,
    "deployment" TEXT NOT NULL,
    "authType" TEXT NOT NULL DEFAULT 'none',
    "email" TEXT,
    "tokenCiphertext" TEXT,
    "jiraProjectKey" TEXT NOT NULL,
    "jql" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'live',
    "replayAt" TIMESTAMP(3),
    "replayShiftedTo" TIMESTAMP(3),
    "currentVersion" TEXT,
    "deferVersionName" TEXT NOT NULL DEFAULT 'Next release',
    "writeBack" BOOLEAN NOT NULL DEFAULT false,
    "hourlyRate" INTEGER NOT NULL DEFAULT 75,
    "webhookSecret" TEXT NOT NULL,
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncStatus" TEXT,
    "lastSyncError" TEXT,
    "lastSyncStats" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JiraConnection_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "JiraConnection_projectId_key" ON "JiraConnection"("projectId");
ALTER TABLE "JiraConnection" ADD CONSTRAINT "JiraConnection_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
