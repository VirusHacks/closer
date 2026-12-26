import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { runWorkflow } from '@/lib/workflow/run'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

/** Run a workflow for real, now. Every step uses the signed-in person's own connected accounts. */
export async function POST(request: NextRequest) {
  const { userId } = auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { workflowId } = (await request.json().catch(() => ({}))) as { workflowId?: string }
  if (!workflowId) return NextResponse.json({ error: 'workflowId is required' }, { status: 400 })
  try {
    const result = await runWorkflow({ workflowId, userId, trigger: 'manual' })
    return NextResponse.json({
      success: result.success,
      error: result.error,
      runId: result.run.id,
      durationMs: result.durationMs,
      steps: result.steps,
      output: result.output,
    })
  } catch (e) {
    return NextResponse.json({ success: false, error: (e as Error).message }, { status: 400 })
  }
}
