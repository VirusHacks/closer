'use client'

import React, { useState, useTransition } from 'react'
import {
  Bot,
  Play,
  Pause,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Shield,
  Zap,
  Activity,
  Users,
  AlertTriangle,
  Clock,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  ChevronDown,
  ChevronRight,
  Send,
  Brain,
  Target,
  Loader2,
  DollarSign,
  TrendingDown,
  TrendingUp,
  HeartPulse,
  Gauge,
  Sparkles,
  CircleDollarSign,
  ArrowDownRight,
  ArrowUpRight,
  Lightbulb,
  PieChart,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import {
  triggerPlanningCycle,
  handleDecisionReview,
  toggleAgentStatus,
  triggerAgentThink,
  runCostOptimizationAnalysis,
} from '../_actions/agent-actions'
import type { CostEstimationData, SprintHealthData } from '../_actions/agent-actions'
import type { AgentDecisionStatus } from '@prisma/client'
import { Progress } from '@/components/ui/progress'

// ==========================================
// Types
// ==========================================

type AgentProfile = {
  id: string
  userId: string
  agentType: string
  status: string
  trustScore: number
  decisionsProposed: number
  decisionsAccepted: number
  totalInteractions: number
  lastRunAt: string | null
  currentState: Record<string, unknown>
  createdAt: string
}

type ActivityItem = {
  id: string
  type: 'message'
  timestamp: string
  fromAgent: { id: string; type: string; userId: string }
  toAgent: { id: string; type: string; userId: string } | null
  messageType: string
  subject: string
  payload: Record<string, unknown>
  status: string
  priority: number
  threadId: string | null
}

type PendingApproval = {
  id: string
  agentId: string
  agentType: string
  agentUserId: string
  decisionType: string
  status: AgentDecisionStatus
  title: string
  description: string
  reasoning: string
  confidence: number
  actionPayload: Record<string, unknown>
  impactEstimate: Record<string, unknown>
  createdAt: string
}

type DecidedItem = {
  id: string
  agentType: string
  decisionType: string
  status: AgentDecisionStatus
  title: string
  confidence: number
  reviewedBy: string | null
  reviewedAt: string | null
  createdAt: string
}

type DashboardData = {
  agents: AgentProfile[]
  activityFeed: ActivityItem[]
  pendingApprovals: PendingApproval[]
  decidedHistory: DecidedItem[]
  messageTypeStats: Record<string, number>
  summary: {
    totalAgents: number
    activeAgents: number
    pendingApprovalCount: number
    totalMessages: number
    avgTrustScore: number
  }
}

type Props = {
  data: DashboardData
  projectId: string
  costData: CostEstimationData | null
  healthData: SprintHealthData | null
}

// ==========================================
// Helper Functions
// ==========================================

const agentTypeConfig: Record<string, { icon: React.ElementType; color: string; label: string }> = {
  DEVELOPER: { icon: Users, color: 'text-white opacity-80', label: 'Developer' },
  MANAGER: { icon: Shield, color: 'text-white opacity-80', label: 'Manager' },
  OPTIMIZER: { icon: Target, color: 'text-white opacity-80', label: 'Optimizer' },
  QA: { icon: CheckCircle2, color: 'text-white opacity-80', label: 'QA' },
  SCHEDULER: { icon: Clock, color: 'text-white opacity-80', label: 'Scheduler' },
}

const messageTypeColors: Record<string, string> = {
  HELP_REQUEST: 'bg-white/15 text-white opacity-100 font-bold border-white/40',
  TASK_OFFER: 'bg-white/10 text-white opacity-80 font-semibold border-white/30',
  NEGOTIATION_PROPOSAL: 'bg-white/10 text-white opacity-70 font-semibold border-white/30',
  NEGOTIATION_RESPONSE: 'bg-white/10 text-white opacity-70 font-semibold border-white/30',
  STATUS_UPDATE: 'bg-white/5 text-white opacity-60 border-white/20',
  ALERT: 'bg-white/15 text-white opacity-100 font-bold border-2 border-white/40',
  BROADCAST: 'bg-white/10 text-white opacity-70 font-semibold border-white/30',
  APPROVAL_REQUEST: 'bg-white/12 text-white opacity-80 font-semibold border-white/35',
  APPROVAL_RESPONSE: 'bg-white/10 text-white opacity-70 font-semibold border-white/30',
  PLANNING_TRIGGER: 'bg-white/12 text-white opacity-80 font-semibold border-white/35',
}

function timeAgo(dateStr: string): string {
  const now = Date.now()
  const past = new Date(dateStr).getTime()
  const diffMs = now - past
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return 'just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

// ==========================================
// Main Dashboard Component
// ==========================================

export default function AgentDashboardClient({ data, projectId, costData, healthData }: Props) {
  const [isPending, startTransition] = useTransition()
  const [expandedDecision, setExpandedDecision] = useState<string | null>(null)
  const [cycleRunning, setCycleRunning] = useState(false)
  const [aiAnalysis, setAiAnalysis] = useState<{ analysis: string; suggestions: { title: string; impact: string; effort: string; saving: string }[] } | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'agents' | 'cost' | 'health'>('agents')

  const handlePlanningCycle = () => {
    console.log('[CLIENT] handlePlanningCycle called, projectId:', projectId)
    setCycleRunning(true)
    startTransition(async () => {
      try {
        console.log('[CLIENT] Calling triggerPlanningCycle...')
        const result = await triggerPlanningCycle(projectId)
        console.log('[CLIENT] Result:', result)
        if (result.error) {
          toast.error('Task assignment failed', { description: result.error })
        } else if (result.results && result.results.length > 0) {
          const totalActions = result.results.reduce((sum, r) => sum + (r.actionsCount || 0), 0)
          const errors = result.results.filter(r => r.error).length
          toast.success(`Task assignment complete!`, {
            description: `${totalActions} tasks analyzed${errors > 0 ? `, ${errors} needs attention` : ''}. Refreshing...`,
            duration: 5000,
          })
          // Reload to show new data
          setTimeout(() => window.location.reload(), 1500)
        } else {
          toast.info('Analysis complete', {
            description: 'No new task assignments needed.',
          })
        }
      } catch (err: any) {
        console.error('[CLIENT] Error:', err)
        toast.error('Failed to assign tasks', { description: err.message })
      } finally {
        setCycleRunning(false)
      }
    })
  }

  const handleApprove = (decisionId: string) => {
    startTransition(async () => {
      try {
        await handleDecisionReview(decisionId, true)
        toast.success('Task approved')
      } catch {
        toast.error('Failed to approve')
      }
    })
  }

  const handleReject = (decisionId: string) => {
    startTransition(async () => {
      try {
        await handleDecisionReview(decisionId, false)
        toast.success('Task rejected')
      } catch {
        toast.error('Failed to reject')
      }
    })
  }

  const handleToggleAgent = (agentId: string) => {
    startTransition(async () => {
      try {
        const result = await toggleAgentStatus(agentId)
        toast.success(`Member ${result.status === 'ACTIVE' ? 'activated' : 'paused'}`)
      } catch {
        toast.error('Failed to update status')
      }
    })
  }

  const handleRunAgent = (agentId: string) => {
    startTransition(async () => {
      try {
        await triggerAgentThink(agentId, projectId)
        toast.success('Task assignment initiated')
      } catch {
        toast.error('Failed to assign tasks')
      }
    })
  }

  const handleRunCostAI = () => {
    setAiLoading(true)
    startTransition(async () => {
      try {
        const result = await runCostOptimizationAnalysis(projectId)
        setAiAnalysis(result)
        if (result.error) {
          toast.error('Budget analysis incomplete', { description: result.error })
        } else {
          toast.success('Budget analysis complete')
        }
      } catch (err: any) {
        toast.error('Failed to analyze budget', { description: err.message })
      } finally {
        setAiLoading(false)
      }
    })
  }

  return (
    <div className="px-6 py-6 space-y-6 max-w-[1400px] mx-auto w-full">
      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard
          icon={Users}
          label="Team Members"
          value={`${data.summary.activeAgents}/${data.summary.totalAgents}`}
          color="text-white opacity-80"
        />
        <StatCard
          icon={CheckCircle2}
          label="Tasks Automated"
          value={data.summary.totalMessages}
          color="text-white opacity-80"
        />
        <StatCard
          icon={AlertTriangle}
          label="Needs Review"
          value={data.summary.pendingApprovalCount}
          color={data.summary.pendingApprovalCount > 0 ? 'text-white opacity-100 font-bold' : 'text-muted-foreground'}
        />
        <StatCard
          icon={TrendingUp}
          label="Team Status"
          value={`${(data.summary.avgTrustScore * 100).toFixed(0)}%`}
          color="text-white opacity-80"
        />
        <div className="flex items-center">
          <Button
            onClick={handlePlanningCycle}
            disabled={isPending || cycleRunning}
            className="w-full h-full min-h-[72px] bg-white/15 hover:bg-white/20 border-2 border-white/40 text-white shadow-lg disabled:opacity-70"
          >
            <div className="flex flex-col items-center gap-1">
              {cycleRunning ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="text-xs font-medium">Analyzing...</span>
                </>
              ) : (
                <>
                  <Zap className="h-5 w-5" />
                  <span className="text-xs font-medium">Smart Assign</span>
                </>
              )}
            </div>
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 p-1 bg-muted/50 rounded-lg w-fit">
        {([
          { key: 'agents' as const, label: 'Team Overview', icon: Users },
          { key: 'cost' as const, label: 'Budget & Costs', icon: DollarSign },
          { key: 'health' as const, label: 'Project Status', icon: HeartPulse },
        ]).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-xs font-medium transition-all ${activeTab === tab.key
                ? 'bg-background shadow-sm text-foreground'
                : 'text-muted-foreground hover:text-foreground'
              }`}
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* AGENTS TAB */}
      {activeTab === 'agents' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Agent Roster + Approval Queue */}
          <div className="lg:col-span-1 space-y-6">
            {/* Agent Roster */}
            <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Users className="h-4 w-4 text-white opacity-80" />
                  Team Members
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.agents.map(agent => (
                  <AgentCard
                    key={agent.id}
                    agent={agent}
                    onToggle={handleToggleAgent}
                    onRun={handleRunAgent}
                    isPending={isPending}
                  />
                ))}
                {data.agents.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    No team members added yet
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Message Stats */}
            <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Activity className="h-4 w-4 text-white opacity-80" />
                  Activity Summary
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {Object.entries(data.messageTypeStats).map(([type, count]) => (
                    <div key={type} className="flex items-center justify-between">
                      <Badge
                        variant="outline"
                        className={`text-[10px] ${messageTypeColors[type] ?? 'bg-muted'}`}
                      >
                        {type.replace(/_/g, ' ')}
                      </Badge>
                      <span className="text-xs font-mono text-muted-foreground">{count}</span>
                    </div>
                  ))}
                  {Object.keys(data.messageTypeStats).length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-2">
                      No activity yet
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Center: Activity Feed */}
          <div className="lg:col-span-1">
            <Card className="border-border/50 bg-card/50 backdrop-blur-sm h-full">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-white opacity-80" />
                  Recent Activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                  {data.activityFeed.map(item => (
                    <ActivityFeedItem key={item.id} item={item} />
                  ))}
                  {data.activityFeed.length === 0 && (
                    <div className="text-center py-12 space-y-3">
                      <MessageSquare className="h-8 w-8 text-muted-foreground/30 mx-auto" />
                      <div>
                        <p className="text-sm font-medium text-muted-foreground mb-1">
                          No activity yet
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Click "Smart Assign" to automatically distribute tasks
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right: Approval Queue + Decision History */}
          <div className="lg:col-span-1 space-y-6">
            {/* Pending Approvals */}
            <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <Clock className="h-4 w-4 text-white opacity-80" />
                  Pending Review
                  {data.pendingApprovals.length > 0 && (
                    <Badge variant="destructive" className="ml-auto text-[10px]">
                      {data.pendingApprovals.length}
                    </Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.pendingApprovals.map(decision => (
                  <DecisionCard
                    key={decision.id}
                    decision={decision}
                    expanded={expandedDecision === decision.id}
                    onToggle={() =>
                      setExpandedDecision(
                        expandedDecision === decision.id ? null : decision.id
                      )
                    }
                    onApprove={() => handleApprove(decision.id)}
                    onReject={() => handleReject(decision.id)}
                    isPending={isPending}
                  />
                ))}
                {data.pendingApprovals.length === 0 && (
                  <div className="text-center py-8  space-y-2">
                    <CheckCircle2 className="h-6 w-6 text-white/30 mx-auto" />
                    <p className="text-xs text-muted-foreground">
                      All tasks reviewed
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Decision History */}
            <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <RotateCcw className="h-4 w-4 text-muted-foreground" />
                  Decision History
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {data.decidedHistory.map(d => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 py-1.5 border-b border-border/30 last:border-0"
                    >
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate">{d.title}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {d.agentType} · {d.decisionType.replace(/_/g, ' ')} · {timeAgo(d.createdAt)}
                        </p>
                      </div>
                      <DecisionStatusBadge status={d.status} />
                    </div>
                  ))}
                  {data.decidedHistory.length === 0 && (
                    <p className="text-xs text-muted-foreground text-center py-4">
                      No decisions yet
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* COST OPTIMIZATION TAB */}
      {activeTab === 'cost' && (
        <CostOptimizationPanel
          costData={costData}
          aiAnalysis={aiAnalysis}
          aiLoading={aiLoading}
          onRunAI={handleRunCostAI}
          isPending={isPending}
        />
      )}

      {/* SPRINT HEALTH TAB */}
      {activeTab === 'health' && (
        <SprintHealthPanel healthData={healthData} />
      )}
    </div>
  )
}

// ==========================================
// Cost Optimization Panel
// ==========================================

function CostOptimizationPanel({
  costData,
  aiAnalysis,
  aiLoading,
  onRunAI,
  isPending,
}: {
  costData: CostEstimationData | null
  aiAnalysis: { analysis: string; suggestions: { title: string; impact: string; effort: string; saving: string }[] } | null
  aiLoading: boolean
  onRunAI: () => void
  isPending: boolean
}) {
  if (!costData) {
    return (
      <div className="text-center py-16 space-y-3">
        <DollarSign className="h-12 w-12 text-muted-foreground/30 mx-auto" />
        <div>
          <p className="text-sm font-medium text-muted-foreground mb-1">Budget tracking not set up yet</p>
          <p className="text-xs text-muted-foreground">Add team member rates to track project costs</p>
        </div>
      </div>
    )
  }

  const isOverBudget = costData.projectedTotal > costData.totalTeamCostPerSprint * 1.1
  const overrunPercent = costData.totalTeamCostPerSprint > 0
    ? Math.round(((costData.projectedTotal / costData.totalTeamCostPerSprint) - 1) * 100)
    : 0

  return (
    <div className="space-y-6">
      {/* Cost KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 rounded-md bg-white/10">
                <CircleDollarSign className="h-4 w-4 text-white opacity-80" />
              </div>
              <span className="text-xs text-muted-foreground">Project Budget</span>
            </div>
            <p className="text-xl font-bold">${costData.totalTeamCostPerSprint.toLocaleString()}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Used: ${costData.spentSoFar.toLocaleString()}
            </p>
          </CardContent>
        </Card>

        <Card className={`border-border/50 backdrop-blur-sm ${isOverBudget ? 'bg-white/10 border-2 border-white/40' : 'bg-card/50'}`}>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className={`p-1.5 rounded-md ${isOverBudget ? 'bg-white/15' : 'bg-white/10'}`}>
                <TrendingUp className={`h-4 w-4 ${isOverBudget ? 'text-white opacity-100 font-bold' : 'text-white opacity-80'}`} />
              </div>
              <span className="text-xs text-muted-foreground">Projected Total</span>
            </div>
            <p className="text-xl font-bold">${costData.projectedTotal.toLocaleString()}</p>
            {isOverBudget && (
              <p className="text-[10px] text-white opacity-100 font-bold mt-1 flex items-center gap-1">
                <ArrowUpRight className="h-3 w-3" />
                {overrunPercent}% over plan
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 rounded-md bg-white/10">
                <Activity className="h-4 w-4 text-white opacity-80" />
              </div>
              <span className="text-xs text-muted-foreground">Daily Spend</span>
            </div>
            <p className="text-xl font-bold">${costData.burnRate.toLocaleString()}<span className="text-xs text-muted-foreground font-normal">/day</span></p>
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-1.5 rounded-md bg-white/10">
                <PieChart className="h-4 w-4 text-white opacity-80" />
              </div>
              <span className="text-xs text-muted-foreground">Tasks per $1K</span>
            </div>
            <p className="text-xl font-bold">{costData.costEfficiency}<span className="text-xs text-muted-foreground font-normal"> tasks</span></p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Team Cost Breakdown */}
        <Card className="lg:col-span-1 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-white opacity-80" />
              Team Cost Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {costData.memberCosts.map((m) => {
                const pct = costData.totalTeamCostPerSprint > 0
                  ? Math.round((m.cost / costData.totalTeamCostPerSprint) * 100)
                  : 0
                return (
                  <div key={m.userId} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium truncate max-w-[120px]">{m.userName}</span>
                      <span className="text-xs font-mono text-muted-foreground">${m.cost.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-muted/50 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-white opacity-70"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-muted-foreground w-8 text-right">{pct}%</span>
                    </div>
                    <div className="flex gap-3 text-[10px] text-muted-foreground">
                      <span>${m.hourlyRate}/hr</span>
                      <span>{m.allocatedHours}h allocated</span>
                      <span>{m.tasksCompleted} done</span>
                    </div>
                  </div>
                )
              })}
              {costData.memberCosts.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">No team members</p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Savings Opportunities */}
        <Card className="lg:col-span-1 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-white opacity-80" />
              Savings Opportunities
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {costData.costSavingOpportunities.map((opp, i) => (
                <div
                  key={i}
                  className="p-3 rounded-lg border border-white/30 bg-white/10 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Badge variant="outline" className="text-[9px] px-1.5 py-0 bg-white/10 text-white opacity-80 border-white/30">
                        {opp.type}
                      </Badge>
                      <span className="text-xs font-medium">{opp.title}</span>
                    </div>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{opp.description}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-white opacity-100 font-bold flex items-center gap-1">
                      <ArrowDownRight className="h-3 w-3" />
                      Save ~${Math.round(opp.potentialSaving).toLocaleString()}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {Math.round(opp.confidence * 100)}% confidence
                    </span>
                  </div>
                </div>
              ))}
              {costData.costSavingOpportunities.length === 0 && (
                <div className="text-center py-6 space-y-2">
                  <CheckCircle2 className="h-6 w-6 text-white/30 mx-auto" />
                  <p className="text-xs text-muted-foreground">Costs are optimized!</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* AI Cost Analysis */}
        <Card className="lg:col-span-1 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-white opacity-80" />
              AI Cost Optimizer
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button
              onClick={onRunAI}
              disabled={isPending || aiLoading}
              size="sm"
              className="w-full bg-white/15 hover:bg-white/20 border-2 border-white/40 text-white font-bold"
            >
              {aiLoading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                  Analyzing budget...
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5 mr-2" />
                  Optimize Budget
                </>
              )}
            </Button>

            {aiAnalysis && (
              <div className="space-y-3">
                <div className="p-3 rounded-lg bg-muted/30 border border-border/30">
                  <p className="text-xs text-foreground/80 leading-relaxed">{aiAnalysis.analysis}</p>
                </div>

                {aiAnalysis.suggestions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Smart Suggestions</p>
                    {aiAnalysis.suggestions.map((s, i) => (
                      <div key={i} className="p-2.5 rounded-lg border border-white/30 bg-white/10 space-y-1">
                        <div className="flex items-center gap-2">
                          <Lightbulb className="h-3 w-3 text-white opacity-80 flex-shrink-0" />
                          <span className="text-xs font-medium">{s.title}</span>
                        </div>
                        <div className="flex gap-3 text-[10px] text-muted-foreground pl-5">
                          <span>Impact: <span className={s.impact === 'High' ? 'text-white opacity-100 font-bold' : s.impact === 'Medium' ? 'text-white opacity-70 font-semibold' : 'text-muted-foreground'}>{s.impact}</span></span>
                          <span>Effort: {s.effort}</span>
                          <span className="text-white opacity-100 font-bold">{s.saving}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {!aiAnalysis && !aiLoading && (
              <p className="text-xs text-muted-foreground text-center py-4">
                Get smart suggestions to optimize your project budget
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

// ==========================================
// Sprint Health Diagnostic Panel
// ==========================================

function SprintHealthPanel({ healthData }: { healthData: SprintHealthData | null }) {
  if (!healthData) {
    return (
      <div className="text-center py-16 space-y-3">
        <HeartPulse className="h-12 w-12 text-muted-foreground/30 mx-auto" />
        <div>
          <p className="text-sm font-medium text-muted-foreground mb-1">Project status not available</p>
          <p className="text-xs text-muted-foreground">Complete a few tasks to see project health insights</p>
        </div>
      </div>
    )
  }

  const scoreColor = 'text-white'
  const scoreOpacity =
    healthData.overallScore >= 70
      ? 'opacity-100'
      : healthData.overallScore >= 40
        ? 'opacity-70'
        : 'opacity-100'
  const scoreFontWeight =
    healthData.overallScore >= 70
      ? 'font-bold'
      : healthData.overallScore >= 40
        ? 'font-semibold'
        : 'font-bold'

  const scoreGradient = 'from-white/20 to-white/10'

  const statusColors = {
    healthy: 'bg-white/10 text-white opacity-100 font-bold border-white/40',
    warning: 'bg-white/10 text-white opacity-70 font-semibold border-white/30',
    critical: 'bg-white/15 text-white opacity-100 font-bold border-2 border-white/50',
  }

  const severityColors = {
    low: 'bg-white/5 text-white opacity-40 font-light border-white/20',
    medium: 'bg-white/10 text-white opacity-60 font-normal border-white/30',
    high: 'bg-white/12 text-white opacity-80 font-semibold border-white/35',
    critical: 'bg-white/15 text-white opacity-100 font-bold border-2 border-white/40',
  }

  return (
    <div className="space-y-6">
      {/* Overall Health Score */}
      <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center gap-8">
            {/* Score Circle */}
            <div className="flex-shrink-0 relative">
              <div className={`w-28 h-28 rounded-full flex items-center justify-center bg-gradient-to-br ${scoreGradient} p-[3px]`}>
                <div className="w-full h-full rounded-full bg-background flex flex-col items-center justify-center">
                  <span className={`text-3xl ${scoreColor} ${scoreOpacity} ${scoreFontWeight}`}>{healthData.overallScore}</span>
                  <span className="text-[10px] text-muted-foreground">/ 100</span>
                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="flex-1 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Project Health</h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {healthData.overallScore >= 70
                    ? 'Project is on track with healthy progress.'
                    : healthData.overallScore >= 40
                      ? 'Some areas need attention to stay on track.'
                      : 'Project needs immediate attention — critical issues detected.'}
                </p>
              </div>

              {/* Quick dimension overview */}
              <div className="flex flex-wrap gap-2">
                {healthData.dimensions.map((dim) => (
                  <Badge
                    key={dim.name}
                    variant="outline"
                    className={`text-[10px] px-2 py-0.5 ${statusColors[dim.status]}`}
                  >
                    {dim.name}: {dim.score}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Health Dimensions */}
        <Card className="lg:col-span-2 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Gauge className="h-4 w-4 text-white opacity-80" />
              Project Metrics
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {healthData.dimensions.map((dim) => {
                const barOpacity =
                  dim.status === 'healthy'
                    ? 'opacity-100'
                    : dim.status === 'warning'
                      ? 'opacity-70'
                      : 'opacity-100'
                const barBorder =
                  dim.status === 'critical' ? 'border-2' : ''
                return (
                  <div key={dim.name} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium">{dim.name}</span>
                        <Badge
                          variant="outline"
                          className={`text-[9px] px-1.5 py-0 capitalize ${statusColors[dim.status]}`}
                        >
                          {dim.status}
                        </Badge>
                      </div>
                      <span className="text-xs font-mono font-bold">{dim.score}</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted/50 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 bg-white ${barOpacity} ${barBorder}`}
                        style={{ width: `${dim.score}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-muted-foreground">{dim.details}</p>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Risk Factors + Recommendations */}
        <div className="space-y-6">
          {/* Risk Factors */}
          <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-white opacity-80" />
                Attention Needed
                {healthData.riskFactors.length > 0 && (
                  <Badge variant="destructive" className="ml-auto text-[10px]">
                    {healthData.riskFactors.length}
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {healthData.riskFactors.map((risk, i) => (
                  <div key={i} className="p-2.5 rounded-lg border border-border/30 bg-background/30 space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`text-[9px] px-1.5 py-0 uppercase ${severityColors[risk.severity]}`}
                      >
                        {risk.severity}
                      </Badge>
                      <span className="text-xs font-medium">{risk.factor}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground leading-relaxed">{risk.detail}</p>
                  </div>
                ))}
                {healthData.riskFactors.length === 0 && (
                  <div className="text-center py-6 space-y-2">
                    <CheckCircle2 className="h-6 w-6 text-white/30 mx-auto" />
                    <p className="text-xs text-muted-foreground">No active risk factors</p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Recommendations */}
          <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-white opacity-80" />
                Suggested Actions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {healthData.recommendations.map((rec, i) => (
                  <div key={i} className="flex gap-2 items-start">
                    <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-[10px] font-bold text-white opacity-80">{i + 1}</span>
                    </div>
                    <p className="text-xs text-foreground/80 leading-relaxed">{rec}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

// ==========================================
// Sub-Components
// ==========================================

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType
  label: string
  value: string | number
  color: string
}) {
  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
      <CardContent className="p-4 flex items-center gap-3">
        <div className={`p-2 rounded-lg bg-muted/50 ${color}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-lg font-bold tracking-tight">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function AgentCard({
  agent,
  onToggle,
  onRun,
  isPending,
}: {
  agent: AgentProfile
  onToggle: (id: string) => void
  onRun: (id: string) => void
  isPending: boolean
}) {
  const config = agentTypeConfig[agent.agentType] ?? agentTypeConfig.DEVELOPER
  const Icon = config.icon
  const isActive = agent.status === 'ACTIVE'
  const state = agent.currentState as { mood?: string; activeGoals?: string[] } | null

  return (
    <div
      className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${isActive
          ? 'border-border/50 bg-background/50'
          : 'border-border/30 bg-muted/30 opacity-60'
        }`}
    >
      <div className={`p-1.5 rounded-md bg-muted/50 ${config.color}`}>
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium">{config.label}</span>
          <Badge
            variant="outline"
            className={`text-[9px] px-1 py-0 ${isActive ? 'bg-white/15 text-white opacity-100 font-bold border-white/40' : 'bg-muted'
              }`}
          >
            {agent.status}
          </Badge>
        </div>
        <div className="flex items-center gap-2 mt-0.5">
          <span className="text-[10px] text-muted-foreground">
            Status: {(agent.trustScore * 100).toFixed(0)}%
          </span>
          <span className="text-[10px] text-muted-foreground">·</span>
          <span className="text-[10px] text-muted-foreground">
            {agent.totalInteractions} tasks
          </span>
          {state?.mood && (
            <>
              <span className="text-[10px] text-muted-foreground">·</span>
              <span className="text-[10px] text-muted-foreground capitalize">{state.mood}</span>
            </>
          )}
        </div>
        {agent.lastRunAt && (
          <p className="text-[10px] text-muted-foreground/60 mt-0.5">
            Last active: {timeAgo(agent.lastRunAt)}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => onRun(agent.id)}
          disabled={isPending || !isActive}
          title="Assign tasks"
        >
          <Play className="h-3 w-3" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => onToggle(agent.id)}
          disabled={isPending}
          title={isActive ? 'Pause' : 'Activate'}
        >
          {isActive ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 text-white opacity-80" />}
        </Button>
      </div>
    </div>
  )
}

function ActivityFeedItem({ item }: { item: ActivityItem }) {
  const fromConfig = agentTypeConfig[item.fromAgent.type] ?? agentTypeConfig.DEVELOPER
  const FromIcon = fromConfig.icon

  return (
    <div className="flex gap-2.5 p-2.5 rounded-lg border border-border/30 bg-background/30 hover:bg-background/50 transition-colors">
      <div className={`p-1.5 rounded-md bg-muted/50 flex-shrink-0 ${fromConfig.color}`}>
        <FromIcon className="h-3 w-3" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[10px] font-medium">{fromConfig.label}</span>
          <span className="text-[10px] text-muted-foreground">→</span>
          {item.toAgent ? (
            <span className="text-[10px] font-medium">
              {agentTypeConfig[item.toAgent.type]?.label ?? item.toAgent.type}
            </span>
          ) : (
            <span className="text-[10px] text-muted-foreground italic">broadcast</span>
          )}
          <Badge
            variant="outline"
            className={`text-[9px] px-1 py-0 ml-auto ${messageTypeColors[item.messageType] ?? 'bg-muted'}`}
          >
            {item.messageType.replace(/_/g, ' ')}
          </Badge>
        </div>
        <p className="text-xs mt-1 text-foreground/80">{item.subject}</p>
        <p className="text-[10px] text-muted-foreground mt-1">{timeAgo(item.timestamp)}</p>
      </div>
    </div>
  )
}

function DecisionCard({
  decision,
  expanded,
  onToggle,
  onApprove,
  onReject,
  isPending,
}: {
  decision: PendingApproval
  expanded: boolean
  onToggle: () => void
  onApprove: () => void
  onReject: () => void
  isPending: boolean
}) {
  const agentConfig = agentTypeConfig[decision.agentType] ?? agentTypeConfig.DEVELOPER
  const impact = decision.impactEstimate as {
    deliveryChange?: number
    costChange?: number
    burnoutChange?: number
  }

  return (
    <div className="rounded-lg border border-white/30 bg-white/10 p-3 space-y-2">
      <div className="flex items-start gap-2 cursor-pointer" onClick={onToggle}>
        <div className="mt-0.5">
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge variant="outline" className="text-[9px] px-1 py-0">
              {decision.decisionType.replace(/_/g, ' ')}
            </Badge>
            <Badge variant="outline" className={`text-[9px] px-1 py-0 ${agentConfig.color}`}>
              {agentConfig.label}
            </Badge>
            <span className="text-[10px] text-muted-foreground ml-auto">
              {(decision.confidence * 100).toFixed(0)}% conf
            </span>
          </div>
          <p className="text-xs font-medium mt-1">{decision.title}</p>
        </div>
      </div>

      {expanded && (
        <div className="pl-5 space-y-2">
          <p className="text-xs text-muted-foreground">{decision.description}</p>

          <div className="bg-muted/30 rounded-md p-2">
            <p className="text-[10px] font-medium text-muted-foreground mb-1">Agent Reasoning:</p>
            <p className="text-[11px] text-foreground/70 leading-relaxed">
              {decision.reasoning}
            </p>
          </div>

          {/* Impact estimate */}
          <div className="flex gap-3">
            {impact.deliveryChange !== undefined && (
              <div className="text-[10px]">
                <span className="text-muted-foreground">Delivery: </span>
                <span className={impact.deliveryChange > 0 ? 'text-white opacity-100 font-bold' : 'text-white opacity-70'}>
                  {impact.deliveryChange > 0 ? '+' : ''}
                  {impact.deliveryChange}%
                </span>
              </div>
            )}
            {impact.costChange !== undefined && (
              <div className="text-[10px]">
                <span className="text-muted-foreground">Cost: </span>
                <span className={impact.costChange <= 0 ? 'text-white opacity-100 font-bold' : 'text-white opacity-70'}>
                  {impact.costChange > 0 ? '+' : ''}
                  {impact.costChange}%
                </span>
              </div>
            )}
            {impact.burnoutChange !== undefined && (
              <div className="text-[10px]">
                <span className="text-muted-foreground">Burnout: </span>
                <span className={impact.burnoutChange <= 0 ? 'text-white opacity-100 font-bold' : 'text-white opacity-70'}>
                  {impact.burnoutChange > 0 ? '+' : ''}
                  {impact.burnoutChange}%
                </span>
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-1">
            <Button
              size="sm"
              className="h-7 text-xs bg-white/15 hover:bg-white/20 border-2 border-white/40 font-bold flex-1"
              onClick={onApprove}
              disabled={isPending}
            >
              <ThumbsUp className="h-3 w-3 mr-1" />
              Approve
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 text-xs border border-white/30 text-white opacity-80 hover:bg-white/10 flex-1"
              onClick={onReject}
              disabled={isPending}
            >
              <ThumbsDown className="h-3 w-3 mr-1" />
              Reject
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function DecisionStatusBadge({ status }: { status: AgentDecisionStatus }) {
  const config: Record<string, { className: string; icon: React.ElementType }> = {
    APPROVED_BY_HUMAN: { className: 'bg-white/15 text-white opacity-100 font-bold border-2 border-white/40', icon: CheckCircle2 },
    REJECTED_BY_HUMAN: { className: 'bg-white/10 text-white opacity-80 border-2 border-white/35', icon: XCircle },
    AUTO_EXECUTED: { className: 'bg-white/15 text-white opacity-100 font-bold border-2 border-white/40', icon: Zap },
    PROPOSED: { className: 'bg-white/5 text-white opacity-40 border-white/20', icon: Clock },
    APPROVED_BY_AGENT: { className: 'bg-white/10 text-white opacity-70 border-white/30', icon: Bot },
    PENDING_HUMAN: { className: 'bg-white/10 text-white opacity-60 border-white/30', icon: Clock },
    EXPIRED: { className: 'bg-muted text-muted-foreground', icon: Clock },
  }

  const c = config[status] ?? config.PROPOSED
  const Icon = c.icon

  return (
    <Badge variant="outline" className={`text-[9px] px-1.5 py-0 gap-1 ${c.className}`}>
      <Icon className="h-2.5 w-2.5" />
      {status.replace(/_/g, ' ')}
    </Badge>
  )
}
