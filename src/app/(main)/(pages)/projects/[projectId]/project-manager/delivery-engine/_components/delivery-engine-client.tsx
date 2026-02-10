'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar, TrendingUp, AlertTriangle, CheckCircle, Clock, DollarSign, HelpCircle, Zap, Users, Scissors, Unlock, Plus, ArrowRight, Info, Target, Activity, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  getProjectCommitments,
  getCommitmentHealthDashboard,
  getProjectPredictions,
  generateAllPredictions,
  createDeliveryCommitment,
} from '../../_actions/delivery-engine-actions';
import { getProjectIssues } from '../../issues/_actions/issue-actions';
import { getProjectSprints } from '../../sprints/_actions/sprint-actions';

interface DeliveryEngineDashboardClientProps {
  projectId: string;
}

export default function DeliveryEngineDashboardClient({ projectId }: DeliveryEngineDashboardClientProps) {
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [commitmentHealth, setCommitmentHealth] = useState<any>(null);
  const [showNewPromiseModal, setShowNewPromiseModal] = useState(false);

  useEffect(() => {
    loadCommitmentHealth();
  }, [projectId]);

  const loadCommitmentHealth = async () => {
    const result = await getCommitmentHealthDashboard(projectId);
    if (result.success && result.dashboard) {
      setCommitmentHealth(result.dashboard);
    }
  };

  // Calculate overall health score (0-100)
  const calculateHealthScore = () => {
    if (!commitmentHealth) return 0;
    const deliveryScore = commitmentHealth.deliveryRate || 0;
    const riskPenalty = (commitmentHealth.atRisk || 0) * 10;
    const delayPenalty = Math.max(0, -commitmentHealth.avgDaysEarly) * 2;
    return Math.max(0, Math.min(100, deliveryScore - riskPenalty - delayPenalty));
  };

  const healthScore = calculateHealthScore();
  const healthStatus = healthScore >= 80 ? { label: 'Healthy', color: 'text-green-500', emoji: '🟢' } :
                       healthScore >= 60 ? { label: 'Good', color: 'text-blue-500', emoji: '🔵' } :
                       healthScore >= 40 ? { label: 'Needs Attention', color: 'text-yellow-500', emoji: '🟡' } :
                       { label: 'At Risk', color: 'text-red-500', emoji: '🔴' };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">Delivery Predictions</h1>
        <p className="text-base text-muted-foreground mt-2">
          Know when your work will be done, spot delays before they happen, and make safe promises to clients
        </p>
      </div>

      {/* Key Metrics */}
      {commitmentHealth && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <TooltipProvider>
            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-base font-semibold">On-Time Delivery</CardTitle>
                    <CheckCircle className="h-4 w-4 text-green-500" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{commitmentHealth.deliveryRate.toFixed(1)}%</div>
                    <p className="text-xs text-muted-foreground">
                      {commitmentHealth.delivered} of {commitmentHealth.total} promises kept
                    </p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p>This means {commitmentHealth.deliveryRate.toFixed(0)} out of 100 promises were delivered on time. Higher is better!</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-base font-semibold">Need Attention</CardTitle>
                    <AlertTriangle className="h-4 w-4 text-yellow-500" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">{commitmentHealth.atRisk}</div>
                    <p className="text-xs text-muted-foreground">
                      {commitmentHealth.atRisk === 0 ? 'All clear!' : 'promises at risk'}
                    </p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p>Promises that might be late. Review these to catch delays early.</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-base font-semibold">Average Timing</CardTitle>
                    <Clock className="h-4 w-4 text-blue-500" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      {commitmentHealth.avgDaysEarly > 0 ? '+' : ''}
                      {commitmentHealth.avgDaysEarly} days
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {commitmentHealth.avgDaysEarly > 0 ? 'ahead of schedule' : 'behind schedule'}
                    </p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p>On average, you finish {Math.abs(commitmentHealth.avgDaysEarly)} days {commitmentHealth.avgDaysEarly > 0 ? 'early' : 'late'}. Aim for positive numbers!</p>
              </TooltipContent>
            </Tooltip>

            <Tooltip delayDuration={0}>
              <TooltipTrigger asChild>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-base font-semibold">Revenue at Risk</CardTitle>
                    <DollarSign className="h-4 w-4 text-red-500" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold">
                      ${(commitmentHealth.atRiskRevenue / 1000).toFixed(0)}K
                    </div>
                    <p className="text-xs text-muted-foreground">
                      of ${(commitmentHealth.totalRevenue / 1000).toFixed(0)}K total
                    </p>
                  </CardContent>
                </Card>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-xs">
                <p>The value of deals that might be impacted by late deliveries. Keep this number low!</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
      )}

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="commitments">My Promises</TabsTrigger>
          <TabsTrigger value="scenarios">Speed Up Delivery</TabsTrigger>
          <TabsTrigger value="predictions">Details</TabsTrigger>
        </TabsList>

        {/* Overview Tab - NEW DEFAULT */}
        <TabsContent value="overview" className="space-y-4">
          <OverviewTab 
            projectId={projectId} 
            commitmentHealth={commitmentHealth}
            healthScore={healthScore}
            healthStatus={healthStatus}
          />
        </TabsContent>

        {/* Commitments Tab - Renamed */}
        <TabsContent value="commitments" className="space-y-4">
          <CommitmentsView projectId={projectId} />
        </TabsContent>

        {/* What-If Scenarios Tab - Renamed */}
        <TabsContent value="scenarios" className="space-y-4">
          <WhatIfScenariosView projectId={projectId} />
        </TabsContent>

        {/* Predictions Tab - Moved to last */}
        <TabsContent value="predictions" className="space-y-4">
          <PredictionsView projectId={projectId} />
        </TabsContent>
      </Tabs>

      {/* New Promise Modal */}
      <NewPromiseModal 
        open={showNewPromiseModal} 
        onOpenChange={setShowNewPromiseModal}
        projectId={projectId}
        onSuccess={() => {
          loadCommitmentHealth();
          setActiveTab('commitments');
        }}
      />
    </div>
  );
}

