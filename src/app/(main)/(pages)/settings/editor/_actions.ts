'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { createToken, listTokens, revokeToken, type TokenSummary } from '@/lib/pat'

export async function listEditorTokens(): Promise<TokenSummary[]> {
  const { userId } = await auth()
  if (!userId) return []
  return listTokens(userId)
}

export async function createEditorToken(
  name: string,
): Promise<{ token: string; id: string; prefix: string }> {
  const { userId } = await auth()
  if (!userId) {
    throw new Error('Unauthorized')
  }
  const created = await createToken(userId, name)
  revalidatePath('/settings/editor')
  return created
}

export async function revokeEditorToken(id: string): Promise<{ ok: boolean }> {
  const { userId } = await auth()
  if (!userId) {
    throw new Error('Unauthorized')
  }
  const ok = await revokeToken(userId, id)
  revalidatePath('/settings/editor')
  return { ok }
}
