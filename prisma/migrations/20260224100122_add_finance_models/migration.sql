/*
  Warnings:

  - A unique constraint covering the columns `[type,userId]` on the table `Connections` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `updatedAt` to the `Workflows` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ProjectRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');

-- CreateEnum
CREATE TYPE "DepartmentRole" AS ENUM ('DEVELOPER', 'QA_TESTER', 'FINANCE', 'SALES', 'EXECUTIVE', 'PROJECT_MANAGER');

-- CreateEnum
CREATE TYPE "IssueType" AS ENUM ('EPIC', 'STORY', 'TASK', 'BUG', 'SUBTASK');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE');

-- CreateEnum
CREATE TYPE "IssuePriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "SprintStatus" AS ENUM ('PLANNED', 'ACTIVE', 'COMPLETED');

-- CreateEnum
CREATE TYPE "RecommendationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'MODIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RecommendationType" AS ENUM ('REASSIGN_TASK', 'DELAY_TASK', 'SPLIT_TASK', 'ADD_REVIEWER', 'SUGGEST_EXTERNAL', 'REBALANCE_WORKLOAD');

-- CreateEnum
CREATE TYPE "AgentType" AS ENUM ('DEVELOPER', 'MANAGER', 'QA', 'OPTIMIZER', 'SCHEDULER');

-- CreateEnum
CREATE TYPE "AgentStatus" AS ENUM ('ACTIVE', 'IDLE', 'PAUSED', 'DISABLED');

-- CreateEnum
CREATE TYPE "AgentMessageType" AS ENUM ('STATUS_UPDATE', 'HELP_REQUEST', 'TASK_OFFER', 'NEGOTIATION_PROPOSAL', 'NEGOTIATION_RESPONSE', 'APPROVAL_REQUEST', 'APPROVAL_RESPONSE', 'ALERT', 'BROADCAST', 'PLANNING_TRIGGER');

-- CreateEnum
CREATE TYPE "AgentMessageStatus" AS ENUM ('PENDING', 'ACKNOWLEDGED', 'RESOLVED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AgentDecisionType" AS ENUM ('TASK_REASSIGNMENT', 'DEADLINE_EXTENSION', 'HELP_REQUEST', 'WORKLOAD_REBALANCE', 'BLOCKER_ESCALATION', 'REVIEW_ASSIGNMENT', 'SPRINT_REPLANNING', 'BURNOUT_ALERT');

-- CreateEnum
CREATE TYPE "AgentDecisionStatus" AS ENUM ('PROPOSED', 'APPROVED_BY_AGENT', 'PENDING_HUMAN', 'APPROVED_BY_HUMAN', 'REJECTED_BY_HUMAN', 'AUTO_EXECUTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "AutonomyLevel" AS ENUM ('MONITOR', 'SUGGEST', 'NEGOTIATE', 'LOW_RISK', 'FULL_AUTO');

-- CreateEnum
CREATE TYPE "PredictionConfidence" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH');

-- CreateEnum
CREATE TYPE "CommitmentStatus" AS ENUM ('PENDING', 'ON_TRACK', 'AT_RISK', 'DELAYED', 'DELIVERED', 'MISSED');

-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('LABOR', 'SOFTWARE', 'INFRASTRUCTURE', 'CONSULTING', 'TRAINING', 'HARDWARE', 'MARKETING', 'TRAVEL', 'OFFICE', 'MISC');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'REIMBURSED');

-- CreateEnum
CREATE TYPE "AlertType" AS ENUM ('BUDGET_OVERRUN', 'THRESHOLD_WARNING', 'HIGH_BURN_RATE', 'LOW_RUNWAY', 'COST_ANOMALY');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- DropIndex
DROP INDEX "Connections_type_key";

-- AlterTable
ALTER TABLE "Connections" ADD COLUMN     "githubId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "isSuperUser" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Workflows" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "lastRunAt" TIMESTAMP(3),
ADD COLUMN     "successfulRuns" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalRuns" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateTable
CREATE TABLE "GitHub" (
    "id" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "tokenExpiresAt" TIMESTAMP(3),
    "username" TEXT NOT NULL,
    "installationId" INTEGER,
    "appSlug" TEXT,
    "userId" TEXT NOT NULL,

    CONSTRAINT "GitHub_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "description" TEXT,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "ownerId" TEXT NOT NULL,
    "issueCounter" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectSetup" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "teamSize" INTEGER,
    "techStack" TEXT,
    "vision" TEXT,
    "aiInstructions" TEXT,
    "githubRepoUrl" TEXT,
    "githubRepoName" TEXT,
    "githubRepoOwner" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProjectSetup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectMember" (
    "id" TEXT NOT NULL,
    "role" "ProjectRole" NOT NULL DEFAULT 'MEMBER',
    "departmentRole" "DepartmentRole",
    "memberId" TEXT,
    "password" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Sprint" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "status" "SprintStatus" NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "Sprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Issue" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "IssueType" NOT NULL DEFAULT 'TASK',
    "status" "IssueStatus" NOT NULL DEFAULT 'TODO',
    "priority" "IssuePriority" NOT NULL DEFAULT 'MEDIUM',
    "startDate" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,
    "assigneeId" TEXT,
    "reporterId" TEXT NOT NULL,
    "parentId" TEXT,
    "sprintId" TEXT,

    CONSTRAINT "Issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectWorkflow" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "projectId" TEXT NOT NULL,

    CONSTRAINT "ProjectWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStatus" (
    "id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "color" TEXT NOT NULL DEFAULT '#6B7280',
    "positionX" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "positionY" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "workflowId" TEXT NOT NULL,

    CONSTRAINT "WorkflowStatus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowTransition" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "requiresAssignee" BOOLEAN NOT NULL DEFAULT false,
    "requiresComment" BOOLEAN NOT NULL DEFAULT false,
    "workflowId" TEXT NOT NULL,
    "fromStatusId" TEXT NOT NULL,
    "toStatusId" TEXT NOT NULL,
    "allowedRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "WorkflowTransition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DashboardAnalytics" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "monthlySales" JSONB,
    "aovTrend" JSONB,
    "topCountries" JSONB,
    "topProducts" JSONB,
    "topCustomers" JSONB,
    "rfmDistribution" JSONB,
    "revenueByDay" JSONB,
    "revenueByHour" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DashboardAnalytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForecastAnalytics" (
    "id" TEXT NOT NULL,
    "userId" INTEGER NOT NULL,
    "periods" INTEGER NOT NULL DEFAULT 6,
    "revenueForecast" JSONB,
    "aovForecast" JSONB,
    "ordersForecast" JSONB,
    "lastCalculated" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForecastAnalytics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanningCycleSnapshot" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "taskBacklog" JSONB NOT NULL,
    "currentAssignments" JSONB NOT NULL,
    "capacityMap" JSONB NOT NULL,
    "sprintDeadlines" JSONB NOT NULL,
    "costRates" JSONB NOT NULL,
    "overworkIndicators" JSONB NOT NULL,
    "deliveryConfidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cycleType" TEXT NOT NULL DEFAULT 'DAILY',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanningCycleSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Recommendation" (
    "id" TEXT NOT NULL,
    "snapshotId" TEXT NOT NULL,
    "type" "RecommendationType" NOT NULL,
    "status" "RecommendationStatus" NOT NULL DEFAULT 'PENDING',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actionPayload" JSONB NOT NULL,
    "deliveryProbabilityChange" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costImpactPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "burnoutRiskChange" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "impactScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "decidedBy" TEXT,
    "decidedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "modifiedAction" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Recommendation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecommendationOutcome" (
    "id" TEXT NOT NULL,
    "recommendationId" TEXT NOT NULL,
    "actualDeliveryChange" DOUBLE PRECISION,
    "actualCostChange" DOUBLE PRECISION,
    "actualBurnoutChange" DOUBLE PRECISION,
    "taskCompletedOnTime" BOOLEAN,
    "notes" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecommendationOutcome_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceAllocation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sprintId" TEXT,
    "totalCapacityHours" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "allocatedHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "availableHours" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "hourlyRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costThisSprint" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "velocityScore" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "skillTags" TEXT[],
    "burnoutRiskScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "consecutiveOvertimeWeeks" INTEGER NOT NULL DEFAULT 0,
    "averageWeeklyHours" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceConfig" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "deliverySlippageWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.4,
    "costOverrunWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "overworkWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.25,
    "onTimeBonusWeight" DOUBLE PRECISION NOT NULL DEFAULT 0.15,
    "planningCycleType" TEXT NOT NULL DEFAULT 'DAILY',
    "maxChangesPerCycle" INTEGER NOT NULL DEFAULT 5,
    "learningEnabled" BOOLEAN NOT NULL DEFAULT true,
    "burnoutThreshold" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "overworkHoursWeekly" DOUBLE PRECISION NOT NULL DEFAULT 50,
    "idleThresholdPercent" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ResourceConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ResourceAuditLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ResourceAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentProfile" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "agentType" "AgentType" NOT NULL,
    "status" "AgentStatus" NOT NULL DEFAULT 'ACTIVE',
    "currentState" JSONB NOT NULL DEFAULT '{}',
    "memory" JSONB NOT NULL DEFAULT '[]',
    "preferences" JSONB NOT NULL DEFAULT '{}',
    "trustScore" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "decisionsProposed" INTEGER NOT NULL DEFAULT 0,
    "decisionsAccepted" INTEGER NOT NULL DEFAULT 0,
    "totalInteractions" INTEGER NOT NULL DEFAULT 0,
    "lastRunAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "runInterval" INTEGER NOT NULL DEFAULT 600,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentMessage" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "fromAgentId" TEXT NOT NULL,
    "toAgentId" TEXT,
    "messageType" "AgentMessageType" NOT NULL,
    "status" "AgentMessageStatus" NOT NULL DEFAULT 'PENDING',
    "priority" INTEGER NOT NULL DEFAULT 5,
    "subject" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "reasoning" TEXT,
    "threadId" TEXT,
    "parentId" TEXT,
    "expiresAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentDecision" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "decisionType" "AgentDecisionType" NOT NULL,
    "status" "AgentDecisionStatus" NOT NULL DEFAULT 'PROPOSED',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "reasoning" TEXT NOT NULL,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "actionPayload" JSONB NOT NULL,
    "impactEstimate" JSONB NOT NULL DEFAULT '{}',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "wasExecuted" BOOLEAN NOT NULL DEFAULT false,
    "executedAt" TIMESTAMP(3),
    "actualOutcome" JSONB,
    "relatedThreadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryPrediction" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetTitle" TEXT NOT NULL,
    "p50Date" TIMESTAMP(3) NOT NULL,
    "p70Date" TIMESTAMP(3) NOT NULL,
    "p85Date" TIMESTAMP(3) NOT NULL,
    "p90Date" TIMESTAMP(3) NOT NULL,
    "confidence" "PredictionConfidence" NOT NULL,
    "historicalVelocity" DOUBLE PRECISION NOT NULL,
    "currentTeamCapacity" DOUBLE PRECISION NOT NULL,
    "remainingComplexity" DOUBLE PRECISION NOT NULL,
    "dependencyCount" INTEGER NOT NULL DEFAULT 0,
    "criticalPathLength" INTEGER NOT NULL DEFAULT 0,
    "teamBurnoutRisk" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "externalDependencies" INTEGER NOT NULL DEFAULT 0,
    "simulationRuns" INTEGER NOT NULL DEFAULT 10000,
    "simulationMethod" TEXT NOT NULL DEFAULT 'monte_carlo',
    "assumptions" JSONB NOT NULL,
    "bestCase" TIMESTAMP(3) NOT NULL,
    "worstCase" TIMESTAMP(3) NOT NULL,
    "mostLikely" TIMESTAMP(3) NOT NULL,
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryPrediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryCommitment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "commitmentType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "targetTitle" TEXT NOT NULL,
    "description" TEXT,
    "committedDate" TIMESTAMP(3) NOT NULL,
    "committedTo" TEXT NOT NULL,
    "committedBy" TEXT NOT NULL,
    "status" "CommitmentStatus" NOT NULL DEFAULT 'PENDING',
    "actualDelivery" TIMESTAMP(3),
    "daysEarly" INTEGER,
    "initialConfidence" DOUBLE PRECISION NOT NULL,
    "currentConfidence" DOUBLE PRECISION,
    "riskLevel" TEXT NOT NULL DEFAULT 'LOW',
    "riskFactors" JSONB,
    "revenueImpact" DOUBLE PRECISION,
    "penaltyClause" DOUBLE PRECISION,
    "earlyWarningIssued" BOOLEAN NOT NULL DEFAULT false,
    "warningIssuedAt" TIMESTAMP(3),
    "daysBeforeMiss" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryCommitment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryScenario" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "changes" JSONB NOT NULL,
    "originalP70Date" TIMESTAMP(3) NOT NULL,
    "scenarioP70Date" TIMESTAMP(3) NOT NULL,
    "daysSaved" INTEGER NOT NULL,
    "confidenceChange" DOUBLE PRECISION NOT NULL,
    "costImpact" DOUBLE PRECISION,
    "riskImpact" TEXT,
    "createdBy" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryScenario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DependencyChain" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "rootIssueId" TEXT NOT NULL,
    "rootIssueTitle" TEXT NOT NULL,
    "chainLength" INTEGER NOT NULL,
    "totalDaysAtRisk" INTEGER NOT NULL,
    "blockedIssues" JSONB NOT NULL,
    "criticalPath" BOOLEAN NOT NULL DEFAULT false,
    "riskScore" DOUBLE PRECISION NOT NULL,
    "impactRadius" INTEGER NOT NULL,
    "lastAnalyzedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DependencyChain_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VelocitySnapshot" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sprintId" TEXT,
    "weekStart" TIMESTAMP(3) NOT NULL,
    "weekEnd" TIMESTAMP(3) NOT NULL,
    "storyPoints" DOUBLE PRECISION NOT NULL,
    "tasksCompleted" INTEGER NOT NULL,
    "teamSize" INTEGER NOT NULL,
    "avgUtilization" DOUBLE PRECISION NOT NULL,
    "avgBurnout" DOUBLE PRECISION NOT NULL,
    "bugsCreated" INTEGER NOT NULL DEFAULT 0,
    "reworkHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VelocitySnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "totalBudget" DOUBLE PRECISION NOT NULL,
    "laborBudget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expenseBudget" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "contingency" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fiscalPeriod" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "BudgetStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "budgetId" TEXT,
    "category" "ExpenseCategory" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "description" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'PENDING',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostHistory" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "budgetId" TEXT,
    "period" TIMESTAMP(3) NOT NULL,
    "weekNumber" INTEGER,
    "monthNumber" INTEGER,
    "estimatedCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "actualCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "laborCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "expenseCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "variance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "burnRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "utilization" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "efficiency" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CostHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BudgetAlert" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "budgetId" TEXT,
    "type" "AlertType" NOT NULL,
    "severity" "AlertSeverity" NOT NULL,
    "message" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION,
    "currentValue" DOUBLE PRECISION,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedBy" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "triggeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BudgetAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Project_key_key" ON "Project"("key");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectSetup_projectId_key" ON "ProjectSetup"("projectId");

-- CreateIndex
CREATE INDEX "ProjectMember_projectId_idx" ON "ProjectMember"("projectId");

-- CreateIndex
CREATE INDEX "ProjectMember_userId_idx" ON "ProjectMember"("userId");

-- CreateIndex
CREATE INDEX "ProjectMember_memberId_idx" ON "ProjectMember"("memberId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMember_projectId_memberId_key" ON "ProjectMember"("projectId", "memberId");

-- CreateIndex
CREATE INDEX "Sprint_projectId_idx" ON "Sprint"("projectId");

-- CreateIndex
CREATE INDEX "Sprint_status_idx" ON "Sprint"("status");

-- CreateIndex
CREATE INDEX "Issue_projectId_idx" ON "Issue"("projectId");

-- CreateIndex
CREATE INDEX "Issue_assigneeId_idx" ON "Issue"("assigneeId");

-- CreateIndex
CREATE INDEX "Issue_status_idx" ON "Issue"("status");

-- CreateIndex
CREATE INDEX "Issue_sprintId_idx" ON "Issue"("sprintId");

-- CreateIndex
CREATE INDEX "Issue_dueDate_idx" ON "Issue"("dueDate");

-- CreateIndex
CREATE UNIQUE INDEX "Issue_projectId_number_key" ON "Issue"("projectId", "number");

-- CreateIndex
CREATE INDEX "ProjectWorkflow_projectId_idx" ON "ProjectWorkflow"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectWorkflow_projectId_name_key" ON "ProjectWorkflow"("projectId", "name");

-- CreateIndex
CREATE INDEX "WorkflowStatus_workflowId_idx" ON "WorkflowStatus"("workflowId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStatus_workflowId_status_key" ON "WorkflowStatus"("workflowId", "status");

-- CreateIndex
CREATE INDEX "WorkflowTransition_workflowId_idx" ON "WorkflowTransition"("workflowId");

-- CreateIndex
CREATE INDEX "WorkflowTransition_fromStatusId_idx" ON "WorkflowTransition"("fromStatusId");

-- CreateIndex
CREATE INDEX "WorkflowTransition_toStatusId_idx" ON "WorkflowTransition"("toStatusId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowTransition_workflowId_fromStatusId_toStatusId_key" ON "WorkflowTransition"("workflowId", "fromStatusId", "toStatusId");

-- CreateIndex
CREATE UNIQUE INDEX "DashboardAnalytics_userId_key" ON "DashboardAnalytics"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ForecastAnalytics_userId_key" ON "ForecastAnalytics"("userId");

-- CreateIndex
CREATE INDEX "PlanningCycleSnapshot_projectId_idx" ON "PlanningCycleSnapshot"("projectId");

-- CreateIndex
CREATE INDEX "PlanningCycleSnapshot_createdAt_idx" ON "PlanningCycleSnapshot"("createdAt");

-- CreateIndex
CREATE INDEX "Recommendation_snapshotId_idx" ON "Recommendation"("snapshotId");

-- CreateIndex
CREATE INDEX "Recommendation_status_idx" ON "Recommendation"("status");

-- CreateIndex
CREATE INDEX "Recommendation_type_idx" ON "Recommendation"("type");

-- CreateIndex
CREATE INDEX "RecommendationOutcome_recommendationId_idx" ON "RecommendationOutcome"("recommendationId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_projectId_idx" ON "ResourceAllocation"("projectId");

-- CreateIndex
CREATE INDEX "ResourceAllocation_userId_idx" ON "ResourceAllocation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceAllocation_projectId_userId_sprintId_key" ON "ResourceAllocation"("projectId", "userId", "sprintId");

-- CreateIndex
CREATE UNIQUE INDEX "ResourceConfig_projectId_key" ON "ResourceConfig"("projectId");

-- CreateIndex
CREATE INDEX "ResourceConfig_projectId_idx" ON "ResourceConfig"("projectId");

-- CreateIndex
CREATE INDEX "ResourceAuditLog_projectId_idx" ON "ResourceAuditLog"("projectId");

-- CreateIndex
CREATE INDEX "ResourceAuditLog_createdAt_idx" ON "ResourceAuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "ResourceAuditLog_action_idx" ON "ResourceAuditLog"("action");

-- CreateIndex
CREATE INDEX "AgentProfile_projectId_idx" ON "AgentProfile"("projectId");

-- CreateIndex
CREATE INDEX "AgentProfile_userId_idx" ON "AgentProfile"("userId");

-- CreateIndex
CREATE INDEX "AgentProfile_status_idx" ON "AgentProfile"("status");

-- CreateIndex
CREATE UNIQUE INDEX "AgentProfile_projectId_userId_agentType_key" ON "AgentProfile"("projectId", "userId", "agentType");

-- CreateIndex
CREATE INDEX "AgentMessage_projectId_idx" ON "AgentMessage"("projectId");

-- CreateIndex
CREATE INDEX "AgentMessage_fromAgentId_idx" ON "AgentMessage"("fromAgentId");

-- CreateIndex
CREATE INDEX "AgentMessage_toAgentId_idx" ON "AgentMessage"("toAgentId");

-- CreateIndex
CREATE INDEX "AgentMessage_threadId_idx" ON "AgentMessage"("threadId");

-- CreateIndex
CREATE INDEX "AgentMessage_messageType_idx" ON "AgentMessage"("messageType");

-- CreateIndex
CREATE INDEX "AgentMessage_status_idx" ON "AgentMessage"("status");

-- CreateIndex
CREATE INDEX "AgentMessage_createdAt_idx" ON "AgentMessage"("createdAt");

-- CreateIndex
CREATE INDEX "AgentDecision_projectId_idx" ON "AgentDecision"("projectId");

-- CreateIndex
CREATE INDEX "AgentDecision_agentId_idx" ON "AgentDecision"("agentId");

-- CreateIndex
CREATE INDEX "AgentDecision_decisionType_idx" ON "AgentDecision"("decisionType");

-- CreateIndex
CREATE INDEX "AgentDecision_status_idx" ON "AgentDecision"("status");

-- CreateIndex
CREATE INDEX "AgentDecision_createdAt_idx" ON "AgentDecision"("createdAt");

-- CreateIndex
CREATE INDEX "DeliveryPrediction_projectId_idx" ON "DeliveryPrediction"("projectId");

-- CreateIndex
CREATE INDEX "DeliveryPrediction_targetId_idx" ON "DeliveryPrediction"("targetId");

-- CreateIndex
CREATE INDEX "DeliveryPrediction_targetType_idx" ON "DeliveryPrediction"("targetType");

-- CreateIndex
CREATE INDEX "DeliveryPrediction_validUntil_idx" ON "DeliveryPrediction"("validUntil");

-- CreateIndex
CREATE INDEX "DeliveryCommitment_projectId_idx" ON "DeliveryCommitment"("projectId");

-- CreateIndex
CREATE INDEX "DeliveryCommitment_status_idx" ON "DeliveryCommitment"("status");

-- CreateIndex
CREATE INDEX "DeliveryCommitment_committedDate_idx" ON "DeliveryCommitment"("committedDate");

-- CreateIndex
CREATE INDEX "DeliveryCommitment_riskLevel_idx" ON "DeliveryCommitment"("riskLevel");

-- CreateIndex
CREATE INDEX "DeliveryScenario_projectId_idx" ON "DeliveryScenario"("projectId");

-- CreateIndex
CREATE INDEX "DeliveryScenario_isActive_idx" ON "DeliveryScenario"("isActive");

-- CreateIndex
CREATE INDEX "DependencyChain_projectId_idx" ON "DependencyChain"("projectId");

-- CreateIndex
CREATE INDEX "DependencyChain_rootIssueId_idx" ON "DependencyChain"("rootIssueId");

-- CreateIndex
CREATE INDEX "DependencyChain_criticalPath_idx" ON "DependencyChain"("criticalPath");

-- CreateIndex
CREATE INDEX "VelocitySnapshot_projectId_idx" ON "VelocitySnapshot"("projectId");

-- CreateIndex
CREATE INDEX "VelocitySnapshot_weekStart_idx" ON "VelocitySnapshot"("weekStart");

-- CreateIndex
CREATE INDEX "Budget_projectId_idx" ON "Budget"("projectId");

-- CreateIndex
CREATE INDEX "Budget_startDate_idx" ON "Budget"("startDate");

-- CreateIndex
CREATE INDEX "Budget_status_idx" ON "Budget"("status");

-- CreateIndex
CREATE INDEX "Expense_projectId_idx" ON "Expense"("projectId");

-- CreateIndex
CREATE INDEX "Expense_budgetId_idx" ON "Expense"("budgetId");

-- CreateIndex
CREATE INDEX "Expense_date_idx" ON "Expense"("date");

-- CreateIndex
CREATE INDEX "Expense_category_idx" ON "Expense"("category");

-- CreateIndex
CREATE INDEX "CostHistory_projectId_idx" ON "CostHistory"("projectId");

-- CreateIndex
CREATE INDEX "CostHistory_budgetId_idx" ON "CostHistory"("budgetId");

-- CreateIndex
CREATE INDEX "CostHistory_period_idx" ON "CostHistory"("period");

-- CreateIndex
CREATE INDEX "BudgetAlert_projectId_idx" ON "BudgetAlert"("projectId");

-- CreateIndex
CREATE INDEX "BudgetAlert_budgetId_idx" ON "BudgetAlert"("budgetId");

-- CreateIndex
CREATE INDEX "BudgetAlert_resolved_idx" ON "BudgetAlert"("resolved");

-- CreateIndex
CREATE INDEX "BudgetAlert_severity_idx" ON "BudgetAlert"("severity");

-- CreateIndex
CREATE UNIQUE INDEX "Connections_type_userId_key" ON "Connections"("type", "userId");

-- AddForeignKey
ALTER TABLE "GitHub" ADD CONSTRAINT "GitHub_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("clerkId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Connections" ADD CONSTRAINT "Connections_githubId_fkey" FOREIGN KEY ("githubId") REFERENCES "GitHub"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("clerkId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectSetup" ADD CONSTRAINT "ProjectSetup_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("clerkId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sprint" ADD CONSTRAINT "Sprint_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("clerkId") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("clerkId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Issue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "Sprint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectWorkflow" ADD CONSTRAINT "ProjectWorkflow_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStatus" ADD CONSTRAINT "WorkflowStatus_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "ProjectWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "ProjectWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_fromStatusId_fkey" FOREIGN KEY ("fromStatusId") REFERENCES "WorkflowStatus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowTransition" ADD CONSTRAINT "WorkflowTransition_toStatusId_fkey" FOREIGN KEY ("toStatusId") REFERENCES "WorkflowStatus"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanningCycleSnapshot" ADD CONSTRAINT "PlanningCycleSnapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_snapshotId_fkey" FOREIGN KEY ("snapshotId") REFERENCES "PlanningCycleSnapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecommendationOutcome" ADD CONSTRAINT "RecommendationOutcome_recommendationId_fkey" FOREIGN KEY ("recommendationId") REFERENCES "Recommendation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAllocation" ADD CONSTRAINT "ResourceAllocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceConfig" ADD CONSTRAINT "ResourceConfig_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ResourceAuditLog" ADD CONSTRAINT "ResourceAuditLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentProfile" ADD CONSTRAINT "AgentProfile_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_fromAgentId_fkey" FOREIGN KEY ("fromAgentId") REFERENCES "AgentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_toAgentId_fkey" FOREIGN KEY ("toAgentId") REFERENCES "AgentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentMessage" ADD CONSTRAINT "AgentMessage_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "AgentMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentDecision" ADD CONSTRAINT "AgentDecision_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentDecision" ADD CONSTRAINT "AgentDecision_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AgentProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryPrediction" ADD CONSTRAINT "DeliveryPrediction_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryCommitment" ADD CONSTRAINT "DeliveryCommitment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryScenario" ADD CONSTRAINT "DeliveryScenario_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DependencyChain" ADD CONSTRAINT "DependencyChain_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VelocitySnapshot" ADD CONSTRAINT "VelocitySnapshot_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VelocitySnapshot" ADD CONSTRAINT "VelocitySnapshot_sprintId_fkey" FOREIGN KEY ("sprintId") REFERENCES "Sprint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Budget" ADD CONSTRAINT "Budget_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostHistory" ADD CONSTRAINT "CostHistory_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostHistory" ADD CONSTRAINT "CostHistory_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetAlert" ADD CONSTRAINT "BudgetAlert_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BudgetAlert" ADD CONSTRAINT "BudgetAlert_budgetId_fkey" FOREIGN KEY ("budgetId") REFERENCES "Budget"("id") ON DELETE SET NULL ON UPDATE CASCADE;
