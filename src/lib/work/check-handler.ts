/** Request handler for POST /api/v1/work/:id/check (kept out of the route file: route modules may only export HTTP methods). */
import { requireUser } from '@/lib/api-auth'
import { runAndPersistCheck, type CheckDeps } from '@/lib/work/check'
import type { CheckEvidence } from '@/lib/work/types'

export async function handleCheck(
  req: Request,
  context: { params: { id: string } },
  deps?: CheckDeps,
): Promise<Response> {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  let body: Partial<CheckEvidence> = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const evidence: CheckEvidence = {
    diff: typeof body.diff === 'string' ? body.diff : '',
    testOutput: typeof body.testOutput === 'string' ? body.testOutput : undefined,
    notes: typeof body.notes === 'string' ? body.notes : undefined,
  }

  const result = await runAndPersistCheck(
    authResult.userId,
    context.params.id,
    evidence,
    deps,
  )

  if (!result) {
    return Response.json({ error: 'Work item not found' }, { status: 404 })
  }

  return Response.json(result)
}
