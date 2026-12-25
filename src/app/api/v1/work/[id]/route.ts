import { db } from '@/lib/db'
import { requireUser } from '@/lib/api-auth'
import { serializeBrief } from '@/lib/work/serialize'

export async function GET(
  req: Request,
  context: { params: { id: string } },
) {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  const item = await db.workItem.findFirst({
    where: { id: context.params.id, userId: authResult.userId },
    include: { sources: { orderBy: { sentAt: 'asc' } } },
  })

  if (!item) {
    return Response.json({ error: 'Work item not found' }, { status: 404 })
  }

  return Response.json(serializeBrief(item))
}
