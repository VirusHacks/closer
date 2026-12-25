import { db } from '@/lib/db'
import { requireUser } from '@/lib/api-auth'
import { serializeBrief } from '@/lib/work/serialize'

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  const existing = await db.workItem.findFirst({
    where: { id: context.params.id, userId: authResult.userId },
    select: { id: true, branch: true, repoFullName: true },
  })

  if (!existing) {
    return Response.json({ error: 'Work item not found' }, { status: 404 })
  }

  let body: { branch?: string; repoFullName?: string } = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    body = {}
  }

  const branch = typeof body.branch === 'string' && body.branch.trim() ? body.branch.trim() : existing.branch
  const repoFullName =
    typeof body.repoFullName === 'string' && body.repoFullName.trim()
      ? body.repoFullName.trim()
      : existing.repoFullName

  const updated = await db.workItem.update({
    where: { id: existing.id },
    data: {
      status: 'in_progress',
      branch,
      repoFullName,
      events: {
        create: {
          type: 'started',
          detail: {
            ...(branch ? { branch } : {}),
            ...(repoFullName ? { repoFullName } : {}),
          },
        },
      },
    },
    include: { sources: { orderBy: { sentAt: 'asc' } } },
  })

  return Response.json(serializeBrief(updated))
}
