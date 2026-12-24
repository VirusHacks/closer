-- CreateEnum
CREATE TYPE "NetworkEventType" AS ENUM ('FORECAST_UPDATED', 'RISK_RAISED', 'OPTION_PROPOSED', 'COST_ASSESSED', 'COMMITMENT_ASSESSED', 'STATUS_PUBLISHED', 'DECISION_APPROVED', 'DECISION_REJECTED', 'DECISION_APPLIED', 'DECISION_UNDONE', 'WORK_CHANGED');

-- CreateEnum
CREATE TYPE "NetworkRole" AS ENUM ('DELIVERY', 'OPTIONS', 'COST', 'COMMITMENT', 'STATUS', 'DEVELOPER', 'HUMAN');

-- CreateTable
CREATE TABLE "NetworkEvent" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "chainId" TEXT NOT NULL,
    "causedById" TEXT,
    "type" "NetworkEventType" NOT NULL,
    "source" "NetworkRole" NOT NULL,
    "audience" "DepartmentRole"[],
    "title" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "inputsHash" TEXT NOT NULL,
    "decisionId" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NetworkEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NetworkEvent_projectId_createdAt_idx" ON "NetworkEvent"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "NetworkEvent_chainId_idx" ON "NetworkEvent"("chainId");

-- AddForeignKey
ALTER TABLE "NetworkEvent" ADD CONSTRAINT "NetworkEvent_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
