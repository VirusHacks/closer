import crypto from 'node:crypto'
import { db } from '@/lib/db'

const BASE62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
const TOKEN_PREFIX = 'cmd_'
const RANDOM_LENGTH = 40
const DISPLAY_PREFIX_LENGTH = 12

export interface TokenSummary {
  id: string
  name: string
  prefix: string
  lastUsedAt: Date | null
  createdAt: Date
  revokedAt: Date | null
}

/**
 * Generates a personal access token formatted as `cmd_` + 40 random base62 chars.
 */
export function generateToken(): string {
  const chars: string[] = []
  // Rejection sampling so every base62 character is chosen uniformly (248 = 4 * 62).
  while (chars.length < RANDOM_LENGTH) {
    const buf = crypto.randomBytes(64)
    for (let i = 0; i < buf.length && chars.length < RANDOM_LENGTH; i++) {
      const byte = buf[i]
      if (byte < 248) {
        chars.push(BASE62[byte % 62])
      }
    }
  }
  return `${TOKEN_PREFIX}${chars.join('')}`
}

/**
 * Returns the lowercase sha256 hex digest of a personal access token.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export async function createToken(
  userId: string,
  name: string,
): Promise<{ token: string; id: string; prefix: string }> {
  const cleanName = name.trim() || 'Editor token'
  const token = generateToken()
  const prefix = token.slice(0, DISPLAY_PREFIX_LENGTH)
  const tokenHash = hashToken(token)

  const row = await db.personalAccessToken.create({
    data: {
      userId,
      name: cleanName,
      prefix,
      tokenHash,
    },
    select: { id: true, prefix: true },
  })

  return { token, id: row.id, prefix: row.prefix }
}

export async function verifyToken(token: string): Promise<string | null> {
  if (!token || !token.startsWith(TOKEN_PREFIX)) return null
  const tokenHash = hashToken(token)
  const row = await db.personalAccessToken.findUnique({
    where: { tokenHash },
    select: { id: true, userId: true, revokedAt: true },
  })
  if (!row || row.revokedAt) return null

  await db.personalAccessToken.update({
    where: { id: row.id },
    data: { lastUsedAt: new Date() },
  })

  return row.userId
}

export async function revokeToken(userId: string, id: string): Promise<boolean> {
  const result = await db.personalAccessToken.updateMany({
    where: { id, userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
  return result.count > 0
}

export async function listTokens(userId: string): Promise<TokenSummary[]> {
  return db.personalAccessToken.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      name: true,
      prefix: true,
      lastUsedAt: true,
      createdAt: true,
      revokedAt: true,
    },
  })
}
