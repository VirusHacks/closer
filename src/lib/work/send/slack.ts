import { db } from '@/lib/db'

export interface ReplySlackParams {
  channel: string
  threadTs: string
  text: string
}

export interface ReplySlackDeps {
  fetch?: typeof fetch
  token?: string
}

/**
 * Replies inside a Slack thread using the person's own user token (`authedUserToken`)
 * so the reply comes directly from them rather than a bot.
 */
export async function replyInSlackThread(
  userId: string,
  p: ReplySlackParams,
  deps?: ReplySlackDeps,
): Promise<{ ts: string }> {
  let token = deps?.token
  if (!token) {
    const slack = await db.slack.findFirst({ where: { userId } })
    if (!slack || !slack.authedUserToken) {
      throw new Error('Slack is not connected. Connect it on the Connections page.')
    }
    token = slack.authedUserToken
  }

  const fetchImpl = deps?.fetch ?? fetch
  const res = await fetchImpl('https://slack.com/api/chat.postMessage', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify({
      channel: p.channel,
      thread_ts: p.threadTs,
      text: p.text,
      unfurl_links: false,
    }),
  })

  const data = (await res.json()) as { ok: boolean; error?: string; ts?: string }
  if (!data.ok) {
    throw new Error(`Slack: ${data.error ?? 'message not sent'}`)
  }

  return { ts: data.ts ?? '' }
}
