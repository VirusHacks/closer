'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ForecastScope } from '@/lib/forecast/project-data'
import type { ForecastDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import { getDeliveryForecast, getDeliveryOptions, listForecastScopes } from '../../_actions/delivery-engine-actions'
import { CommitmentsView } from './delivery-engine-client'
import { AccuracyCard } from './forecast/accuracy-card'
import { ContractSettings } from './forecast/contract-settings'
import { ForecastHero } from './forecast/forecast-hero'
import { MoneyPanel } from './forecast/money-panel'
import { OptionsPanel } from './forecast/options-panel'
import { PaceChart } from './forecast/pace-chart'

type ScopeOption = { key: string; label: string; scope: ForecastScope }

function scopeKey(scope: ForecastScope) {
  return scope.type === 'SPRINT' ? `sprint:${scope.sprintId}` : scope.type === 'ISSUE' ? `issue:${scope.issueId}` : 'project'
}

export function DeliveryWorkspace({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState('forecast')
  const [scopes, setScopes] = useState<ScopeOption[]>([{ key: 'project', label: 'Whole project', scope: { type: 'PROJECT' } }])
  const [scope, setScope] = useState<ForecastScope>({ type: 'PROJECT' })
  const [forecast, setForecast] = useState<ForecastDTO | null>(null)
  const [comparison, setComparison] = useState<OptionsComparisonDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    async (s: ForecastScope) => {
      setLoading(true)
      setError(null)
      const [f, o] = await Promise.all([getDeliveryForecast(projectId, s), getDeliveryOptions(projectId, s)])
      if (!f.success) {
        setError(f.error)
        setForecast(null)
      } else setForecast(f.forecast)
      setComparison(o.success ? o.comparison : null)
      setLoading(false)
    },
    [projectId],
  )

  useEffect(() => {
    listForecastScopes(projectId).then((res) => {
      if (!res.success) return
      setScopes([
        { key: 'project', label: 'Whole project', scope: { type: 'PROJECT' } },
        ...res.sprints.map((s) => ({
          key: `sprint:${s.id}`,
          label: `${s.name}${s.status === 'ACTIVE' ? ' (active)' : ''}, ${s.openItems} open`,
          scope: { type: 'SPRINT' as const, sprintId: s.id },
        })),
      ])
    })
  }, [projectId])

  useEffect(() => {
    load(scope)
  }, [load, scope])

  const showForecastable = forecast && forecast.status !== 'INSUFFICIENT_DATA' && forecast.remainingItems > 0

  return (
    <div className="space-y-6 p-6">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Delivery forecast</h1>
          <p className="mt-1 text-muted-foreground">When this will really be done, what it will cost, and what to change.</p>
        </div>
        {tab === 'forecast' && (
          <div className="flex items-center gap-2">
            <Select
              value={scopeKey(scope)}
              onValueChange={(k) => {
                const next = scopes.find((s) => s.key === k)
                if (next) setScope(next.scope)
              }}
            >
              <SelectTrigger className="w-64" aria-label="What to forecast">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {scopes.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" onClick={() => load(scope)} disabled={loading} aria-label="Recalculate forecast">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        )}
      </header>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="forecast">Forecast</TabsTrigger>
          <TabsTrigger value="promises">Promises</TabsTrigger>
          <TabsTrigger value="contract">Contract and budget</TabsTrigger>
        </TabsList>

        <TabsContent value="forecast" className="mt-6 space-y-6">
          {loading && !forecast ? (
            <div className="flex h-64 items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin" /> Running 10,000 simulated futures
            </div>
          ) : error ? (
            <p className="rounded-xl border border-border bg-card p-6 text-muted-foreground">{error}</p>
          ) : forecast ? (
            <div className={`space-y-6 transition-opacity ${loading ? 'opacity-60' : ''}`}>
              <ForecastHero forecast={forecast} />
              {showForecastable && (
                <>
                  <div className="grid gap-6 xl:grid-cols-2">
                    <MoneyPanel forecast={forecast} projectId={projectId} onEditContract={() => setTab('contract')} />
                    <PaceChart forecast={forecast} />
                  </div>
                  {comparison && (
                    <OptionsPanel comparison={comparison} targetDate={forecast.target?.date ?? null} projectId={projectId} scope={scope} />
                  )}
                </>
              )}
              <AccuracyCard />
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="promises" className="mt-6">
          <CommitmentsView projectId={projectId} />
        </TabsContent>

        <TabsContent value="contract" className="mt-6">
          <ContractSettings projectId={projectId} onSaved={() => load(scope)} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
