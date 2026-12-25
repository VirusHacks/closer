/**
 * Personal access token + /api/v1 auth integration tests on throwaway PGlite.
 */
import { beforeAll, describe, expect, it } from 'vitest'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

suite('Personal access tokens (PGlite integration)', () => {
  let db: any
  let pat: typeof import('./pat')
  let apiAuth: typeof import('./api-auth')

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    pat = await import('./pat')
    apiAuth = await import('./api-auth')

    await db.user.upsert({
      where: { clerkId: 'pat-user-a' },
      update: {},
      create: { clerkId: 'pat-user-a', email: 'pat-a@example.test', name: 'User A' },
    })
    await db.user.upsert({
      where: { clerkId: 'pat-user-b' },
      update: {},
      create: { clerkId: 'pat-user-b', email: 'pat-b@example.test', name: 'User B' },
    })
  })

  it('stores only hashed tokens, verifies valid tokens, rejects revoked or foreign revocations', async () => {
    const created = await pat.createToken('pat-user-a', 'VS Code Laptop')
    expect(created.token).toMatch(/^cmd_[A-Za-z0-9]{40}$/)
    expect(created.prefix).toBe(created.token.slice(0, 12))

    const row = await db.personalAccessToken.findUnique({ where: { id: created.id } })
    expect(row).not.toBeNull()
    expect(row.tokenHash).not.toBe(created.token)
    expect(row.tokenHash).toBe(pat.hashToken(created.token))
    expect(row.prefix).toBe(created.token.slice(0, 12))
    expect(row.lastUsedAt).toBeNull()

    // Verifies to its owner and updates lastUsedAt
    const verified = await pat.verifyToken(created.token)
    expect(verified).toBe('pat-user-a')
    const afterUse = await db.personalAccessToken.findUnique({ where: { id: created.id } })
    expect(afterUse.lastUsedAt).not.toBeNull()

    // Other user cannot revoke A's token
    const stolenRevoke = await pat.revokeToken('pat-user-b', created.id)
    expect(stolenRevoke).toBe(false)
    expect(await pat.verifyToken(created.token)).toBe('pat-user-a')

    // List tokens returns owner's tokens without plaintext
    const list = await pat.listTokens('pat-user-a')
    expect(list.some((t) => t.id === created.id && t.name === 'VS Code Laptop')).toBe(true)

    // Owner revokes token -> verify returns null
    const revoked = await pat.revokeToken('pat-user-a', created.id)
    expect(revoked).toBe(true)
    expect(await pat.verifyToken(created.token)).toBeNull()
  })

  it('requireUser returns 401 without Authorization header and resolves valid Bearer tokens', async () => {
    const noHeader = await apiAuth.requireUser(new Request('https://localhost:3000/api/v1/work'))
    expect(noHeader).toBeInstanceOf(Response)
    expect((noHeader as Response).status).toBe(401)
    expect(await (noHeader as Response).json()).toEqual({ error: 'Invalid or missing token' })

    const created = await pat.createToken('pat-user-a', 'Cursor')
    const ok = await apiAuth.requireUser(
      new Request('https://localhost:3000/api/v1/work', {
        headers: { Authorization: `Bearer ${created.token}` },
      }),
    )
    expect(ok).toEqual({ userId: 'pat-user-a' })
  })
})
