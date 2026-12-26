'use client'

import type { ForecastDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import { AccuracyCard } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/accuracy-card'
import { ForecastHero } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/forecast-hero'
import { MoneyPanel } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/money-panel'
import { OptionsPanel } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/options-panel'
import { PaceChart } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/pace-chart'
import { formatDay } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/format'

export function PreviewClient({
  forecast,
  comparison,
  replay,
}: {
  forecast: ForecastDTO
  comparison: OptionsComparisonDTO
  replay: { repo: string; currentRelease: string; actualFinishOfCurrentRelease: string }
}) {
  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <p className="rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground">
          Development preview. Forecast computed by the real engine from a replay of {replay.repo} {replay.currentRelease}. What
          really happened: finished {formatDay(replay.actualFinishOfCurrentRelease, { year: true })}.
        </p>
        <header>
          <h1 className="text-2xl font-semibold">Delivery forecast</h1>
          <p className="mt-1 text-muted-foreground">When this will really be done, what it will cost, and what to change.</p>
        </header>
        <ForecastHero forecast={forecast} />
        <div className="grid gap-6 xl:grid-cols-2">
          <MoneyPanel forecast={forecast} projectId="preview" onEditContract={() => {}} />
          <PaceChart forecast={forecast} />
        </div>
        <OptionsPanel comparison={comparison} targetDate={forecast.target?.date ?? null} projectId="preview" scope={forecast.scope} />
        <AccuracyCard />
      </div>
    </div>
  )
}
