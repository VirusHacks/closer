import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getLLMHealth } from '@/lib/llm'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const health = getLLMHealth()
  return NextResponse.json(health)
}
