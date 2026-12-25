import { requireUser } from '@/lib/api-auth'
import {
  draftClose,
  sendClose,
  WorkItemNotFoundError,
  type CloseChoices,
} from '@/lib/work/close'

export async function POST(
  req: Request,
  context: { params: { id: string } },
) {
  const authResult = await requireUser(req)
  if (authResult instanceof Response) return authResult

  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) ?? {}
  } catch {
    body = {}
  }

  try {
    if (body.confirm !== true) {
      const drafts = await draftClose(authResult.userId, context.params.id)
      return Response.json(drafts)
    }

    const choices: CloseChoices = {
      confirm: true,
      pr: body.pr !== false,
      jira: body.jira !== false,
      reply: body.reply !== false,
      prTitle: typeof body.prTitle === 'string' ? body.prTitle : undefined,
      prBody: typeof body.prBody === 'string' ? body.prBody : undefined,
      replyBody: typeof body.replyBody === 'string' ? body.replyBody : undefined,
    }

    const result = await sendClose(authResult.userId, context.params.id, choices)
    return Response.json(result)
  } catch (err) {
    if (err instanceof WorkItemNotFoundError) {
      return Response.json({ error: 'Work item not found' }, { status: 404 })
    }
    const message = err instanceof Error ? err.message : 'Close failed'
    return Response.json({ error: message }, { status: 400 })
  }
}
