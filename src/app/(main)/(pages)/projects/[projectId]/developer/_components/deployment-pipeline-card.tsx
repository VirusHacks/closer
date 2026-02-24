'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Rocket, CheckCircle2, XCircle, Clock, Server } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { formatDistanceToNow } from 'date-fns'

type Environment = {
  status: 'deployed' | 'pending' | 'failed'
  timestamp: string
  version: string
}

type DeploymentData = {
  staging: Environment
  production: Environment
  lastDeploymentByUser: {
    success: boolean
    timestamp: string
  }
}

type Props = {
  data: DeploymentData | null
  isLoading?: boolean
}

export default function DeploymentPipelineCard({ data, isLoading }: Props) {
  if (isLoading) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="h-5 w-5" />
            Deployments
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-8 text-sm text-white/60">
            Loading deployment status...
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!data) {
    return (
      <Card className="border-white/10 bg-[#111111]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Rocket className="h-5 w-5" />
            Deployments
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8 text-sm text-white/60">
            No deployment data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const { staging, production, lastDeploymentByUser } = data

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'deployed':
        return {
          icon: CheckCircle2,
          label: 'Deployed',
          bgClass: 'bg-white/10',
          borderClass: 'border-white/20',
        }
      case 'failed':
        return {
          icon: XCircle,
          label: 'Failed',
          bgClass: 'bg-white/30',
          borderClass: 'border-white/40',
        }
      case 'pending':
        return {
          icon: Clock,
          label: 'Pending',
          bgClass: 'bg-white/10',
          borderClass: 'border-white/20',
        }
      default:
        return {
          icon: Server,
          label: 'Unknown',
          bgClass: 'bg-white/5',
          borderClass: 'border-white/10',
        }
    }
  }

  const renderEnvironment = (name: string, env: Environment) => {
    const config = getStatusConfig(env.status)
    const StatusIcon = config.icon
    const isRecent = Date.now() - new Date(env.timestamp).getTime() < 3600000 // 1 hour

    return (
      <div className={cn(
        'rounded-lg border p-4 space-y-3',
        config.borderClass,
        config.bgClass
      )}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <StatusIcon className="h-4 w-4" />
            <span className="text-sm font-semibold">{name}</span>
          </div>
          <Badge
            variant="outline"
            className={cn(
              'text-xs',
              env.status === 'deployed' ? 'border-white/30 bg-white/15 font-semibold' :
              env.status === 'failed' ? 'border-white/40 bg-white/20 font-bold' :
              'border-white/20 bg-white/10'
            )}
          >
            {config.label}
          </Badge>
        </div>
        
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Version</span>
            <span className="font-mono font-medium">{env.version}</span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/60">Deployed</span>
            <span className={cn(isRecent && 'font-semibold')}>
              {formatDistanceToNow(new Date(env.timestamp), { addSuffix: true })}
            </span>
          </div>
        </div>
      </div>
    )
  }

  return (
    <Card className="border-white/10 bg-[#111111]">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Rocket className="h-5 w-5" />
          Deployments
        </CardTitle>
        <CardDescription>Environment status</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Environments */}
        <div className="space-y-3">
          {renderEnvironment('Staging', staging)}
          {renderEnvironment('Production', production)}
        </div>

        {/* Your Last Deployment */}
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Your Last Deployment</h4>
          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {lastDeploymentByUser.success ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <span className="text-sm font-medium">
                  {lastDeploymentByUser.success ? 'Successful' : 'Failed'}
                </span>
              </div>
              <span className="text-xs text-white/60">
                {formatDistanceToNow(new Date(lastDeploymentByUser.timestamp), { addSuffix: true })}
              </span>
            </div>
          </div>
        </div>

        {/* Deployment Insights */}
        {staging.status === 'deployed' && production.version !== staging.version && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm">
            <p className="font-semibold">ℹ Staging Ahead of Production</p>
            <p className="text-white/70 mt-1">
              Staging ({staging.version}) has changes not yet in production ({production.version}).
            </p>
          </div>
        )}
        
        {production.status === 'failed' && (
          <div className="rounded-lg border-2 border-white/40 bg-white/20 p-4 text-sm">
            <p className="font-bold">✗ Production Deployment Failed</p>
            <p className="text-white/70 mt-1">
              Immediate action required. Check deployment logs and rollback if needed.
            </p>
          </div>
        )}

        {staging.status === 'deployed' && production.status === 'deployed' && staging.version === production.version && (
          <div className="rounded-lg border border-white/20 bg-white/10 p-4 text-sm text-center">
            <p className="font-semibold">✓ Environments in Sync</p>
            <p className="text-white/70 mt-1">All environments running the same version</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
