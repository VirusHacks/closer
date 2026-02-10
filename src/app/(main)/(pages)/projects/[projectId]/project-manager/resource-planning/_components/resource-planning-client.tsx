'use client'

import React, { useState } from 'react'
import { ResourcePlanningData } from '@/lib/resource-allocation/types'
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
  const [activeTab, setActiveTab] = useState<TabId>('overview')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [recommendationFilter, setRecommendationFilter] = useState<string | null>(null)
  const [showAllDecided, setShowAllDecided] = useState(false)

  const pendingCount = data.recommendations.filter((r: any) => r.status === 'PENDING').length
  const riskCount = data.state.risks.filter((r: any) => r.riskLevel === 'CRITICAL' || r.riskLevel === 'HIGH').length
  const overloadedCount = data.utilization.filter((u: any) => u.status === 'OVERLOADED').length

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

  // Calculate overall health score (0-100)
  const calculateHealthScore = () => {
    let score = 100
    
    // Penalize for overloaded team members (heavy penalty)
    score -= overloadedCount * 15
    
    // Penalize for high/critical risks
    score -= riskCount * 10
    
    // Reward for good delivery confidence
    const confidenceBonus = data.state.deliveryConfidence >= 80 ? 0 : (80 - data.state.deliveryConfidence) * 0.5
    score -= confidenceBonus
    
    // Penalize for pending recommendations not addressed
    score -= Math.min(pendingCount * 2, 10)
    
    return Math.max(0, Math.min(100, Math.round(score)))
  }

  const healthScore = calculateHealthScore()
  const healthStatus = healthScore >= 80 ? { label: 'Healthy', color: 'text-green-500', emoji: '🟢', bgColor: 'bg-green-500/10', borderColor: 'border-green-500/30' } :
                       healthScore >= 60 ? { label: 'Good', color: 'text-blue-500', emoji: '🔵', bgColor: 'bg-blue-500/10', borderColor: 'border-blue-500/30' } :
                       healthScore >= 40 ? { label: 'Needs Attention', color: 'text-yellow-500', emoji: '🟡', bgColor: 'bg-yellow-500/10', borderColor: 'border-yellow-500/30' } :
                       { label: 'At Risk', color: 'text-red-500', emoji: '🔴', bgColor: 'bg-red-500/10', borderColor: 'border-red-500/30' }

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
                          ? 'border-violet-500 text-foreground bg-violet-500/5'
                          : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50'
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {tab.label}
                      {tab.id === 'recommendations' && pendingCount > 0 && (
                        <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-violet-500 text-white text-[10px] font-bold animate-pulse">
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
                      ? 'border-violet-500 text-foreground'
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
            {/* Project Health Score Card */}
            <Card className={cn("border-2", healthStatus.borderColor)}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <Activity className="h-5 w-5" />
                      Project Health Score
                    </CardTitle>
                    <CardDescription>Overall performance across team workload, delivery confidence, and risk management</CardDescription>
                  </div>
                  <TooltipProvider>
                    <Tooltip delayDuration={0}>
                      <TooltipTrigger>
                        <HelpCircle className="h-5 w-5 text-muted-foreground" />
                      </TooltipTrigger>
                      <TooltipContent className="max-w-xs">
                        <p>Based on team balance, delivery confidence, active risks, and unaddressed issues. 80+ is healthy!</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-6">
                  <div className="flex flex-col items-center">
                    <div className={cn("text-6xl font-bold", healthStatus.color)}>
                      {healthScore}
                    </div>
                    <div className="text-sm text-muted-foreground">out of 100</div>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-2xl">{healthStatus.emoji}</span>
                      <span className={cn("text-xl font-semibold", healthStatus.color)}>
                        {healthStatus.label}
                      </span>
                    </div>
                    {healthScore >= 80 && (
                      <p className="text-sm text-muted-foreground">
                        Great job! Your team is balanced and delivering consistently.
                      </p>
                    )}
                    {healthScore >= 60 && healthScore < 80 && (
                      <p className="text-sm text-muted-foreground">
                        Good work! A few items need attention to stay on track.
                      </p>
                    )}
                    {healthScore >= 40 && healthScore < 60 && (
                      <p className="text-sm text-yellow-600">
                        ⚠️ Several issues detected. Review recommendations below to improve project health.
                      </p>
                    )}
                    {healthScore < 40 && (
                      <p className="text-sm text-red-600">
                        🔴 Multiple critical issues. Take immediate action to prevent delays.
                      </p>
                    )}

                    {/* Quick Stats */}
                    <div className="grid grid-cols-3 gap-3 mt-4">
                      <div className="flex items-center gap-2">
                        <CheckCircle className={cn("h-4 w-4", overloadedCount === 0 ? "text-green-500" : "text-muted-foreground")} />
                        <div>
                          <p className="text-xs text-muted-foreground">Team Balance</p>
                          <p className="text-sm font-semibold">{overloadedCount === 0 ? 'Balanced' : `${overloadedCount} Overloaded`}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Target className={cn("h-4 w-4", riskCount === 0 ? "text-green-500" : "text-yellow-500")} />
                        <div>
                          <p className="text-xs text-muted-foreground">Active Risks</p>
                          <p className="text-sm font-semibold">{riskCount === 0 ? 'All Clear' : `${riskCount} High`}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Sparkles className={cn("h-4 w-4", pendingCount === 0 ? "text-green-500" : "text-violet-500")} />
                        <div>
                          <p className="text-xs text-muted-foreground">Suggestions</p>
                          <p className="text-sm font-semibold">{pendingCount === 0 ? 'None' : `${pendingCount} Pending`}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* What Needs Attention Section */}
            {(riskCount > 0 || overloadedCount > 0) ? (
              <Card className="border-2 border-yellow-500/50 bg-yellow-500/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-yellow-600">
                    <AlertTriangle className="h-5 w-5" />
                    What Needs Your Attention
                  </CardTitle>
                  <CardDescription>These issues need action to keep your project on track</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {data.utilization.filter(u => u.status === 'OVERLOADED').map((member, idx) => (
                      <Card key={idx} className="border-2 border-red-500/30 bg-red-500/5">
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
                            <Button size="sm" variant="outline">
                              <Info className="h-4 w-4 mr-1" />
                              View Tasks
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    ))}

                    {data.state.risks.filter(r => r.riskLevel === 'CRITICAL' || r.riskLevel === 'HIGH').slice(0, 2).map((risk, idx) => (
                      <Card key={idx} className="border-2 border-orange-500/30 bg-orange-500/5">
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
                              risk.riskLevel === 'CRITICAL' ? 'bg-red-500' : 'bg-orange-500'
                            )}>
                              {risk.riskLevel}
                            </Badge>
                          </div>
                          <Button size="sm" variant="outline" className="mt-2">
                            <Target className="h-4 w-4 mr-1" />
                            Review Task
                          </Button>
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
              <Card className="border-2 border-green-500/50 bg-green-500/5">
                <CardContent className="pt-8 pb-8">
                  <div className="text-center">
                    <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
                    <h3 className="text-xl font-semibold mb-2">✅ All Clear!</h3>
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
                  <Zap className="h-6 w-6 text-violet-500" />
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
                    !recommendationFilter && "bg-violet-500/10 text-violet-600 border-violet-500/30"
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
                    recommendationFilter === 'quick-wins' && "bg-green-500/10 text-green-600 border-green-500/30"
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
                    recommendationFilter === 'balance-team' && "bg-blue-500/10 text-blue-600 border-blue-500/30"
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
                    recommendationFilter === 'reduce-scope' && "bg-orange-500/10 text-orange-600 border-orange-500/30"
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
                  <Card key={rec.id} className="border-2 border-violet-500/30 hover:border-violet-500/50 transition-colors">
                    <CardContent className="pt-6 pb-6">
                      <div className="flex items-start gap-4">
                        {/* Priority Badge */}
                        <div className="flex flex-col items-center gap-1">
                          <div className={cn(
                            "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold",
                            (rec.expectedDaysSaved || 0) >= 5 ? "bg-green-500 text-white" :
                            (rec.expectedDaysSaved || 0) >= 3 ? "bg-blue-500 text-white" :
                            "bg-gray-500 text-white"
                          )}>
                            {idx + 1}
                          </div>
                          {(rec.expectedDaysSaved || 0) >= 3 && (
                            <Badge className="bg-green-500/20 text-green-600 text-[10px] px-1">Quick Win</Badge>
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
                          <div className="bg-violet-500/5 rounded-lg p-3 mb-3">
                            <p className="text-xs text-muted-foreground mb-2 font-medium">Expected Impact:</p>
                            <div className="flex items-center gap-4 flex-wrap">
                              {(rec.expectedDaysSaved || 0) > 0 && (
                                <div className="flex items-center gap-1">
                                  <Clock className="h-4 w-4 text-green-500" />
                                  <span className="text-sm font-semibold text-green-600">
                                    Save {rec.expectedDaysSaved} day{rec.expectedDaysSaved !== 1 ? 's' : ''}
                                  </span>
                                </div>
                              )}
                              {rec.confidence && (
                                <div className="flex items-center gap-1">
                                  <TrendingUp className="h-4 w-4 text-blue-500" />
                                  <span className="text-sm">
                                    {Math.round(rec.confidence * 100)}% confident
                                  </span>
                                </div>
                              )}
                              {rec.estimatedEffort && (
                                <div className="flex items-center gap-1">
                                  <Timer className="h-4 w-4 text-orange-500" />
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
                              className="bg-violet-500 hover:bg-violet-600"
                              onClick={() => {
                                // Apply recommendation logic here
                                console.log('Applying recommendation:', rec.id)
                              }}
                            >
                              <CheckCircle className="h-4 w-4 mr-1" />
                              Apply This Fix
                            </Button>
                            <Button 
                              size="sm" 
                              variant="outline"
                              onClick={() => {
                                // Reject recommendation logic here
                                console.log('Rejecting recommendation:', rec.id)
                              }}
                            >
                              <XCircle className="h-4 w-4 mr-1" />
                              Not Now
                            </Button>
                            <Button 
                              size="sm" 
                              variant="ghost"
                            >
                              <Info className="h-4 w-4 mr-1" />
                              Learn More
                            </Button>
                          </div>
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
                    <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4 opacity-50" />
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
                              <CheckCircle className="h-5 w-5 text-green-500" />
                            ) : (
                              <XCircle className="h-5 w-5 text-gray-500" />
                            )}
                            <div>
                              <p className="font-medium">{rec.reasoning}</p>
                              <p className="text-sm text-muted-foreground">
                                {rec.status === 'ACCEPTED' ? 'Applied' : 'Rejected'} • {rec.type}
                              </p>
                            </div>
                          </div>
                          {rec.expectedDaysSaved && rec.status === 'ACCEPTED' && (
                            <Badge className="bg-green-500/20 text-green-600">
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
                <History className="h-6 w-6 text-blue-500" />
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
              <Card className="border-2 border-green-500/30 bg-green-500/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-green-500" />
                    Overall Impact
                  </CardTitle>
                  <CardDescription>Cumulative improvements from accepted recommendations</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
                        <Clock className="h-6 w-6 text-green-500" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-green-600">
                          {decidedRecommendations
                            .filter((r: any) => r.status === 'ACCEPTED')
                            .reduce((sum: number, r: any) => sum + (r.expectedDaysSaved || 0), 0)}d
                        </p>
                        <p className="text-sm text-muted-foreground">Total Days Saved</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <CheckCircle className="h-6 w-6 text-blue-500" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-blue-600">
                          {decidedRecommendations.filter((r: any) => r.status === 'ACCEPTED').length}
                        </p>
                        <p className="text-sm text-muted-foreground">Improvements Applied</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-full bg-violet-500/20 flex items-center justify-center">
                        <Sparkles className="h-6 w-6 text-violet-500" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold text-violet-600">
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
            <Card className="border-2 border-violet-500/30">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Zap className="h-5 w-5 text-violet-500" />
                  Quick Presets
                </CardTitle>
                <CardDescription>Apply tested configurations for common scenarios</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-2">
                  <Button variant="outline" className="h-auto py-4 flex-col items-start">
                    <div className="flex items-center gap-2 mb-1">
                      <Rocket className="h-5 w-5 text-blue-500" />
                      <span className="font-semibold">Speed Focused</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Prioritize fast delivery over team balance
                    </p>
                  </Button>
                  <Button variant="outline" className="h-auto py-4 flex-col items-start">
                    <div className="flex items-center gap-2 mb-1">
                      <Users className="h-5 w-5 text-green-500" />
                      <span className="font-semibold">Team Wellness</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Prevent burnout, balance workload evenly
                    </p>
                  </Button>
                  <Button variant="outline" className="h-auto py-4 flex-col items-start">
                    <div className="flex items-center gap-2 mb-1">
                      <Target className="h-5 w-5 text-orange-500" />
                      <span className="font-semibold">Quality First</span>
                    </div>
                    <p className="text-xs text-muted-foreground text-left">
                      Emphasize code reviews and risk reduction
                    </p>
                  </Button>
                  <Button variant="outline" className="h-auto py-4 flex-col items-start">
                    <div className="flex items-center gap-2 mb-1">
                      <Activity className="h-5 w-5 text-violet-500" />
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
