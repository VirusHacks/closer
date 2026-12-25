import { db } from '@/lib/db'
import { requireUser } from '@/lib/api-auth'
import type { Criterion } from '@/lib/work/types'

export async function GET(req: Request) {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  const rows = await db.workItem.findMany({
    where: {
      userId: authResult.userId,
      status: { notIn: ['done', 'dismissed'] },
    },
    orderBy: [{ dueAt: 'asc' }, { updatedAt: 'desc' }],
  })

  const items = rows.map((row) => {
    const criteria = Array.isArray(row.criteria) ? (row.criteria as unknown as Criterion[]) : []
    const done = criteria.filter((c) => c.status === 'met').length
    return {
      id: row.id,
      title: row.title,
      requester: row.requesterName,
      dueAt: row.dueAt ? row.dueAt.toISOString() : null,
      status: row.status,
      done,
      total: criteria.length,
    }
  })

  return Response.json({ items })
}
