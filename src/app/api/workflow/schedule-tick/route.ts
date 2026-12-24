import { NextRequest, NextResponse } from 'next/server'
import { runDueSchedules } from '@/lib/workflow/run'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

/**
 * Runs every published workflow whose schedule is due. Called by the Inngest cron
 * (workflow-schedules) in production, or by any scheduler with the CRON_SECRET.
 */
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const ran = await runDueSchedules()
  return NextResponse.json({ ran })
}
