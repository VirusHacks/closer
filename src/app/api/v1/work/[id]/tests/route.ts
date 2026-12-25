import { db } from '@/lib/db'
import { requireUser } from '@/lib/api-auth'
import { suggestTests } from '@/lib/work/tests'
import type { Criterion } from '@/lib/work/types'

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  const item = await db.workItem.findFirst({
    where: { id: context.params.id, userId: authResult.userId },
    select: { id: true, title: true, criteria: true },
  })

  if (!item) {
    return Response.json({ error: 'Work item not found' }, { status: 404 })
  }

  let language = 'typescript'
  try {
    const body = (await req.json()) as { language?: string } | null
    if (body && typeof body.language === 'string' && body.language.trim()) {
      language = body.language.trim()
    }
  } catch {
    // Empty body -> default typescript
  }

  const criteria: Criterion[] = Array.isArray(item.criteria)
    ? (item.criteria as unknown as Criterion[])
    : []

  const tests = await suggestTests({ title: item.title, criteria }, language)

  await db.workItemEvent.create({
    data: {
      workItemId: item.id,
      type: 'tests_suggested',
      detail: { language, count: tests.length },
    },
  })

  return Response.json(tests)
}