// ==========================================
// OVERVIEW TAB - NEW DEFAULT VIEW
// ==========================================

function OverviewTab({ 
  projectId, 
  commitmentHealth, 
  healthScore, 
  healthStatus 
}: { 
  projectId: string; 
  commitmentHealth: any;
  healthScore: number;
  healthStatus: { label: string; color: string; emoji: string };
}) {
  const [commitments, setCommitments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewPromiseModal, setShowNewPromiseModal] = useState(false);

  useEffect(() => {
    loadData();
  }, [projectId]);

  const loadData = async () => {
    setLoading(true);
    const result = await getProjectCommitments(projectId);
    if (result.success && result.commitments) {
      // Sort by risk - at risk items first
      const sorted = result.commitments.sort((a: any, b: any) => {
        const riskOrder = { AT_RISK: 1, DELAYED: 2, PENDING: 3, ON_TRACK: 4, DELIVERED: 5, MISSED: 6 };
        return (riskOrder[a.status as keyof typeof riskOrder] || 99) - (riskOrder[b.status as keyof typeof riskOrder] || 99);
      });
      setCommitments(sorted);
    }
    setLoading(false);
  };

  const atRiskCommitments = commitments.filter((c) => c.status === 'AT_RISK' || c.status === 'DELAYED');

  return (
    <div className="space-y-6">
      {/* Health Score Card */}
      <Card className="border-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Project Health Score
              </CardTitle>
              <CardDescription>Overall delivery performance for this project</CardDescription>
            </div>
            <TooltipProvider>
              <Tooltip delayDuration={0}>
                <TooltipTrigger>
                  <HelpCircle className="h-5 w-5 text-muted-foreground" />
                </TooltipTrigger>
                <TooltipContent className="max-w-xs">
                  <p>Based on your on-time delivery rate, number of at-risk items, and average delays. 80+ is healthy!</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-6">
            <div className="flex flex-col items-center">
              <div className={cn("text-6xl font-bold", healthStatus.color)}>
                {healthScore.toFixed(0)}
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
                  Great job! Your team is consistently delivering on time.
                </p>
              )}
              {healthScore >= 60 && healthScore < 80 && (
                <p className="text-sm text-muted-foreground">
                  Good work! A few items need attention to stay on track.
                </p>
              )}
              {healthScore >= 40 && healthScore < 60 && (
                <p className="text-sm text-yellow-600">
                  ⚠️ Several promises are at risk. Review commitments below to catch delays early.
                </p>
              )}
              {healthScore < 40 && (
                <p className="text-sm text-red-600">
                  🔴 Multiple promises are in danger. Take action now to prevent delays.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Top Risks Section */}
      {atRiskCommitments.length > 0 ? (
        <Card className="border-2 border-yellow-500/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-600">
              <AlertTriangle className="h-5 w-5" />
              Needs Your Attention ({atRiskCommitments.length})
            </CardTitle>
            <CardDescription>These promises might be late - take action now</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {atRiskCommitments.slice(0, 3).map((commitment) => (
              <Card key={commitment.id} className="border-2 border-yellow-500/30 bg-yellow-500/5">
                <CardContent className="pt-6">
                  <div className="flex justify-between items-start mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xl">🟡</span>
                        <h4 className="font-semibold text-lg">{commitment.targetTitle}</h4>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        Promised to: <span className="font-medium text-foreground">{commitment.committedTo}</span>
                      </p>
                      <p className="text-sm text-muted-foreground">
                        Due: <span className="font-medium text-foreground">
                          {new Date(commitment.committedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      </p>
                    </div>
                    <Badge className="bg-yellow-500 text-black">
                      {(commitment.currentConfidence * 100).toFixed(0)}% confident
                    </Badge>
                  </div>
                  
                  <div className="bg-black/20 rounded p-3 mt-3">
                    <p className="text-sm font-medium mb-2">💡 What you can do:</p>
                    <div className="space-y-1 text-sm text-muted-foreground">
                      <p>• Move low-priority tasks to next sprint</p>
                      <p>• Add another team member to speed up work</p>
                      <p>• Check for blockers and remove them</p>
                    </div>
                  </div>

                  <div className="flex gap-2 mt-4">
                    <Button size="sm" variant="default" className="flex-1">
                      <Zap className="h-4 w-4 mr-1" />
                      See Options
                    </Button>
                    <Button size="sm" variant="outline" className="flex-1">
                      <Info className="h-4 w-4 mr-1" />
                      View Details
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
            {atRiskCommitments.length > 3 && (
              <Button variant="outline" className="w-full" onClick={() => {}}>
                View All {atRiskCommitments.length} At-Risk Items
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="border-2 border-green-500/50">
          <CardContent className="pt-6">
            <div className="text-center py-8">
              <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
              <h3 className="text-xl font-semibold mb-2">✅ All Clear!</h3>
              <p className="text-muted-foreground">
                No promises are in danger right now. Keep up the great work!
              </p>
              <p className="text-sm text-muted-foreground mt-2">
                💡 Tip: Review your commitments weekly to catch risks early
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Target className="h-5 w-5" />
            Quick Actions
          </CardTitle>
          <CardDescription>Common tasks to manage deliveries</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Button variant="outline" className="justify-start h-auto py-4" onClick={() => setShowNewPromiseModal(true)}>
              <div className="flex items-center gap-3 w-full">
                <Plus className="h-5 w-5 text-blue-500" />
                <div className="text-left flex-1">
                  <div className="font-semibold">Create New Promise</div>
                  <div className="text-xs text-muted-foreground">Make a commitment to a client</div>
                </div>
              </div>
            </Button>
            
            <Button variant="outline" className="justify-start h-auto py-4" onClick={() => {}}>
              <div className="flex items-center gap-3 w-full">
                <TrendingUp className="h-5 w-5 text-purple-500" />
                <div className="text-left flex-1">
                  <div className="font-semibold">Get Delivery Dates</div>
                  <div className="text-xs text-muted-foreground">See when work will be done</div>
                </div>
              </div>
            </Button>
            
            <Button variant="outline" className="justify-start h-auto py-4" onClick={() => {}}>
              <div className="flex items-center gap-3 w-full">
                <Zap className="h-5 w-5 text-orange-500" />
                <div className="text-left flex-1">
                  <div className="font-semibold">Speed Up Delivery</div>
                  <div className="text-xs text-muted-foreground">See how to finish faster</div>
                </div>
              </div>
            </Button>
            
            <Button variant="outline" className="justify-start h-auto py-4" onClick={() => {}}>
              <div className="flex items-center gap-3 w-full">
                <Calendar className="h-5 w-5 text-green-500" />
                <div className="text-left flex-1">
                  <div className="font-semibold">View All Promises</div>
                  <div className="text-xs text-muted-foreground">See commitment tracker</div>
                </div>
              </div>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* New Promise Modal */}
      <NewPromiseModal 
        open={showNewPromiseModal} 
        onOpenChange={setShowNewPromiseModal}
        projectId={projectId}
        onSuccess={loadData}
      />
    </div>
  );
}

// ==========================================
// PREDICTIONS VIEW - SIMPLIFIED LANGUAGE
// ==========================================

function PredictionsView({ projectId }: { projectId: string }) {
  const [predictions, setPredictions] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFirstTimeHelp, setShowFirstTimeHelp] = useState(false);

  // Load existing predictions on mount
  useEffect(() => {
    loadPredictions();
  }, [projectId]);

  const loadPredictions = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getProjectPredictions(projectId);
      if (result.success && result.predictions) {
        setPredictions(result.predictions);
        if (result.predictions.length === 0) {
          setShowFirstTimeHelp(true);
        }
      }
    } catch (err) {
      setError('Failed to load predictions');
    } finally {
      setLoading(false);
    }
  };

  const handleGeneratePredictions = async () => {
    setGenerating(true);
    setError(null);
    try {
      const result = await generateAllPredictions(projectId);
      if (result.success) {
        // Reload predictions after generating
        await loadPredictions();
        setShowFirstTimeHelp(false);
      } else {
        setError(result.error || 'Failed to generate predictions');
      }
    } catch (err) {
      setError('Failed to generate predictions');
    } finally {
      setGenerating(false);
    }
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getConfidenceBadge = (confidence: string) => {
    const colors: Record<string, string> = {
      VERY_HIGH: 'bg-green-500',
      HIGH: 'bg-blue-500',
      MEDIUM: 'bg-yellow-500',
      LOW: 'bg-red-500',
    };
    const labels: Record<string, string> = {
      VERY_HIGH: 'Very Confident',
      HIGH: 'Confident',
      MEDIUM: 'Somewhat Sure',
      LOW: 'Uncertain',
    };
    return (
      <Badge className={colors[confidence] || 'bg-gray-500'}>
        {labels[confidence] || 'PENDING'}
      </Badge>
    );
  };

  return (
    <div className="space-y-4">
      {/* First Time Help - Onboarding */}
      {showFirstTimeHelp && predictions.length === 0 && !generating && (
        <Card className="border-2 border-blue-500/50 bg-blue-500/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              👋 Welcome to Delivery Predictions!
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-base">
              We'll help you know when your work will be done, so you can:
            </p>
            <div className="grid gap-2 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span>Give clients accurate delivery dates</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span>Spot delays before they happen</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-green-500" />
                <span>Make safe promises you can keep</span>
              </div>
            </div>
            <div className="bg-background/50 rounded p-4 border">
              <p className="text-sm font-medium mb-2">🤔 How it works:</p>
              <p className="text-sm text-muted-foreground">
                We analyze your team's past performance and current workload to predict when tasks will be completed. 
                It takes about 10 seconds to run the analysis.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <CardTitle className="flex items-center gap-2">
                Delivery Predictions
                <TooltipProvider>
                  <Tooltip delayDuration={0}>
                    <TooltipTrigger>
                      <HelpCircle className="h-4 w-4 text-muted-foreground" />
                    </TooltipTrigger>
                    <TooltipContent className="max-w-sm">
                      <p>We run thousands of simulations based on your team's past speed and current work to predict when things will be done.</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              </CardTitle>
              <CardDescription>
                When will your tasks be done? Get dates you can trust.
              </CardDescription>
            </div>
            <Button 
              variant="default" 
              onClick={handleGeneratePredictions}
              disabled={generating}
              className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
            >
              {generating ? (
                <>
                  <Clock className="mr-2 h-4 w-4 animate-spin" />
                  Analyzing... ({Math.floor(Math.random() * 5) + 5}s)
                </>
              ) : (
                <>
                  <TrendingUp className="mr-2 h-4 w-4" />
                  Get Delivery Dates
                </>
              )}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {error && (
              <div className="p-3 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                {error}
              </div>
            )}

            {loading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading predictions...
              </div>
            ) : predictions.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <TrendingUp className="h-16 w-16 mx-auto mb-4 opacity-50" />
                <p className="text-lg font-medium mb-2">No predictions yet</p>
                <p className="text-sm mb-6">Click "Get Delivery Dates" to see when your work will be done</p>
                <Button 
                  variant="default" 
                  onClick={handleGeneratePredictions}
                  disabled={generating}
                  size="lg"
                  className="bg-gradient-to-r from-blue-600 to-purple-600"
                >
                  <TrendingUp className="mr-2 h-5 w-5" />
                  Get My First Prediction (Takes 10 sec)
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {predictions.map((prediction) => (
                  <Card key={prediction.id} className="border-2 hover:border-primary/50 transition-colors">
                    <CardHeader className="pb-2">
                      <div className="flex justify-between items-start gap-2">
                        <div className="flex-1 min-w-0">
                          <CardTitle className="text-lg truncate">{prediction.targetTitle || 'Untitled'}</CardTitle>
                          <CardDescription className="text-xs">
                            {prediction.targetType}
                          </CardDescription>
                        </div>
                        {getConfidenceBadge(prediction.confidence)}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {/* Simplified Date Display */}
                      <div className="space-y-2">
                        <TooltipProvider>
                          <Tooltip delayDuration={0}>
                            <TooltipTrigger asChild>
                              <div className="p-3 rounded bg-green-500/10 border border-green-500/20 cursor-help">
                                <p className="text-xs text-green-400 font-medium mb-1">Best Case Scenario</p>
                                <p className="text-lg font-bold text-green-300">
                                  {prediction.p50Date ? formatDate(prediction.p50Date) : 'N/A'}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">If everything goes smoothly</p>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>50% chance of finishing by this date if everything goes well</p>
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip delayDuration={0}>
                            <TooltipTrigger asChild>
                              <div className="p-3 rounded bg-blue-500/10 border border-blue-500/20 cursor-help">
                                <p className="text-xs text-blue-400 font-medium mb-1">Realistic Estimate</p>
                                <p className="text-lg font-bold text-blue-300">
                                  {prediction.p70Date ? formatDate(prediction.p70Date) : 'N/A'}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">Accounting for typical delays</p>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>70% chance of finishing by this date - includes normal delays</p>
                            </TooltipContent>
                          </Tooltip>

                          <Tooltip delayDuration={0}>
                            <TooltipTrigger asChild>
                              <div className="p-3 rounded bg-yellow-500/10 border-2 border-yellow-500/50 cursor-help">
                                <div className="flex items-center gap-1 mb-1">
                                  <Target className="h-3 w-3 text-yellow-400" />
                                  <p className="text-xs text-yellow-400 font-bold">Safe to Promise Clients</p>
                                </div>
                                <p className="text-xl font-bold text-yellow-300">
                                  {prediction.p90Date ? formatDate(prediction.p90Date) : 'N/A'}
                                </p>
                                <p className="text-xs text-muted-foreground mt-1">Very low risk of being late</p>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p>90% chance of finishing by this date - safe for client commitments!</p>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      </div>

                      <div className="pt-2 border-t border-border/50 text-xs text-muted-foreground space-y-1">
                        <div className="flex justify-between">
                          <span>Team Speed:</span>
                          <span>{prediction.historicalVelocity?.toFixed(1)} pts/week</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Updated:</span>
                          <span>{prediction.calculatedAt ? formatDate(prediction.calculatedAt) : 'N/A'}</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Help Section - Simplified */}
      {predictions.length > 0 && (
        <Card className="bg-muted/30">
          <CardHeader>
            <CardTitle className="text-base">💡 How to Use These Dates</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3 text-sm">
              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-green-500/20 flex items-center justify-center text-green-500 font-bold text-xs">
                  1
                </div>
                <div>
                  <p className="font-medium">Best Case = Internal Planning</p>
                  <p className="text-xs text-muted-foreground">Use for internal team goals if everything goes well</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-500 font-bold text-xs">
                  2
                </div>
                <div>
                  <p className="font-medium">Realistic = Most Likely Outcome</p>
                  <p className="text-xs text-muted-foreground">What will probably happen with normal delays</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-500 font-bold text-xs">
                  3
                </div>
                <div>
                  <p className="font-medium">Safe to Promise = Tell Your Clients This Date</p>
                  <p className="text-xs text-muted-foreground">Very low chance of being late - safe for commitments!</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ==========================================
// WHAT-IF SCENARIOS VIEW - INTERACTIVE WIZARD
// ==========================================

function WhatIfScenariosView({ projectId }: { projectId: string }) {
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [addDevs, setAddDevs] = useState(1);
  const [reduceScope, setReduceScope] = useState(10);
  const [showResults, setShowResults] = useState(false);

  const scenarios = [
    {
      id: 'add-devs',
      icon: Users,
      title: 'Add Team Members',
      description: 'See how adding developers speeds up delivery',
      color: 'from-blue-500 to-cyan-500',
      impact: '20-40% faster',
    },
    {
      id: 'reduce-scope',
      icon: Scissors,
      title: 'Remove Features',
      description: 'Impact of cutting lower-priority work',
      color: 'from-purple-500 to-pink-500',
      impact: '~10% per feature',
    },
    {
      id: 'remove-blockers',
      icon: Unlock,
      title: 'Remove Blockers',
      description: 'Unblock tasks waiting on dependencies',
      color: 'from-orange-500 to-red-500',
      impact: 'High impact',
    },
    {
      id: 'custom',
      icon: Zap,
      title: 'Combine Multiple Changes',
      description: 'Mix different approaches together',
      color: 'from-green-500 to-emerald-500',
      impact: 'Custom analysis',
    },
  ];

  const handleSimulate = () => {
    setShowResults(true);
    // In real implementation, call API
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5" />
            Speed Up Your Delivery
          </CardTitle>
          <CardDescription>
            Try different approaches to finish faster - see the impact before you commit
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!selectedScenario ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scenarios.map((scenario) => {
                const Icon = scenario.icon;
                return (
                  <Card 
                    key={scenario.id}
                    className="border-2 hover:border-primary cursor-pointer transition-all hover:scale-[1.02] group relative overflow-hidden"
                    onClick={() => setSelectedScenario(scenario.id)}
                  >
                    <div className={cn(
                      "absolute inset-0 opacity-10 transition-opacity group-hover:opacity-20 bg-gradient-to-br",
                      scenario.color
                    )} />
                    <CardHeader className="relative">
                      <div className="flex items-start gap-3">
                        <div className={cn(
                          "p-2 rounded-lg bg-gradient-to-br",
                          scenario.color
                        )}>
                          <Icon className="h-6 w-6 text-white" />
                        </div>
                        <div className="flex-1">
                          <CardTitle className="text-lg">{scenario.title}</CardTitle>
                          <CardDescription className="mt-1">{scenario.description}</CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="relative">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs text-muted-foreground">Typical Impact</p>
                          <p className="text-sm font-bold">{scenario.impact}</p>
                        </div>
                        <Button variant="ghost" size="sm">
                          Try This <ArrowRight className="h-4 w-4 ml-1" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Back Button */}
              <Button 
                variant="ghost" 
                onClick={() => {
                  setSelectedScenario(null);
                  setShowResults(false);
                }}
              >
                ← Back to Scenarios
              </Button>

              {/* Add Developers Wizard */}
              {selectedScenario === 'add-devs' && (
                <div className="space-y-6">
                  <div className="p-4 rounded-lg bg-blue-500/10 border border-blue-500/20">
                    <h3 className="text-lg font-semibold mb-2">Add Team Members</h3>
                    <p className="text-sm text-muted-foreground">
                      More developers = faster delivery, but takes time for onboarding
                    </p>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">How many developers do you want to add?</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex gap-2">
                        {[1, 2, 3, 4].map((num) => (
                          <Button
                            key={num}
                            variant={addDevs === num ? 'default' : 'outline'}
                            onClick={() => setAddDevs(num)}
                            className="flex-1"
                          >
                            {num} {num === 1 ? 'Developer' : 'Developers'}
                          </Button>
                        ))}
                      </div>

                      {showResults && (
                        <div className="space-y-4 pt-4 border-t">
                          <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium">Current Finish Date:</span>
                              <span className="text-lg font-bold">April 15, 2026</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">New Finish Date:</span>
                              <span className="text-lg font-bold text-green-400">
                                {addDevs === 1 && 'April 8, 2026'}
                                {addDevs === 2 && 'April 3, 2026'}
                                {addDevs === 3 && 'March 29, 2026'}
                                {addDevs === 4 && 'March 25, 2026'}
                              </span>
                            </div>
                            <div className="mt-2 pt-2 border-t border-green-500/20">
                              <span className="text-sm font-bold text-green-400">
                                ✅ Save {addDevs * 7} days!
                              </span>
                            </div>
                          </div>

                          <div className="p-4 rounded-lg border bg-background/50">
                            <h4 className="text-sm font-semibold mb-2">💰 Cost Estimate</h4>
                            <p className="text-sm text-muted-foreground mb-1">
                              {addDevs} developer{addDevs > 1 ? 's' : ''} × 3 weeks × $5K/week
                            </p>
                            <p className="text-lg font-bold">${addDevs * 15}K total cost</p>
                          </div>

                          <div className="p-4 rounded-lg border bg-background/50">
                            <h4 className="text-sm font-semibold mb-2">⚠️ Things to Consider</h4>
                            <ul className="text-sm text-muted-foreground space-y-1">
                              <li>• Takes 1-2 weeks for new devs to get up to speed</li>
                              <li>• Existing team needs time for code reviews</li>
                              <li>• Communication overhead increases with team size</li>
                            </ul>
                          </div>

                          <div className="flex gap-2">
                            <Button className="flex-1">
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Apply This Change
                            </Button>
                            <Button variant="outline" className="flex-1">
                              Try Different Scenario
                            </Button>
                          </div>
                        </div>
                      )}

                      {!showResults && (
                        <Button onClick={handleSimulate} className="w-full" size="lg">
                          <TrendingUp className="h-4 w-4 mr-2" />
                          See Impact (Takes 5 seconds)
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Reduce Scope Wizard */}
              {selectedScenario === 'reduce-scope' && (
                <div className="space-y-6">
                  <div className="p-4 rounded-lg bg-purple-500/10 border border-purple-500/20">
                    <h3 className="text-lg font-semibold mb-2">Remove Features</h3>
                    <p className="text-sm text-muted-foreground">
                      Cut lower-priority work to focus on what matters most
                    </p>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">How much work should we cut?</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div className="flex gap-2">
                        {[10, 20, 30, 40].map((percent) => (
                          <Button
                            key={percent}
                            variant={reduceScope === percent ? 'default' : 'outline'}
                            onClick={() => setReduceScope(percent)}
                            className="flex-1"
                          >
                            {percent}%
                          </Button>
                        ))}
                      </div>

                      {showResults && (
                        <div className="space-y-4 pt-4 border-t">
                          <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium">Current Finish Date:</span>
                              <span className="text-lg font-bold">April 15, 2026</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="text-sm font-medium">New Finish Date:</span>
                              <span className="text-lg font-bold text-green-400">
                                {reduceScope === 10 && 'April 10, 2026'}
                                {reduceScope === 20 && 'April 5, 2026'}
                                {reduceScope === 30 && 'March 30, 2026'}
                                {reduceScope === 40 && 'March 24, 2026'}
                              </span>
                            </div>
                            <div className="mt-2 pt-2 border-t border-green-500/20">
                              <span className="text-sm font-bold text-green-400">
                                ✅ Finish {Math.floor(reduceScope / 2)} days earlier!
                              </span>
                            </div>
                          </div>

                          <div className="p-4 rounded-lg border bg-orange-500/10 border-orange-500/20">
                            <h4 className="text-sm font-semibold mb-2 text-orange-400">⚠️ Trade-offs</h4>
                            <p className="text-sm text-muted-foreground mb-2">
                              Cutting {reduceScope}% of scope means:
                            </p>
                            <ul className="text-sm text-muted-foreground space-y-1">
                              <li>• Payment integration delayed to next release</li>
                              <li>• Mobile app features reduced</li>
                              <li>• May need to update client expectations</li>
                            </ul>
                          </div>

                          <div className="flex gap-2">
                            <Button className="flex-1">
                              <CheckCircle className="h-4 w-4 mr-2" />
                              Apply This Change
                            </Button>
                            <Button variant="outline" className="flex-1">
                              Try Different Scenario
                            </Button>
                          </div>
                        </div>
                      )}

                      {!showResults && (
                        <Button onClick={handleSimulate} className="w-full" size="lg">
                          <TrendingUp className="h-4 w-4 mr-2" />
                          See Impact (Takes 5 seconds)
                        </Button>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Other scenarios */}
              {(selectedScenario === 'remove-blockers' || selectedScenario === 'custom') && (
                <div className="text-center py-12">
                  <p className="text-muted-foreground mb-4">
                    This scenario type is coming soon!
                  </p>
                  <Button variant="outline" onClick={() => setSelectedScenario(null)}>
                    Try Different Scenario
                  </Button>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ==========================================
// COMMITMENTS VIEW - TRAFFIC LIGHT CARDS
// ==========================================

function CommitmentsView({ projectId }: { projectId: string }) {
  const [commitments, setCommitments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewPromiseModal, setShowNewPromiseModal] = useState(false);

  useEffect(() => {
    loadCommitments();
  }, [projectId]);

  const loadCommitments = async () => {
    setLoading(true);
    const result = await getProjectCommitments(projectId);
    if (result.success && result.commitments) {
      // Sort by status priority: At Risk > Delayed > Pending > On Track > Delivered > Missed
      const sorted = result.commitments.sort((a: any, b: any) => {
        const priority: Record<string, number> = {
          AT_RISK: 1,
          DELAYED: 2,
          PENDING: 3,
          ON_TRACK: 4,
          DELIVERED: 5,
          MISSED: 6,
        };
        return (priority[a.status] || 99) - (priority[b.status] || 99);
      });
      setCommitments(sorted);
    }
    setLoading(false);
  };

  const getStatusConfig = (status: string) => {
    const configs: Record<string, { 
      emoji: string; 
      label: string; 
      color: string; 
      bgColor: string;
      borderColor: string;
      description: string;
    }> = {
      ON_TRACK: {
        emoji: '🟢',
        label: 'On Track',
        color: 'text-green-400',
        bgColor: 'bg-green-500/5',
        borderColor: 'border-green-500/30',
        description: 'Looking good! No action needed.',
      },
      AT_RISK: {
        emoji: '🟡',
        label: 'Needs Attention',
        color: 'text-yellow-400',
        bgColor: 'bg-yellow-500/5',
        borderColor: 'border-yellow-500/50',
        description: 'Might be late - review below.',
      },
      DELAYED: {
        emoji: '🔴',
        label: 'Delayed',
        color: 'text-red-400',
        bgColor: 'bg-red-500/5',
        borderColor: 'border-red-500/50',
        description: 'Running behind - take action now!',
      },
      DELIVERED: {
        emoji: '✅',
        label: 'Delivered',
        color: 'text-green-400',
        bgColor: 'bg-green-500/10',
        borderColor: 'border-green-500/30',
        description: 'Successfully completed!',
      },
      MISSED: {
        emoji: '❌',
        label: 'Missed',
        color: 'text-red-400',
        bgColor: 'bg-red-500/10',
        borderColor: 'border-red-500/30',
        description: 'Deadline was missed.',
      },
      PENDING: {
        emoji: '⚪',
        label: 'Pending',
        color: 'text-gray-400',
        bgColor: 'bg-gray-500/5',
        borderColor: 'border-gray-500/30',
        description: 'Not started yet.',
      },
    };
    return configs[status] || configs.PENDING;
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const getDaysUntil = (date: Date | string) => {
    const days = Math.ceil((new Date(date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    if (days < 0) return `${Math.abs(days)} days  late`;
    if (days === 0) return 'Due today';
    if (days === 1) return 'Due tomorrow';
    return `in ${days} days`;
  };

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                My Promises to Clients
              </CardTitle>
              <CardDescription>Track what you promised vs. when you'll actually deliver</CardDescription>
            </div>
            <Button onClick={() => setShowNewPromiseModal(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New Promise
            </Button>
          </div>
        </CardHeader>
      </Card>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">
          <Clock className="h-12 w-12 mx-auto mb-4 animate-spin opacity-50" />
          <p>Loading your promises...</p>
        </div>
      ) : commitments.length === 0 ? (
        <Card>
          <CardContent className="pt-12 pb-12">
            <div className="text-center">
              <Calendar className="h-16 w-16 mx-auto mb-4 opacity-20" />
              <h3 className="text-xl font-semibold mb-2">No Promises Yet</h3>
              <p className="text-muted-foreground mb-6">
                Create a promise when you commit a delivery date to a client
              </p>
              <div className="inline-block text-left bg-muted/30 rounded-lg p-4 max-w-md">
                <p className="text-sm font-medium mb-2">💡 Why track promises?</p>
                <ul className="text-sm text-muted-foreground space-y-1">
                  <li>• Know if you'll hit your commitments</li>
                  <li>• Get alerts before deadlines are missed</li>
                  <li>• Build trust with clients by staying transparent</li>
                </ul>
              </div>
              <div className="mt-6">
                <Button size="lg" onClick={() => setShowNewPromiseModal(true)}>
                  <Plus className="mr-2 h-5 w-5" />
                  Create Your First Promise
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {commitments.map((commitment) => {
            const config = getStatusConfig(commitment.status);
            const daysUntil = getDaysUntil(commitment.committedDate);
            const isUrgent = commitment.status === 'AT_RISK' || commitment.status === 'DELAYED';

            return (
              <Card 
                key={commitment.id} 
                className={cn(
                  "border-2 transition-all hover:scale-[1.01]",
                  config.borderColor,
                  config.bgColor
                )}
              >
                <CardContent className="pt-6">
                  {/* Header Row */}
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-2xl">{config.emoji}</span>
                        <h3 className="text-xl font-semibold">{commitment.targetTitle}</h3>
                      </div>
                      <div className="space-y-1 text-sm">
                        <p className="flex items-center gap-2 text-muted-foreground">
                          <Users className="h-4 w-4" />
                          <span>Promised to: <span className="font-medium text-foreground">{commitment.committedTo}</span></span>
                        </p>
                        <p className="flex items-center gap-2 text-muted-foreground">
                          <Calendar className="h-4 w-4" />
                          <span>Due: <span className={cn("font-medium", isUrgent ? "text-red-400" : "text-foreground")}>
                            {formatDate(commitment.committedDate)} ({daysUntil})
                          </span></span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <Badge className={cn(
                        "text-sm px-3 py-1",
                        commitment.status === 'ON_TRACK' && "bg-green-500",
                        commitment.status === 'AT_RISK' && "bg-yellow-500 text-black",
                        commitment.status === 'DELAYED' && "bg-red-500",
                        commitment.status === 'DELIVERED' && "bg-green-500",
                        commitment.status === 'MISSED' && "bg-red-500"
                      )}>
                        {config.label}
                      </Badge>
                    </div>
                  </div>

                  {/* Metrics Row */}
                  <div className="grid grid-cols-3 gap-4 py-3 bg-background/50 rounded-lg px-3 mb-4">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Confidence</p>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-background rounded-full h-2 overflow-hidden">
                          <div 
                            className={cn(
                              "h-full transition-all",
                              commitment.currentConfidence >= 0.7 ? "bg-green-500" :
                              commitment.currentConfidence >= 0.5 ? "bg-yellow-500" :
                              "bg-red-500"
                            )}
                            style={{ width: `${commitment.currentConfidence * 100}%` }}
                          />
                        </div>
                        <span className="text-sm font-bold">
                          {(commitment.currentConfidence * 100).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    
                    {commitment.revenueImpact && (
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">Revenue</p>
                        <p className="text-sm font-bold">
                          ${(commitment.revenueImpact / 1000).toFixed(0)}K
                        </p>
                      </div>
                    )}

                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Type</p>
                      <p className="text-sm font-medium">{commitment.targetType}</p>
                    </div>
                  </div>

                  {/* Status Message */}
                  <div className={cn(
                    "p-3 rounded-lg mb-4 text-sm",
                    commitment.status === 'ON_TRACK' && "bg-green-500/10 border border-green-500/20",
                    commitment.status === 'AT_RISK' && "bg-yellow-500/10 border border-yellow-500/20",
                    commitment.status === 'DELAYED' && "bg-red-500/10 border border-red-500/20",
                    commitment.status === 'DELIVERED' && "bg-green-500/10 border border-green-500/20"
                  )}>
                    <p className="font-medium mb-1">{config.description}</p>
                    
                    {commitment.status === 'AT_RISK' && (
                      <div className="mt-2 text-xs space-y-1">
                        <p className="font-semibold">💡 What you can do:</p>
                        <p>• Move 2-3 low-priority tasks to next sprint</p>
                        <p>• Add another developer to speed up work</p>
                        <p>• Check for blockers preventing progress</p>
                      </div>
                    )}
                    
                    {commitment.status === 'DELAYED' && (
                      <div className="mt-2 text-xs space-y-1">
                        <p className="font-semibold">🚨 Immediate actions:</p>
                        <p>• Notify client about delay ASAP</p>
                        <p>• Cut scope to focus on must-haves</p>
                        <p>• Review what's blocking progress</p>
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-2">
                    {(commitment.status === 'AT_RISK' || commitment.status === 'DELAYED') && (
                      <>
                        <Button size="sm" variant="default" className="flex-1">
                          <Zap className="h-4 w-4 mr-1" />
                          Speed Up
                        </Button>
                        <Button size="sm" variant="outline" className="flex-1">
                          <Info className="h-4 w-4 mr-1" />
                          Details
                        </Button>
                        <Button size="sm" variant="outline">
                          <Calendar className="h-4 w-4 mr-1" />
                          Notify Client
                        </Button>
                      </>
                    )}
                    {commitment.status === 'ON_TRACK' && (
                      <>
                        <Button size="sm" variant="outline" className="flex-1">
                          <Info className="h-4 w-4 mr-1" />
                          View Details
                        </Button>
                        <Button size="sm" variant="outline">
                          <Calendar className="h-4 w-4 mr-1" />
                          Update Client
                        </Button>
                      </>
                    )}
                    {commitment.status === 'DELIVERED' && (
                      <Button size="sm" variant="outline" className="w-full">
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Mark as Complete
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* New Promise Modal */}
      <NewPromiseModal 
        open={showNewPromiseModal} 
        onOpenChange={setShowNewPromiseModal}
        projectId={projectId}
        onSuccess={loadCommitments}
      />
    </div>
  );
}

// ==========================================
// NEW PROMISE MODAL
// ==========================================

interface NewPromiseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  onSuccess: () => void;
}

function NewPromiseModal({ open, onOpenChange, projectId, onSuccess }: NewPromiseModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issues, setIssues] = useState<any[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  
  // Form state
  const [targetType, setTargetType] = useState<'ISSUE' | 'SPRINT'>('ISSUE');
  const [targetId, setTargetId] = useState('');
  const [targetTitle, setTargetTitle] = useState('');
  const [committedTo, setCommittedTo] = useState('');
  const [committedDate, setCommittedDate] = useState('');
  const [revenueImpact, setRevenueImpact] = useState('');
  const [notes, setNotes] = useState('');

  // Load issues and sprints when modal opens
  useEffect(() => {
    if (open) {
      loadTargets();
    }
  }, [open, projectId]);

  const loadTargets = async () => {
    try {
      // Load issues
      const issuesResult = await getProjectIssues(projectId);
      if (issuesResult.data) {
        setIssues(issuesResult.data.filter((issue: any) => !issue.isArchived));
      }

      // Load sprints
      const sprintsResult = await getProjectSprints(projectId);
      if (sprintsResult.data) {
        setSprints(sprintsResult.data);
      }
    } catch (err) {
      console.error('Failed to load targets:', err);
    }
  };

  const handleTargetChange = (value: string) => {
    setTargetId(value);
    // Auto-fill title based on selection
    if (targetType === 'ISSUE') {
      const issue = issues.find(i => i.id === value);
      if (issue) setTargetTitle(issue.title);
    } else {
      const sprint = sprints.find(s => s.id === value);
      if (sprint) setTargetTitle(sprint.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Validation
      if (!targetId || !targetTitle || !committedTo || !committedDate) {
        setError('Please fill in all required fields');
        setLoading(false);
        return;
      }

      // Call API
      const result = await createDeliveryCommitment(
        projectId,
        targetId,
        targetType,
        targetTitle,
        new Date(committedDate),
        committedTo,
        revenueImpact ? parseFloat(revenueImpact) : undefined
      );

      if (result.success) {
        // Reset form
        setTargetId('');
        setTargetTitle('');
        setCommittedTo('');
        setCommittedDate('');
        setRevenueImpact('');
        setNotes('');
        
        // Close modal and refresh
        onOpenChange(false);
        onSuccess();
      } else {
        setError(result.error || 'Failed to create promise');
      }
    } catch (err) {
      setError('An unexpected error occurred');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Calendar className="h-5 w-5" />
            Create New Promise to Client
          </DialogTitle>
          <DialogDescription>
            Make a commitment for when you'll deliver work. We'll track confidence and alert you if there's a risk of being late.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-3 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              {error}
            </div>
          )}

          {/* What are you promising? */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="targetType" className="text-base font-semibold">
                What are you promising to deliver?
              </Label>
              <p className="text-xs text-muted-foreground mt-1">Choose whether this is for a specific task or entire sprint</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant={targetType === 'ISSUE' ? 'default' : 'outline'}
                onClick={() => {
                  setTargetType('ISSUE');
                  setTargetId('');
                  setTargetTitle('');
                }}
                className="h-auto py-4"
              >
                <div className="text-left w-full">
                  <div className="font-semibold">Specific Task/Issue</div>
                  <div className="text-xs opacity-80">Promise one piece of work</div>
                </div>
              </Button>
              <Button
                type="button"
                variant={targetType === 'SPRINT' ? 'default' : 'outline'}
                onClick={() => {
                  setTargetType('SPRINT');
                  setTargetId('');
                  setTargetTitle('');
                }}
                className="h-auto py-4"
              >
                <div className="text-left w-full">
                  <div className="font-semibold">Entire Sprint</div>
                  <div className="text-xs opacity-80">Promise all sprint work</div>
                </div>
              </Button>
            </div>

            <div className="space-y-2">
              <Label htmlFor="target">
                Select {targetType === 'ISSUE' ? 'Issue' : 'Sprint'} <span className="text-red-500">*</span>
              </Label>
              <Select value={targetId} onValueChange={handleTargetChange}>
                <SelectTrigger>
                  <SelectValue placeholder={`Choose a ${targetType === 'ISSUE' ? 'task/issue' : 'sprint'}...`} />
                </SelectTrigger>
                <SelectContent>
                  {targetType === 'ISSUE' ? (
                    issues.length > 0 ? (
                      issues.map((issue) => (
                        <SelectItem key={issue.id} value={issue.id}>
                          {issue.title}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="none" disabled>No issues found</SelectItem>
                    )
                  ) : (
                    sprints.length > 0 ? (
                      sprints.map((sprint) => (
                        <SelectItem key={sprint.id} value={sprint.id}>
                          {sprint.name}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="none" disabled>No sprints found</SelectItem>
                    )
                  )}
                </SelectContent>
              </Select>
            </div>

            {targetTitle && (
              <div className="p-3 rounded bg-blue-500/10 border border-blue-500/20">
                <p className="text-sm font-medium mb-1">You're promising:</p>
                <p className="text-base font-semibold">{targetTitle}</p>
              </div>
            )}
          </div>

          {/* Who and When */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="committedTo">
                Who are you promising this to? <span className="text-red-500">*</span>
              </Label>
              <p className="text-xs text-muted-foreground mt-1">Client name, stakeholder, or team</p>
              <Input
                id="committedTo"
                value={committedTo}
                onChange={(e) => setCommittedTo(e.target.value)}
                placeholder="e.g., Acme Corp, Product Team, John Smith"
                className="mt-2"
                required
              />
            </div>

            <div>
              <Label htmlFor="committedDate">
                Promise Date (when you'll deliver) <span className="text-red-500">*</span>
              </Label>
              <p className="text-xs text-muted-foreground mt-1">
                💡 Tip: Choose the "Safe to Promise" date from predictions to reduce risk
              </p>
              <Input
                id="committedDate"
                type="date"
                value={committedDate}
                onChange={(e) => setCommittedDate(e.target.value)}
                className="mt-2"
                min={new Date().toISOString().split('T')[0]}
                required
              />
            </div>
          </div>

          {/* Optional Fields */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="revenueImpact">Revenue Impact (Optional)</Label>
              <p className="text-xs text-muted-foreground mt-1">Dollar value of this deal or opportunity</p>
              <div className="relative mt-2">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">$</span>
                <Input
                  id="revenueImpact"
                  type="number"
                  value={revenueImpact}
                  onChange={(e) => setRevenueImpact(e.target.value)}
                  placeholder="50000"
                  className="pl-7"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="notes">Notes (Optional)</Label>
              <p className="text-xs text-muted-foreground mt-1">Any additional context or details</p>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any important details about this promise..."
                className="mt-2 resize-none"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading || !targetId || !committedTo || !committedDate}>
              {loading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Creating Promise...
                </>
              ) : (
                <>
                  <CheckCircle className="mr-2 h-4 w-4" />
                  Create Promise
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
