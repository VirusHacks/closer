'use client'

import React, { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, Bell } from 'lucide-react'
import { cn } from '@/lib/utils'

type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
type AlertType =
  | 'BUDGET_OVERRUN'
  | 'THRESHOLD_WARNING'
  | 'HIGH_BURN_RATE'
  | 'LOW_RUNWAY'
  | 'COST_ANOMALY'
  | 'DELIVERY_SLIP'
  | 'MARGIN_RISK'

type Alert = {
  id: string
  type: AlertType
  severity: AlertSeverity
  message: string
  threshold: number | null
  currentValue: number | null
  triggeredAt: Date
}

type AlertData = {
  alerts: Alert[]
  criticalCount: number
  highCount: number
  mediumCount: number
}

type Props = {
  data: AlertData | null
  isLoading?: boolean
}

export default function BudgetAlertsCard({ data, isLoading }: Props) {
  const [selectedSeverity, setSelectedSeverity] = useState<AlertSeverity | 'ALL'>('ALL')

  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Budget Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading alerts...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.alerts.length === 0) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            Budget Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            <p>✓ No active alerts</p>
            <p className="text-xs mt-2">All budget metrics are within normal ranges.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  const { alerts, criticalCount, highCount, mediumCount } = data

  const filteredAlerts =
    selectedSeverity === 'ALL' ? alerts : alerts.filter((a) => a.severity === selectedSeverity)

  const getSeverityStyles = (severity: AlertSeverity) => {
    switch (severity) {
      case 'CRITICAL':
        return 'border-white/40 bg-white/20'
      case 'HIGH':
        return 'border-white/30 bg-white/15'
      case 'MEDIUM':
        return 'border-white/20 bg-white/10'
      case 'LOW':
        return 'border-white/10 bg-white/5'
      default:
        return 'border-white/10 bg-white/5'
    }
  }

  const getAlertIcon = (type: AlertType) => {
    switch (type) {
      case 'BUDGET_OVERRUN':
      case 'THRESHOLD_WARNING':
        return '⚠'
      case 'HIGH_BURN_RATE':
      case 'LOW_RUNWAY':
      case 'DELIVERY_SLIP':
        return '⏰'
      case 'MARGIN_RISK':
        return '⚠'
      case 'COST_ANOMALY':
        return 'ℹ'
      default:
        return 'ℹ'
    }
  }

  const formatDate = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(date))
  }

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Budget Alerts
        </CardTitle>
        <CardDescription>{alerts.length} active alerts</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Summary Stats */}
        <div className="grid grid-cols-4 gap-3">
          <button
            onClick={() => setSelectedSeverity('ALL')}
            className={cn(
              'rounded-lg border p-3 text-center transition-all',
              selectedSeverity === 'ALL'
                ? 'border-white/40 bg-white/20'
                : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
            )}
          >
            <p className="text-xl font-bold">{alerts.length}</p>
            <p className="text-xs text-white/60">All</p>
          </button>
          <button
            onClick={() => setSelectedSeverity('CRITICAL')}
            className={cn(
              'rounded-lg border p-3 text-center transition-all',
              selectedSeverity === 'CRITICAL'
                ? 'border-white/40 bg-white/20'
                : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
            )}
          >
            <p className={cn('text-xl font-bold', criticalCount > 0 && 'font-bold')}>
              {criticalCount}
            </p>
            <p className="text-xs text-white/60">Critical</p>
          </button>
          <button
            onClick={() => setSelectedSeverity('HIGH')}
            className={cn(
              'rounded-lg border p-3 text-center transition-all',
              selectedSeverity === 'HIGH'
                ? 'border-white/40 bg-white/20'
                : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
            )}
          >
            <p className={cn('text-xl font-bold', highCount > 0 && 'font-semibold')}>{highCount}</p>
            <p className="text-xs text-white/60">High</p>
          </button>
          <button
            onClick={() => setSelectedSeverity('MEDIUM')}
            className={cn(
              'rounded-lg border p-3 text-center transition-all',
              selectedSeverity === 'MEDIUM'
                ? 'border-white/40 bg-white/20'
                : 'border-white/10 bg-white/5 hover:border-white/20 hover:bg-white/10'
            )}
          >
            <p className="text-xl font-bold">{mediumCount}</p>
            <p className="text-xs text-white/60">Medium</p>
          </button>
        </div>

        {/* Alerts List */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-white/80">
            {selectedSeverity === 'ALL' ? 'ALL ALERTS' : `${selectedSeverity} SEVERITY`}
          </p>
          <div className="max-h-[500px] space-y-3 overflow-y-auto pr-2">
            {filteredAlerts.length === 0 ? (
              <div className="text-center py-6 text-sm text-white/60">
                No {selectedSeverity.toLowerCase()} severity alerts
              </div>
            ) : (
              filteredAlerts.map((alert) => (
                <div key={alert.id} className={cn('rounded-lg border p-4', getSeverityStyles(alert.severity))}>
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-start gap-2 flex-1">
                      <span className="text-lg flex-shrink-0">{getAlertIcon(alert.type)}</span>
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <Badge className="border-white/20 bg-white/10 text-white text-xs">
                            {alert.type.replace(/_/g, ' ')}
                          </Badge>
                          <Badge
                            className={cn(
                              'text-xs',
                              alert.severity === 'CRITICAL' && 'border-white/40 bg-white/20 font-bold',
                              alert.severity === 'HIGH' && 'border-white/30 bg-white/15 font-semibold',
                              alert.severity === 'MEDIUM' && 'border-white/20 bg-white/10',
                              alert.severity === 'LOW' && 'border-white/10 bg-white/5'
                            )}
                          >
                            {alert.severity}
                          </Badge>
                        </div>
                        <p className="text-sm text-white/90">{alert.message}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-white/60 mt-3 pt-3 border-t border-white/10">
                    <span>Threshold: {alert.threshold}%</span>
                    <span>{formatDate(alert.triggeredAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Critical Alert Summary */}
        {criticalCount > 0 && (
          <div className="rounded-lg border-2 border-white/40 bg-white/20 p-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 flex-shrink-0" />
              <div>
                <p className="text-sm font-bold">⚠ {criticalCount} Critical Alert{criticalCount > 1 ? 's' : ''}</p>
                <p className="text-xs text-white/70 mt-1">
                  Immediate attention required. Review budget status and take corrective action.
                </p>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
