import { verifyToken } from '@/lib/pat'

function unauthorized(): Response {
  return Response.json({ error: 'Invalid or missing token' }, { status: 401 })
}

/**
 * Authenticates an `/api/v1/*` request using `Authorization: Bearer cmd_...`.
 * Returns `{ userId }` on success, or a 401 JSON Response on failure.
 */
export async function requireUser(req: Request): Promise<{ userId: string } | Response> {
  const header = req.headers.get('authorization') ?? req.headers.get('Authorization')
  if (!header) return unauthorized()

  const match = header.match(/^Bearer\s+(\S+)$/i)
  if (!match) return unauthorized()

  const token = match[1]
  if (!token.startsWith('cmd_')) return unauthorized()

  const userId = await verifyToken(token)
  if (!userId) return unauthorized()

  return { userId }
}
