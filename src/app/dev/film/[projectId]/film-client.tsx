'use client'

import type { ForecastDTO, OptionDTO, OptionsComparisonDTO } from '@/lib/forecast/service'
import { AccuracyCard } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/accuracy-card'
import { ForecastHero } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/forecast-hero'
import { MoneyPanel } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/money-panel'
import { OptionsPanel } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/options-panel'
import { PaceChart } from '@/app/(main)/(pages)/projects/[projectId]/project-manager/delivery-engine/_components/forecast/pace-chart'

export function FilmClient({
  projectId,
  forecast,
  comparison,
  custom,
}: {
  projectId: string
  forecast: ForecastDTO
  comparison: OptionsComparisonDTO
  custom: OptionDTO | null
}) {
  return (
    <div className="dark min-h-screen bg-background text-foreground">
      <script id="film-data" type="application/json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ forecast, comparison, custom }) }} />
      <div className="mx-auto max-w-6xl space-y-6 p-6">
        <header id="film-header">
          <h1 className="text-2xl font-semibold">Delivery forecast</h1>
          <p className="mt-1 text-muted-foreground">When this will really be done, what it will cost, and what to change.</p>
        </header>
        <div id="film-hero">
          <ForecastHero forecast={forecast} />
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <div id="film-money">
            <MoneyPanel forecast={forecast} projectId={projectId} onEditContract={() => {}} />
          </div>
          <div id="film-pace">
            <PaceChart forecast={forecast} />
          </div>
        </div>
        <div id="film-options">
          <OptionsPanel
            comparison={comparison}
            targetDate={forecast.target?.date ?? null}
            projectId={projectId}
            scope={forecast.scope}
            compare={async (_p, _s, input) => {
              // Film capture: return the real engine result computed server-side for 8 items + 1 person.
              await new Promise((resolve) => setTimeout(resolve, 450))
              if (custom && input.cutItems === 8 && input.addPeople === 1 && !input.overtimeShare && !input.changeOrderRevenue) {
                return { success: true as const, comparison: { baseline: comparison.baseline, options: [custom], ranking: [], bestOptionId: 'custom' } }
              }
              return { success: false as const, error: 'This capture page only has the recorded combination (8 items, 1 person).' }
            }}
          />
        </div>
        <div id="film-accuracy">
          <AccuracyCard />
        </div>
      </div>
    </div>
  )
}
