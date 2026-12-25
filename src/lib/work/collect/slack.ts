import { db } from '@/lib/db'
import type { IncomingMessage } from '../types'

export interface SlackMessage {
  ts: string
  thread_ts?: string
  user?: string
  username?: string
  text?: string
  bot_id?: string
  subtype?: string
  user_profile?: { real_name?: string; display_name?: string }
}

/** Subtypes that are still a person talking; every other subtype is a Slack system notice. */
const HUMAN_SUBTYPES = new Set(['thread_broadcast', 'file_share', 'me_message'])

export function slackToIncoming(
  m: SlackMessage,
  channel: { id: string; isIm: boolean },
  me: string,
  team: string,
): IncomingMessage {
  const ts = m.ts
  const externalId = `${channel.id}:${ts}`
  const threadRef = `${channel.id}:${m.thread_ts ?? ts}`
  const isBot = Boolean(m.bot_id || (m.subtype && !HUMAN_SUBTYPES.has(m.subtype)))
  const sec = Number(ts.split('.')[0])
  const sentAt = Number.isFinite(sec) ? new Date(sec * 1000) : new Date()
  const authorAddress = m.user ?? m.bot_id ?? ''
  const named = m.user_profile?.real_name || m.user_profile?.display_name || m.username || m.user || ''
  // Without the users:read permission Slack only gives an ID (U0…); never show that as a name
  const author = named && !/^[UWB][A-Z0-9]{6,}$/.test(named) ? named : channel.isIm ? 'Slack DM' : 'Slack message'
  const fromMe = Boolean(me && m.user === me)

  return {
    provider: 'slack',
    externalId,
    threadRef,
    author,
    authorAddress,
    sentAt,
    text: (m.text ?? '').slice(0, 4000),
    url: `https://app.slack.com/client/${team}/${channel.id}`,
    fromMe,
    labels: isBot ? ['bot'] : [],
  }
}

async function slackGet(
  fetchImpl: typeof fetch,
  token: string,
  endpoint: string,
  params: Record<string, string>,
): Promise<any> {
  const url = new URL(`https://slack.com/api/${endpoint}`)
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v)
  }
  const res = await fetchImpl(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!res.ok) return { ok: false, error: `http_${res.status}` }
  return res.json()
}

export async function collectSlack(
  userId: string,
  since: Date,
  deps?: { fetch?: typeof fetch },
): Promise<IncomingMessage[]> {
  const slack = await db.slack.findFirst({ where: { userId } })
  if (!slack || !slack.authedUserToken) return []

  const fetchImpl = deps?.fetch ?? fetch
  const token = slack.authedUserToken
  const me = slack.authedUserId
  const team = slack.teamId
  const oldest = String(since.getTime() / 1000)
  const afterDate = since.toISOString().slice(0, 10)

  const nameCache = new Map<string, string>()
  const resolveName = async (uid?: string): Promise<string | undefined> => {
    if (!uid) return undefined
    if (nameCache.has(uid)) return nameCache.get(uid)
    const info = await slackGet(fetchImpl, token, 'users.info', { user: uid })
    const name =
      info?.user?.profile?.real_name ||
      info?.user?.real_name ||
      info?.user?.name ||
      uid
    nameCache.set(uid, name)
    return name
  }

  const seen = new Map<string, IncomingMessage>()

  // 1. Direct messages and group DMs (im, mpim)
  const convList = await slackGet(fetchImpl, token, 'conversations.list', {
    types: 'im,mpim',
    limit: '20',
  })
  if (convList?.ok && Array.isArray(convList.channels)) {
    const channels = convList.channels.slice(0, 20)
    for (const ch of channels) {
      const history = await slackGet(fetchImpl, token, 'conversations.history', {
        channel: ch.id,
        oldest,
        limit: '30',
      })
      if (!history?.ok || !Array.isArray(history.messages)) continue
      for (const raw of history.messages as SlackMessage[]) {
        if (!raw.ts || !raw.text) continue
        const username = raw.username || (await resolveName(raw.user))
        const msg = slackToIncoming(
          { ...raw, username },
          { id: ch.id, isIm: Boolean(ch.is_im) },
          me,
          team,
        )
        seen.set(msg.externalId, msg)
      }
    }
  }

  // 2. Mentions of the user in channels
  if (me) {
    const search = await slackGet(fetchImpl, token, 'search.messages', {
      query: `<@${me}> after:${afterDate}`,
      count: '30',
      sort: 'timestamp',
    })
    const matches = search?.messages?.matches
    if (search?.ok && Array.isArray(matches)) {
      for (const match of matches) {
        const chId = match.channel?.id
        if (!chId || !match.ts || !match.text) continue
        const username = match.username || (await resolveName(match.user))
        const msg = slackToIncoming(
          {
            ts: match.ts,
            thread_ts: match.thread_ts,
            user: match.user,
            username,
            text: match.text,
            bot_id: match.bot_id,
            subtype: match.subtype,
          },
          { id: chId, isIm: Boolean(match.channel?.is_im) },
          me,
          team,
        )
        if (!seen.has(msg.externalId)) {
          seen.set(msg.externalId, msg)
        }
      }
    }
  }

  return Array.from(seen.values())
}
