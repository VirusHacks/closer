import { notFound } from 'next/navigation'
import fixture from './demo-fixture.json'
import { PreviewClient } from './preview-client'
import type { ForecastDTO, OptionsComparisonDTO } from '@/lib/forecast/service'

/**
 * Development-only preview of the delivery forecast screen, rendered with a
 * forecast produced by the real service from the imported GitHub replay
 * (scripts/import-github-demo.ts). Returns 404 outside `next dev`.
 */
export default function DeliveryPreviewPage() {
  if (process.env.NODE_ENV !== 'development') notFound()
  return (
    <PreviewClient
      forecast={fixture.forecast as unknown as ForecastDTO}
      comparison={fixture.comparison as unknown as OptionsComparisonDTO}
      replay={fixture.replay as { repo: string; currentRelease: string; actualFinishOfCurrentRelease: string }}
    />
  )
}
