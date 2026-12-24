import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const dynamic = 'force-dynamic'

/** Recent runs of one workflow (or of all the person's workflows). */
export async function GET(request: NextRequest) {
  const { userId } = auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const workflowId = request.nextUrl.searchParams.get('workflowId') ?? undefined
  const runs = await db.workflowRun.findMany({
    where: { userId, ...(workflowId ? { workflowId } : {}) },
    orderBy: { startedAt: 'desc' },
    take: 20,
    select: { id: true, workflowId: true, trigger: true, status: true, error: true, startedAt: true, durationMs: true, steps: true, output: true },
  })
  return NextResponse.json({ runs })
}
