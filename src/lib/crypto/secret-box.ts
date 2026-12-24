import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

/**
 * Encrypts connector credentials (Jira API tokens) at rest with AES-256-GCM.
 *
 * Key: CONNECTION_ENCRYPTION_KEY (any long random string). In local development,
 * when it is not set, a key is derived from CLERK_SECRET_KEY so the app still
 * works; production deployments should set CONNECTION_ENCRYPTION_KEY explicitly.
 * Ciphertext format: v1.<iv>.<tag>.<data>, each part base64url.
 */

function key(): Buffer {
  const material = process.env.CONNECTION_ENCRYPTION_KEY || process.env.CLERK_SECRET_KEY
  if (!material) {
    throw new Error('Set CONNECTION_ENCRYPTION_KEY to store connector credentials.')
  }
  return createHash('sha256').update(`commando-connections:${material}`).digest()
}

export function sealSecret(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), data.toString('base64url')].join('.')
}

export function openSecret(sealed: string): string {
  const [version, iv, tag, data] = sealed.split('.')
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unrecognised secret format')
  const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'))
  decipher.setAuthTag(Buffer.from(tag, 'base64url'))
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8')
}
