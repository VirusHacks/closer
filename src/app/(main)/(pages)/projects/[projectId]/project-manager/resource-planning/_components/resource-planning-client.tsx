'use client'

import React, { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ResourcePlanningData } from '@/lib/resource-allocation/types'
import { handleRecommendationDecision, updateResourceConfig } from '../_actions/resource-actions'
import DeliveryConfidenceCard from './delivery-confidence-card'
import UtilizationHeatmap from './utilization-heatmap'
import DeliveryRisksCard from './delivery-risks-card'
import RecommendationsPanel from './recommendations-panel'
import ConfigPanel from './config-panel'
import AuditLogPanel from './audit-log-panel'
import PlanningCycleButton from './planning-cycle-button'
import ConfidenceHistoryChart from './confidence-history-chart'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'
import {
  LayoutDashboard,
  Lightbulb,
  ClipboardList,
  Settings,
  Activity,
  Users,
  AlertTriangle,
  TrendingDown,
  Zap,
  CheckCircle,
  HelpCircle,
  Calendar,
  Target,
  ArrowRight,
  Sparkles,
  Plus,
  UserPlus,
  Info,
  Clock,
  ChevronDown,
  ChevronUp,
  XCircle,
  Rocket,
  TrendingUp,
  Timer,
  History,
} from 'lucide-react'

type Props = {
  data: ResourcePlanningData
}

const tabs = [
  { id: 'overview', label: 'Team Health', icon: Activity, description: 'See who needs help' },
  { id: 'recommendations', label: 'Get Things Done Faster', icon: Zap, description: 'Action-oriented suggestions' },
  { id: 'audit', label: 'Planning History', icon: ClipboardList, description: 'Timeline of changes' },
  { id: 'settings', label: 'Advanced', icon: Settings, description: 'Fine-tune AI settings' },
] as const

type TabId = typeof tabs[number]['id']

