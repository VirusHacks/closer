import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { generateToken, hashToken } from './pat'

describe('personal access tokens (unit)', () => {
  it('generates cmd_ + 40 base62 characters', () => {
    const t1 = generateToken()
    const t2 = generateToken()
    expect(t1).toMatch(/^cmd_[A-Za-z0-9]{40}$/)
    expect(t2).toMatch(/^cmd_[A-Za-z0-9]{40}$/)
    expect(t1).not.toBe(t2)
  })

  it('hashes tokens with sha256 hex', () => {
    const expected = crypto.createHash('sha256').update('cmd_x').digest('hex')
    expect(hashToken('cmd_x')).toBe(expected)
  })
})
