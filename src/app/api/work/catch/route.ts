import { auth } from '@clerk/nextjs/server'
import { NextResponse } from 'next/server'
import { catchRequests } from '@/lib/work/catch'

export async function POST() {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const counts = await catchRequests(userId)
    return NextResponse.json(counts)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Catch failed'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