const ResourcePlanningClient = ({ data }: Props) => {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [recommendationFilter, setRecommendationFilter] = useState<string | null>(null)
  const [showAllDecided, setShowAllDecided] = useState(false)
  const [expandedRecId, setExpandedRecId] = useState<string | null>(null)

  const pendingCount = data.recommendations.filter((r: any) => r.status === 'PENDING').length
  const riskCount = data.state.risks.filter((r: any) => r.riskLevel === 'CRITICAL' || r.riskLevel === 'HIGH').length
  const overloadedCount = data.utilization.filter((u: any) => u.status === 'OVERLOADED').length

  const onRecommendationAction = (recId: string, decision: 'ACCEPTED' | 'REJECTED') => {
    startTransition(async () => {
      const result = await handleRecommendationDecision(recId, decision)
      if (result.success) {
        toast.success(decision === 'ACCEPTED' ? 'Recommendation applied' : 'Recommendation dismissed')
        router.refresh()
      } else {
        toast.error(result.error || 'Could not update recommendation')
      }
    })
  }

  const onApplyPreset = (
    name: string,
    weights: {
      deliverySlippageWeight: number
      costOverrunWeight: number
      overworkWeight: number
      onTimeBonusWeight: number
    },
  ) => {
    startTransition(async () => {
      const result = await updateResourceConfig(data.project.id, weights)
      if (result.success) {
        toast.success(`Applied ${name} preset`)
        router.refresh()
      } else {
        toast.error(result.error || 'Could not apply preset')
      }
    })
  }

  // Filter recommendations based on active filter
  const filteredRecommendations = data.recommendations
    .filter((r: any) => r.status === 'PENDING')
    .filter((r: any) => {
      if (!recommendationFilter) return true
      if (recommendationFilter === 'quick-wins') return (r.expectedDaysSaved || 0) >= 3
      if (recommendationFilter === 'balance-team') return r.type === 'REASSIGN'
      if (recommendationFilter === 'reduce-scope') return r.type === 'DELAY' || r.type === 'SPLIT'
      return true
    })

  const decidedRecommendations = data.recommendations.filter((r: any) => r.status !== 'PENDING')

  return (
    <div className="flex-1">
      {/* Simplified header */}
      <div className="border-b bg-background/95 backdrop-blur">
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-semibold">Smart Resource Planning</h1>
              <p className="text-base text-muted-foreground mt-1">
                Balance your team, spot problems early, and deliver on time
              </p>
            </div>
            <PlanningCycleButton projectId={data.project.id} />
          </div>
        </div>
      </div>

      {/* Tab navigation - cleaner design */}
      <div className="border-b bg-muted/30">
        <div className="px-6 flex items-center gap-1">
          {tabs.slice(0, 3).map(tab => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <TooltipProvider key={tab.id}>
                <Tooltip delayDuration={200}>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => setActiveTab(tab.id)}
                      className={cn(
                        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-all',
                        isActive
                          ? 'border-white/50 text-foreground bg-white/5 font-semibold'
                          : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {tab.label}
                      {tab.id === 'recommendations' && pendingCount > 0 && (
                        <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-white/20 border border-white/30 text-white text-[10px] font-bold animate-pulse">
                          {pendingCount}
                        </span>
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{tab.description}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )
          })}
          
          {/* Advanced tab - show/hide toggle */}
          <div className="ml-auto">
            <button
              onClick={() => {
                setShowAdvanced(!showAdvanced)
                if (!showAdvanced) setActiveTab('settings')
              }}
              className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              {showAdvanced ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {showAdvanced ? 'Hide' : 'Show'} Advanced Settings
            </button>
          </div>
        </div>

        {showAdvanced && (
          <div className="px-6 flex items-center border-t">
            {tabs.slice(3).map(tab => {
              const Icon = tab.icon
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 text-xs font-medium border-b-2 transition-colors',
                    isActive
                      ? 'border-white/50 text-foreground font-semibold'
                      : 'border-transparent text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {tab.label}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Tab Content */}
      <div className="p-6">
        {activeTab === 'overview' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Summary counts */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardContent className="pt-6">
                  <p className="text-xs text-muted-foreground">Team Balance</p>
                  <p className="text-lg font-semibold mt-1">
                    {overloadedCount === 0 ? 'Balanced' : `${overloadedCount} Overloaded`}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <p className="text-xs text-muted-foreground">Active Risks</p>
                  <p className="text-lg font-semibold mt-1">
                    {riskCount === 0 ? 'None flagged' : `${riskCount} High`}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <p className="text-xs text-muted-foreground">Suggestions</p>
                  <p className="text-lg font-semibold mt-1">
                    {pendingCount === 0 ? 'None' : `${pendingCount} Pending`}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* What Needs Attention Section */}
            {(riskCount > 0 || overloadedCount > 0) ? (
              <Card className="border-2 border-white/30 bg-white/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white font-medium">
                    <AlertTriangle className="h-5 w-5" />
                    What Needs Your Attention
                  </CardTitle>
                  <CardDescription>These issues need action to keep your project on track</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {data.utilization.filter(u => u.status === 'OVERLOADED').map((member, idx) => (
                      <Card key={idx} className="border-2 border-white/40 bg-white/5">
                        <CardContent className="pt-4 pb-4">
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xl">🔴</span>
                              <div>
                                <h4 className="font-semibold">{member.userName} is Overloaded</h4>
                                <p className="text-sm text-muted-foreground">
                                  {member.taskCount} tasks • {member.utilization}% capacity • Burnout risk: {member.burnoutRisk}%
                                </p>
                              </div>
                            </div>
                          </div>
                          <div className="bg-black/20 rounded p-3">
                            <p className="text-sm font-medium mb-2">💡 What you can do:</p>
                            <div className="space-y-1 text-sm text-muted-foreground">
                              <p>• Move {Math.ceil(member.taskCount * 0.3)} tasks to other team members</p>
                              <p>• Add temporary help for 1-2 weeks</p>
                              <p>• Extend deadlines to reduce pressure</p>
                            </div>
                          </div>
                          <div className="flex gap-2 mt-3">
                            <Button size="sm" onClick={() => setActiveTab('recommendations')}>
                              <Zap className="h-4 w-4 mr-1" />
                              See Solutions
                            </Button>
                            <Link href={`/projects/${data.project.id}/project-manager/issues`}>
                              <Button size="sm" variant="outline">
                                <Info className="h-4 w-4 mr-1" />
                                View Tasks
                              </Button>
                            </Link>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                    {data.state.risks.filter(r => r.riskLevel === 'CRITICAL' || r.riskLevel === 'HIGH').slice(0, 2).map((risk, idx) => (
                      <Card key={idx} className="border-2 border-white/30 bg-white/5">
                        <CardContent className="pt-4 pb-4">
                          <div className="flex justify-between items-start mb-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xl">🟡</span>
                              <div>
                                <h4 className="font-semibold">{risk.taskTitle || 'Task'} at Risk</h4>
                                <p className="text-sm text-muted-foreground">
                                  {risk.reasons.join(', ')}
                                </p>
                              </div>
                            </div>
                            <Badge className={cn(
                              risk.riskLevel === 'CRITICAL' ? 'bg-white/50 font-bold' : 'bg-white/30 font-semibold'
                            )}>
                              {risk.riskLevel}
                            </Badge>
                          </div>
                          <Link href={`/projects/${data.project.id}/project-manager/issues`}>
                            <Button size="sm" variant="outline" className="mt-2">
                              <Target className="h-4 w-4 mr-1" />
                              Review Task
                            </Button>
                          </Link>
                        </CardContent>
                      </Card>
                    ))}
                  </div>

                  {(data.state.risks.filter(r => r.riskLevel === 'CRITICAL' || r.riskLevel === 'HIGH').length > 2) && (
                    <Button variant="outline" className="w-full mt-3" onClick={() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })}>
                      View All Issues
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card className="border-2 border-white/30 bg-white/5">
                <CardContent className="pt-8 pb-8">
                  <div className="text-center">
                    <CheckCircle className="h-16 w-16 text-white mx-auto mb-4" />
                    <h3 className="text-xl font-semibold mb-2">All Clear!</h3>
                    <p className="text-muted-foreground mb-1">
                      No critical issues right now. Your team is balanced and on track.
                    </p>
                    <p className="text-sm text-muted-foreground">
                      💡 Tip: Run planning weekly to catch issues early
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Team Members Cards */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Your Team
                </h3>
                <Badge variant="outline">{data.utilization.length} members</Badge>
              </div>
              <UtilizationHeatmap utilization={data.utilization} />
            </div>

            {/* Delivery Confidence & History Row */}
            <div className="grid gap-6 lg:grid-cols-2">
              <DeliveryConfidenceCard
                confidence={data.state.deliveryConfidence}
                totalTasks={data.state.tasks.length}
                doneTasks={data.state.tasks.filter((t: any) => t.status === 'DONE').length}
                inProgressTasks={data.state.tasks.filter((t: any) => t.status === 'IN_PROGRESS').length}
                overdueTasks={data.state.risks.filter((r: any) => r.reasons.some((rs: string) => rs.toLowerCase().includes('overdue'))).length}
                activeSprint={data.state.activeSprint}
              />
              <ConfidenceHistoryChart history={data.deliveryConfidenceHistory} />
            </div>

            {/* Full Risks Card */}
            <DeliveryRisksCard
              risks={data.state.risks}
              projectKey={data.project.key}
            />
          </div>
        )}

        {activeTab === 'recommendations' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            {/* Header with filtering */}
            <div className="flex flex-col gap-4">
              <div>
                <h3 className="text-xl font-semibold flex items-center gap-2 mb-2">
                  <Zap className="h-6 w-6 text-white" />
                  Ways to Speed Up Your Project
                </h3>
                <p className="text-muted-foreground text-sm">
                  AI-powered suggestions to deliver faster, reduce risks, and balance your team
                </p>
              </div>

              {/* Filter Tabs */}
              <div className="flex items-center gap-2 flex-wrap">
                <Button 
                  variant="outline" 
                  size="sm"
                  className={cn(
                    "rounded-full",
                    !recommendationFilter && "bg-white/10 text-white border-white/30"
                  )}
                  onClick={() => setRecommendationFilter(null)}
                >
                  All Ideas ({data.recommendations.filter((r: any) => r.status === 'PENDING').length})
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  className={cn(
                    "rounded-full",
                    recommendationFilter === 'quick-wins' && "bg-white/10 text-white border-white/30"
                  )}
                  onClick={() => setRecommendationFilter('quick-wins')}
                >
                  <Rocket className="h-4 w-4 mr-1" />
                  Quick Wins ({data.recommendations.filter((r: any) => r.status === 'PENDING' && (r.expectedDaysSaved || 0) >= 3).length})
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  className={cn(
                    "rounded-full",
                    recommendationFilter === 'balance-team' && "bg-white/10 text-white border-white/30"
                  )}
                  onClick={() => setRecommendationFilter('balance-team')}
                >
                  <Users className="h-4 w-4 mr-1" />
                  Balance Team ({data.recommendations.filter((r: any) => r.status === 'PENDING' && r.type === 'REASSIGN').length})
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  className={cn(
                    "rounded-full",
                    recommendationFilter === 'reduce-scope' && "bg-white/10 text-white border-white/30"
                  )}
                  onClick={() => setRecommendationFilter('reduce-scope')}
                >
                  <Target className="h-4 w-4 mr-1" />
                  Reduce Scope ({data.recommendations.filter((r: any) => r.status === 'PENDING' && (r.type === 'DELAY' || r.type === 'SPLIT')).length})
                </Button>
              </div>
            </div>

            {/* Pending Recommendations */}
            {filteredRecommendations.length > 0 ? (
              <div className="space-y-4">
                {filteredRecommendations.map((rec: any, idx: number) => (
                  <Card key={rec.id} className="border-2 border-white/30 hover:border-white/40 transition-colors">
                    <CardContent className="pt-6 pb-6">
                      <div className="flex items-start gap-4">
                        {/* Priority Badge */}
                        <div className="flex flex-col items-center gap-1">
                          <div className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold",
                            (rec.expectedDaysSaved || 0) >= 5 ? "bg-white/50 text-white" :
                            (rec.expectedDaysSaved || 0) >= 3 ? "bg-white/40 text-white" :
                            "bg-white/20 text-white"
                          )}>
                            {idx + 1}
                          </div>
                          {(rec.expectedDaysSaved || 0) >= 3 && (
                            <Badge className="bg-white/20 text-white text-[10px] px-1">Quick Win</Badge>
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1">
                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h4 className="font-semibold text-lg mb-1">{rec.reasoning}</h4>
                              <div className="flex items-center gap-3 flex-wrap">
                                <Badge variant="outline" className="capitalize">
                                  {rec.type === 'REASSIGN' && '👥 Balance Team'}
                                  {rec.type === 'DELAY' && '📅 Adjust Timeline'}
                                  {rec.type === 'SPLIT' && '✂️ Split Task'}
                                  {rec.type === 'ADD_REVIEWER' && '👀 Add Reviewer'}
                                  {!['REASSIGN', 'DELAY', 'SPLIT', 'ADD_REVIEWER'].includes(rec.type) && rec.type}
                                </Badge>
                                {rec.taskTitle && (
                                  <span className="text-sm text-muted-foreground">Task: {rec.taskTitle}</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Impact Metrics */}
                          <div className="bg-white/5 rounded-lg p-3 mb-3">
                            <p className="text-xs text-muted-foreground mb-2 font-medium">Expected Impact:</p>
                            <div className="flex items-center gap-4 flex-wrap">
                              {(rec.expectedDaysSaved || 0) > 0 && (
                                <div className="flex items-center gap-1">
                                  <Clock className="h-4 w-4 text-white" />
                                  <span className="text-sm font-semibold text-white">
                                    Save {rec.expectedDaysSaved} day{rec.expectedDaysSaved !== 1 ? 's' : ''}
                                  </span>
                                </div>
                              )}
                              {rec.confidence && (
                                <div className="flex items-center gap-1">
                                  <TrendingUp className="h-4 w-4 text-white" />
                                  <span className="text-sm">
                                    {Math.round(rec.confidence * 100)}% confident
                                  </span>
                                </div>
                              )}
                              {rec.estimatedEffort && (
                                <div className="flex items-center gap-1">
                                  <Timer className="h-4 w-4 text-white" />
                                  <span className="text-sm">
                                    {rec.estimatedEffort} to implement
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Action Details */}
                          {rec.suggestedAction && (
                            <div className="bg-black/20 rounded p-3 mb-3">
                              <p className="text-sm font-medium mb-1">💡 What to do:</p>
                              <p className="text-sm text-muted-foreground">{rec.suggestedAction}</p>
                            </div>
                          )}

                          {/* Action Buttons */}
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              disabled={isPending}
                              className="bg-white/20 hover:bg-white/30"
                              onClick={() => onRecommendationAction(rec.id, 'ACCEPTED')}
                            >
                              <CheckCircle className="h-4 w-4 mr-1" />
                              Apply This Fix
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={isPending}
                              onClick={() => onRecommendationAction(rec.id, 'REJECTED')}
                            >
                              <XCircle className="h-4 w-4 mr-1" />
                              Not Now
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setExpandedRecId(expandedRecId === rec.id ? null : rec.id)}
                            >
                              <Info className="h-4 w-4 mr-1" />
                              {expandedRecId === rec.id ? 'Hide Details' : 'Learn More'}
                            </Button>
                          </div>
                          {expandedRecId === rec.id && (
                            <div className="mt-3 rounded border border-white/10 bg-black/30 p-3 text-xs text-muted-foreground space-y-1">
                              {rec.title && <p className="font-medium text-foreground">{rec.title}</p>}
                              {rec.description && <p>{rec.description}</p>}
                              {rec.reason && <p>Reason: {rec.reason}</p>}
                            </div>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card>
                <CardContent className="pt-12 pb-12">
                  <div className="text-center">
                    <CheckCircle className="h-16 w-16 text-white mx-auto mb-4 opacity-50" />
                    <h3 className="text-xl font-semibold mb-2">No Recommendations Right Now</h3>
                    <p className="text-muted-foreground mb-6">
                      {recommendationFilter 
                        ? 'Try a different filter to see more ideas' 
                        : 'Your project is running smoothly! The AI will suggest improvements when it finds opportunities.'}
                    </p>
                    {recommendationFilter && (
                      <Button variant="outline" onClick={() => setRecommendationFilter(null)}>
                        Clear Filter
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Decided Recommendations History */}
            {decidedRecommendations.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold flex items-center gap-2">
                    <History className="h-5 w-5" />
                    Previously Decided
                  </h3>
                  <Badge variant="outline">{decidedRecommendations.length} total</Badge>
                </div>
                <div className="space-y-3">
                  {decidedRecommendations.slice(0, showAllDecided ? undefined : 3).map((rec: any) => (
                    <Card key={rec.id} className="border opacity-60">
                      <CardContent className="pt-4 pb-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {rec.status === 'ACCEPTED' ? (
                              <CheckCircle className="h-5 w-5 text-white" />
                            ) : (
                              <XCircle className="h-5 w-5 text-white opacity-50" />
                            )}
                            <div>
                              <p className="font-medium">{rec.reasoning}</p>
                              <p className="text-sm text-muted-foreground">
                                {rec.status === 'ACCEPTED' ? 'Applied' : 'Rejected'} • {rec.type}
                              </p>
                            </div>
                          </div>
                          {rec.expectedDaysSaved && rec.status === 'ACCEPTED' && (
                            <Badge className="bg-white/20 text-white">
                              Saved {rec.expectedDaysSaved}d
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                {decidedRecommendations.length > 3 && (
                  <Button 
                    variant="outline" 
                    className="w-full mt-3"
                    onClick={() => setShowAllDecided(!showAllDecided)}
                  >
                    {showAllDecided ? 'Show Less' : `Show ${decidedRecommendations.length - 3} More`}
                    {showAllDecided ? <ChevronUp className="h-4 w-4 ml-2" /> : <ChevronDown className="h-4 w-4 ml-2" />}
                  </Button>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'audit' && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div>
              <h3 className="text-xl font-semibold flex items-center gap-2 mb-2">
                <History className="h-6 w-6 text-white" />
                Planning History
              </h3>
              <p className="text-muted-foreground text-sm">
                Track how AI recommendations have improved your project over time
              </p>
            </div>
            
            {/* Existing Audit Panel with wrapper */}
            <Card>
              <CardContent className="pt-6">
                <AuditLogPanel projectId={data.project.id} />
              </CardContent>
            </Card>

            {/* Impact Summary */}
            {decidedRecommendations.filter((r: any) => r.status === 'ACCEPTED').length > 0 && (
              <Card className="border-2 border-white/30 bg-white/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-white" />
                    Overall Impact
                  </CardTitle>
                  <CardDescription>Cumulative improvements from accepted recommendations</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                        <Clock className="h-6 w-6 text-white" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">
                          {decidedRecommendations
                            .filter((r: any) => r.status === 'ACCEPTED')
                            .reduce((sum: number, r: any) => sum + (r.expectedDaysSaved || 0), 0)}d
                        </p>
                        <p className="text-sm text-muted-foreground">Total Days Saved</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                        <CheckCircle className="h-6 w-6 text-white" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">
                          {decidedRecommendations.filter((r: any) => r.status === 'ACCEPTED').length}
                        </p>
                        <p className="text-sm text-muted-foreground">Improvements Applied</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-white/20 flex items-center justify-center">
                        <Sparkles className="h-6 w-6 text-white" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-white">
                          {Math.round(
                            (decidedRecommendations.filter((r: any) => r.status === 'ACCEPTED').length /
                              Math.max(decidedRecommendations.length, 1)) * 100
                          )}%
                        </p>
                        <p className="text-sm text-muted-foreground">Acceptance Rate</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {activeTab === 'settings' && showAdvanced && (
          <div className="space-y-6 animate-in fade-in duration-300">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold flex items-center gap-2 mb-2">
                  <Settings className="h-6 w-6 text-gray-500" />
                  Advanced Configuration
                </h3>
                <p className="text-muted-foreground text-sm">
                  Fine-tune how the AI makes recommendations for your project
                </p>
              </div>
              <TooltipProvider>
                <Tooltip delayDuration={0}>
                  <TooltipTrigger>
                    <HelpCircle className="h-5 w-5 text-muted-foreground" />
                  </TooltipTrigger>
                  <TooltipContent className="max-w-md">
                    <p>These settings control the reinforcement learning algorithm. Most users can stick with defaults.</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>

            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                ⚙️ Advanced settings - only change these if you understand reinforcement learning algorithms. Incorrect values may produce poor recommendations.
              </AlertDescription>
            </Alert>

            {/* Simplified Config Panel */}
            <Card>
              <CardContent className="pt-6">
                <ConfigPanel projectId={data.project.id} config={data.config} />
              </CardContent>
            </Card>

            {/* Quick Presets */}
            <Card className="border-2 border-white/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-white" />
                  Quick Presets
                </CardTitle>
                <CardDescription>Apply tested configurations for common scenarios</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2">
                  <Button
                    variant="outline"
                    disabled={isPending}
                    className="h-auto py-4 flex-col items-start"
                    onClick={() =>
                      onApplyPreset('Speed Focused', {
                        deliverySlippageWeight: 0.55,
                        costOverrunWeight: 0.1,
                        overworkWeight: 0.1,
                        onTimeBonusWeight: 0.25,
                      })
                    }
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Rocket className="h-5 w-5 text-white" />
                      <span className="font-semibold">Speed Focused</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Prioritize fast delivery over team balance
                    </p>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isPending}
                    className="h-auto py-4 flex-col items-start"
                    onClick={() =>
                      onApplyPreset('Team Wellness', {
                        deliverySlippageWeight: 0.2,
                        costOverrunWeight: 0.15,
                        overworkWeight: 0.5,
                        onTimeBonusWeight: 0.15,
                      })
                    }
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Users className="h-5 w-5 text-white" />
                      <span className="font-semibold">Team Wellness</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Prevent burnout, balance workload evenly
                    </p>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isPending}
                    className="h-auto py-4 flex-col items-start"
                    onClick={() =>
                      onApplyPreset('Quality First', {
                        deliverySlippageWeight: 0.3,
                        costOverrunWeight: 0.25,
                        overworkWeight: 0.3,
                        onTimeBonusWeight: 0.15,
                      })
                    }
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Target className="h-5 w-5 text-white" />
                      <span className="font-semibold">Quality First</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Emphasize code reviews and risk reduction
                    </p>
                  </Button>
                  <Button
                    variant="outline"
                    disabled={isPending}
                    className="h-auto py-4 flex-col items-start"
                    onClick={() =>
                      onApplyPreset('Balanced (Default)', {
                        deliverySlippageWeight: 0.4,
                        costOverrunWeight: 0.2,
                        overworkWeight: 0.25,
                        onTimeBonusWeight: 0.15,
                      })
                    }
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Activity className="h-5 w-5 text-white" />
                      <span className="font-semibold">Balanced (Default)</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Equal weight to speed, quality, and wellness
                    </p>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  )
}

export default ResourcePlanningClient
