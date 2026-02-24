"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Sparkles,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  AlertTriangle,
  Target,
  Loader2,
  CheckCircle2,
  X,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"

interface Recommendation {
  id: string
  type: "REASSIGN_TASK" | "DELAY_TASK" | "SPLIT_TASK" | "REBALANCE_WORKLOAD"
  title: string
  description: string
  status: "PENDING" | "ACCEPTED" | "MODIFIED" | "REJECTED"
  deliveryProbabilityChange: number | null
  costImpactPercent: number | null
  burnoutRiskChange: number | null
  projectName: string
}

interface AtRiskCommitment {
  id: string
  projectName: string
  dueDate: string
  status: "AT_RISK" | "DELAYED"
  riskLevel: "LOW" | "MEDIUM" | "HIGH"
  revenueImpact: number | null
}

interface AIInsightsWidgetProps {
  recommendations: Recommendation[]
  atRiskCommitments: AtRiskCommitment[]
  isLoading?: boolean
  onAcceptRecommendation?: (id: string) => void
  onRejectRecommendation?: (id: string) => void
}

export default function AIInsightsWidget({
  recommendations = [],
  atRiskCommitments = [],
  isLoading,
  onAcceptRecommendation,
  onRejectRecommendation,
}: AIInsightsWidgetProps) {
  const router = useRouter()
  const [processingRecommendation, setProcessingRecommendation] = useState<string | null>(null)

  const getRecommendationIcon = (type: Recommendation["type"]) => {
    switch (type) {
      case "REASSIGN_TASK":
        return <RefreshCw className="h-4 w-4" />
      case "REBALANCE_WORKLOAD":
        return <TrendingUp className="h-4 w-4" />
      case "DELAY_TASK":
        return <AlertTriangle className="h-4 w-4" />
      case "SPLIT_TASK":
        return <Target className="h-4 w-4" />
    }
  }

  const getRecommendationTypeLabel = (type: Recommendation["type"]) => {
    switch (type) {
      case "REASSIGN_TASK":
        return "Task Reassignment"
      case "REBALANCE_WORKLOAD":
        return "Workload Rebalance"
      case "DELAY_TASK":
        return "Reschedule Task"
      case "SPLIT_TASK":
        return "Split Task"
    }
  }

  const getRiskBadge = (level: AtRiskCommitment["riskLevel"]) => {
    switch (level) {
      case "HIGH":
        return (
          <Badge variant="destructive" className="rounded-lg">
            High Risk
          </Badge>
        )
      case "MEDIUM":
        return (
          <Badge className="rounded-lg bg-orange-500/10 text-orange-500 border-orange-500/50">
            Medium Risk
          </Badge>
        )
      case "LOW":
        return (
          <Badge className="rounded-lg bg-yellow-500/10 text-yellow-500 border-yellow-500/50">
            Low Risk
          </Badge>
        )
    }
  }

  const handleAccept = async (id: string) => {
    setProcessingRecommendation(id)
    await onAcceptRecommendation?.(id)
    setProcessingRecommendation(null)
  }

  const handleReject = async (id: string) => {
    setProcessingRecommendation(id)
    await onRejectRecommendation?.(id)
    setProcessingRecommendation(null)
  }

  if (isLoading) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5" />
            AI Insights
          </CardTitle>
          <CardDescription>Recommendations and risk alerts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center p-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!recommendations.length && !atRiskCommitments.length) {
    return (
      <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
        <CardHeader className="flex-shrink-0">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="h-5 w-5" />
            AI Insights
          </CardTitle>
          <CardDescription>Recommendations and risk alerts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle2 className="h-12 w-12 text-green-500/50 mb-4" />
            <p className="text-sm font-medium text-green-500 mb-1">All systems optimal</p>
            <p className="text-xs text-muted-foreground">No recommendations or risks at this time</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="col-span-12 md:col-span-6 h-[500px] flex flex-col">
      <CardHeader className="flex-shrink-0">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="h-5 w-5" />
              AI Insights
            </CardTitle>
            <CardDescription>
              {recommendations.length + atRiskCommitments.length} insight{recommendations.length + atRiskCommitments.length !== 1 ? 's' : ''}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 overflow-y-auto space-y-3">
        {/* At-risk commitments */}
        {atRiskCommitments.slice(0, 2).map((commitment) => (
          <div
            key={commitment.id}
            className="rounded-lg border border-destructive/50 bg-destructive/10 p-3"
          >
            <div className="flex items-start justify-between mb-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <span className="text-sm font-semibold text-destructive">
                  Commitment at Risk
                </span>
              </div>
              {getRiskBadge(commitment.riskLevel)}
            </div>
            <p className="text-sm mb-2">{commitment.projectName}</p>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Due: {new Date(commitment.dueDate).toLocaleDateString()}</span>
              {commitment.revenueImpact && (
                <span className="text-destructive font-medium">
                  ${commitment.revenueImpact.toLocaleString()} at stake
                </span>
              )}
            </div>
          </div>
        ))}

        {/* Recommendations */}
        {recommendations.slice(0, 3).map((rec) => {
          const isProcessing = processingRecommendation === rec.id

          return (
            <div
              key={rec.id}
              className="rounded-lg border bg-card p-3 hover:bg-accent/50 transition-colors"
            >
              <div className="flex items-start gap-2 mb-2">
                <div className="mt-0.5 text-primary">
                  {getRecommendationIcon(rec.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-semibold text-primary">
                      {getRecommendationTypeLabel(rec.type)}
                    </span>
                    <Badge variant="outline" className="text-[10px] h-4">
                      {rec.projectName}
                    </Badge>
                  </div>
                  <p className="text-sm mb-2">{rec.description}</p>

                  {/* Impact metrics */}
                  <div className="flex flex-wrap gap-2 mb-2">
                    {rec.deliveryProbabilityChange !== null && (
                      <div className="flex items-center gap-1 text-xs">
                        {rec.deliveryProbabilityChange > 0 ? (
                          <TrendingUp className="h-3 w-3 text-green-500" />
                        ) : (
                          <TrendingDown className="h-3 w-3 text-red-500" />
                        )}
                        <span
                          className={
                            rec.deliveryProbabilityChange > 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {rec.deliveryProbabilityChange > 0 ? "+" : ""}
                          {rec.deliveryProbabilityChange}% delivery
                        </span>
                      </div>
                    )}
                    {rec.burnoutRiskChange !== null && (
                      <div className="flex items-center gap-1 text-xs">
                        {rec.burnoutRiskChange < 0 ? (
                          <TrendingDown className="h-3 w-3 text-green-500" />
                        ) : (
                          <TrendingUp className="h-3 w-3 text-red-500" />
                        )}
                        <span
                          className={
                            rec.burnoutRiskChange < 0 ? "text-green-500" : "text-red-500"
                          }
                        >
                          {rec.burnoutRiskChange > 0 ? "+" : ""}
                          {rec.burnoutRiskChange}% burnout
                        </span>
                      </div>
                    )}
                    {rec.costImpactPercent !== null && (
                      <span className="text-xs text-muted-foreground">
                        {rec.costImpactPercent > 0 ? "+" : ""}
                        {rec.costImpactPercent}% cost
                      </span>
                    )}
                  </div>

                  {/* Action buttons */}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handleAccept(rec.id)}
                      disabled={isProcessing}
                      className="h-7 text-xs bg-white hover:bg-gray-50"
                    >
                      {isProcessing ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Accept"
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleReject(rec.id)}
                      disabled={isProcessing}
                      className="h-7 text-xs"
                    >
                      <X className="h-3 w-3 mr-1" />
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )
        })}

        {(recommendations.length > 3 || atRiskCommitments.length > 2) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/projects")}
            className="w-full"
          >
            View All Insights
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
