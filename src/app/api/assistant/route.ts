import { auth } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { generateTextSafe, NoLLMProviderError } from '@/lib/llm'
import { calendarRead, githubMyWork, gmailRead } from '@/lib/workflow/live-steps'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

type Msg = { role: 'user' | 'assistant'; content: string }
type Source = { name: string; ok: boolean; count: number; note?: string }

/** Read one source; a source that is not connected is reported, never invented. */
async function gather<T>(name: string, read: () => Promise<T>, count: (v: T) => number) {
  try {
    const value = await read()
    return { source: { name, ok: true, count: count(value) } as Source, value }
  } catch (e) {
    const msg = (e as Error).message
    return { source: { name, ok: false, count: 0, note: /not connected/i.test(msg) ? 'not connected' : 'could not be read' } as Source, value: null }
  }
}

/**
 * Personal assistant: answers from the person's own mail, calendar and GitHub,
 * read live at the moment they ask. Read-only.
 */
export async function POST(req: NextRequest) {
  const { userId } = auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { messages, timeZone } = (await req.json().catch(() => ({}))) as { messages?: Msg[]; timeZone?: string }
  const tz = timeZone && /^[A-Za-z_]+\/[A-Za-z_]+/.test(timeZone) ? timeZone : 'UTC'
  const question = messages?.filter((m) => m.role === 'user').at(-1)?.content?.trim()
  if (!question) return NextResponse.json({ error: 'Ask a question' }, { status: 400 })

  const [mail, today, week, github] = await Promise.all([
    gather('Gmail', () => gmailRead(userId, { isUnread: true, newerThanDays: 7, maxResults: 15, query: '-from:me' }), (v) => v.emailCount),
    gather('Calendar', () => calendarRead(userId, { readAction: 'today' }), (v) => v.eventCount),
    gather('Calendar (next 7 days)', () => calendarRead(userId, { readAction: 'upcoming', maxResults: 20 }), (v) => v.eventCount),
    gather(
      'GitHub',
      () => githubMyWork(userId),
      (v) => v.counts.reviewRequests + v.counts.myPullRequests + v.counts.assignedIssues
    ),
  ])

  const now = new Date()
  const context = {
    now: now.toLocaleString('en-GB', { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }),
    myTimeZone: tz,
    unreadEmailLast7Days: mail.value?.emails.map(({ from, subject, date, snippet }) => ({ from, subject, date, snippet })) ?? 'not connected',
    calendarToday: today.value?.events ?? 'not connected',
    calendarNext7Days: week.value?.events ?? 'not connected',
    github: github.value
      ? {
          reviewRequestsWaitingOnMe: github.value.reviewRequests,
          myOpenPullRequests: github.value.myPullRequests,
          issuesAssignedToMe: github.value.assignedIssues,
        }
      : 'not connected',
  }

  const history = (messages ?? []).slice(-6).map((m) => `${m.role === 'user' ? 'Me' : 'You'}: ${m.content}`).join('\n')

  try {
    const res = await generateTextSafe({
      task: 'smart',
      maxTokens: 1500,
      temperature: 0.3,
      system: [
        "You are the user's personal work assistant inside Commando.",
        'Answer ONLY from the JSON data you are given: their unread email, calendar and GitHub, read moments ago.',
        'Never invent emails, meetings, people, times or pull requests. If the data does not contain the answer, say so.',
        'If a source says "not connected", tell them to connect it on the Connections page.',
        'Be brief and concrete: lead with what needs them first, use short bullet points, include times and names.',
        'Leave out automated notices (security or sign-in alerts, verification codes, receipts, newsletters, promotions) unless they ask about them. Never repeat a verification code or password.',
        'No markdown: no headings, tables, bold or asterisks. Plain sentences and "- " bullets only.',
        'Give meeting times in my time zone (myTimeZone), without naming the zone. Do not give times for emails. Do not list the notices you left out.',
      ].join(' '),
      prompt: `Data:\n${JSON.stringify(context, null, 1)}\n\nConversation so far:\n${history}\n\nAnswer my last message.`,
    })
    const content = res.text.replace(/\*\*(.+?)\*\*/g, '$1').trim() || 'I could not produce an answer just now. Try again.'
    return NextResponse.json({
      role: 'assistant',
      content,
      sources: [mail.source, today.source, github.source],
    })
  } catch (e) {
    const msg = e instanceof NoLLMProviderError ? 'No AI provider is configured.' : 'The AI provider did not answer. Try again.'
    return NextResponse.json({ role: 'assistant', content: msg, sources: [mail.source, today.source, github.source] }, { status: 200 })
  }
}
