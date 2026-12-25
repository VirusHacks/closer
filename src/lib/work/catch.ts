import { db } from '@/lib/db'
import { collectGmail } from './collect/gmail'
import { collectSlack } from './collect/slack'
import { collectJira } from './collect/jira'
import { isAutomatedMessage, redactCodes } from './noise'
import { classifyRequests } from './classify'
import { chooseLink, type OpenItemRef } from './link'
import { toCriteria, writeBrief, type BriefSourceInput } from './brief'
import type {
  BriefDraft,
  Criterion,
  IncomingMessage,
  Provider,
  RequestCandidate,
} from './types'

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000

export interface CatchDeps {
  collectors?: Array<(userId: string, since: Date) => Promise<IncomingMessage[]>>
  classify?: (msgs: IncomingMessage[]) => Promise<RequestCandidate[]>
  link?: (
    items: OpenItemRef[],
    msg: IncomingMessage,
    cand: RequestCandidate,
  ) => Promise<string | null>
  brief?: (sources: BriefSourceInput[]) => Promise<BriefDraft>
  now?: Date
  timeZone?: string
}

export interface CatchCounts {
  created: number
  merged: number
  skipped: number
}

function parseCriteria(raw: unknown): Criterion[] {
  if (!Array.isArray(raw)) return []
  return raw as Criterion[]
}

function mergeCriteriaStatuses(existing: Criterion[], nextDraft: BriefDraft): Criterion[] {
  const byText = new Map<string, Criterion>()
  for (const c of existing) {
    byText.set(c.text.trim().toLowerCase(), c)
  }

  return toCriteria(nextDraft).map((c) => {
    const prev = byText.get(c.text.trim().toLowerCase())
    if (!prev) return c
    return {
      ...c,
      status: prev.status,
      ...(prev.evidence !== undefined ? { evidence: prev.evidence } : {}),
      ...(prev.explanation !== undefined ? { explanation: prev.explanation } : {}),
    }
  })
}

export async function catchRequests(
  userId: string,
  deps?: CatchDeps,
): Promise<CatchCounts> {
  const now = deps?.now ?? new Date()
  const fallbackSince = new Date(now.getTime() - THREE_DAYS_MS)

  const cursors = await db.catchCursor.findMany({ where: { userId } })
  const cursorMap = new Map<string, Date>()
  for (const c of cursors) {
    const parsed = Date.parse(c.cursor)
    if (!Number.isNaN(parsed)) {
      cursorMap.set(c.provider, new Date(parsed))
    }
  }

  const sinceFor = (provider: Provider) => cursorMap.get(provider) ?? fallbackSince

  // 1. Collect messages from all providers (or injected collectors)
  const collected: IncomingMessage[] = []
  if (deps?.collectors) {
    const results = await Promise.all(
      deps.collectors.map((fn) => fn(userId, fallbackSince).catch(() => [])),
    )
    for (const batch of results) collected.push(...batch)
  } else {
    const defaultCollectors: Array<{
      provider: Provider
      fn: (uid: string, since: Date) => Promise<IncomingMessage[]>
    }> = [
      { provider: 'gmail', fn: collectGmail },
      { provider: 'slack', fn: collectSlack },
      { provider: 'jira', fn: collectJira },
    ]
    const results = await Promise.all(
      defaultCollectors.map(({ provider, fn }) =>
        fn(userId, sinceFor(provider)).catch(() => []),
      ),
    )
    for (const batch of results) collected.push(...batch)
  }

  // Track newest sentAt per provider so we advance CatchCursor after collection
  const newestByProvider = new Map<Provider, Date>()
  for (const m of collected) {
    const prev = newestByProvider.get(m.provider)
    if (!prev || m.sentAt.getTime() > prev.getTime()) {
      newestByProvider.set(m.provider, m.sentAt)
    }
  }

  // Deduplicate within this batch by (provider, externalId)
  const batchUnique = new Map<string, IncomingMessage>()
  for (const m of collected) {
    const key = `${m.provider}:${m.externalId}`
    if (!batchUnique.has(key)) batchUnique.set(key, m)
  }
  const uniqueMessages = Array.from(batchUnique.values())

  let created = 0
  let merged = 0
  let skipped = 0

  if (uniqueMessages.length === 0) {
    return { created, merged, skipped }
  }

  // 2. Skip messages already persisted in WorkItemSource
  const existingSources = await db.workItemSource.findMany({
    where: {
      OR: uniqueMessages.map((m) => ({
        provider: m.provider,
        externalId: m.externalId,
      })),
    },
    select: { provider: true, externalId: true },
  })
  const existingSet = new Set(existingSources.map((s) => `${s.provider}:${s.externalId}`))

  const freshMessages: IncomingMessage[] = []
  for (const m of uniqueMessages) {
    if (existingSet.has(`${m.provider}:${m.externalId}`)) {
      skipped++
      continue
    }
    if (isAutomatedMessage(m)) {
      skipped++
      continue
    }
    freshMessages.push(m)
  }

  // Advance cursors for every provider that returned messages
  for (const [provider, newest] of Array.from(newestByProvider.entries())) {
    const prev = cursorMap.get(provider)
    if (!prev || newest.getTime() > prev.getTime()) {
      await db.catchCursor.upsert({
        where: { userId_provider: { userId, provider } },
        update: { cursor: newest.toISOString() },
        create: { userId, provider, cursor: newest.toISOString() },
      })
    }
  }

  if (freshMessages.length === 0) {
    return { created, merged, skipped }
  }

  // Sort chronologically so earlier messages establish items and later ones merge in
  freshMessages.sort((a, b) => a.sentAt.getTime() - b.sentAt.getTime())

  // 3. Classify which messages are real requests
  const classify = deps?.classify ?? ((msgs) => classifyRequests(msgs, { now }))
  const candidates = await classify(freshMessages)
  const candByExternalId = new Map(candidates.map((c) => [c.externalId, c]))

  // Load current open items for linking
  const openRows = await db.workItem.findMany({
    where: {
      userId,
      status: { notIn: ['done', 'dismissed'] },
    },
    include: {
      sources: { select: { threadRef: true } },
    },
    orderBy: { updatedAt: 'desc' },
  })

  const openItems: OpenItemRef[] = openRows.map((row) => ({
    id: row.id,
    title: row.title,
    ask: row.ask,
    requesterName: row.requesterName,
    requesterAddress: row.requesterAddress,
    jiraKey: row.jiraKey,
    threadRefs: row.sources.map((s) => s.threadRef),
    updatedAt: row.updatedAt,
  }))

  const linkFn = deps?.link ?? ((items, msg, cand) => chooseLink(items, msg, cand, { now }))
  const briefFn =
    deps?.brief ??
    ((sources) => writeBrief(sources, { timeZone: deps?.timeZone }))

  for (const msg of freshMessages) {
    const cand = candByExternalId.get(msg.externalId)
    if (!cand || !cand.isRequest) {
      skipped++
      continue
    }

    const safeExcerpt = redactCodes(msg.text).slice(0, 1200)
    const firstJiraKey = cand.jiraKeys[0] ?? (msg.provider === 'jira' ? msg.externalId : null)

    const matchedId = await linkFn(openItems, msg, cand)

    if (matchedId) {
      // Merge into existing WorkItem
      const existingItem = await db.workItem.findUnique({
        where: { id: matchedId },
        include: { sources: { orderBy: { sentAt: 'asc' } } },
      })
      if (!existingItem) {
        skipped++
        continue
      }

      const newSource = await db.workItemSource.create({
        data: {
          workItemId: matchedId,
          provider: msg.provider,
          externalId: msg.externalId,
          threadRef: msg.threadRef,
          author: msg.author,
          authorAddress: msg.authorAddress,
          sentAt: msg.sentAt,
          excerpt: safeExcerpt,
          url: msg.url ?? null,
        },
      })

      const allSources = [...existingItem.sources, newSource].sort(
        (a, b) => a.sentAt.getTime() - b.sentAt.getTime(),
      )

      const draft = await briefFn(
        allSources.map((s) => ({
          author: s.author,
          provider: s.provider as Provider,
          sentAt: s.sentAt,
          excerpt: s.excerpt,
        })),
      )

      const mergedCriteria = mergeCriteriaStatuses(
        parseCriteria(existingItem.criteria),
        draft,
      )

      const nextJiraKey = existingItem.jiraKey ?? firstJiraKey
      let nextIssueId = existingItem.issueId
      if (!nextIssueId && nextJiraKey) {
        const localIssue = await db.issue.findFirst({
          where: { externalKey: nextJiraKey },
          select: { id: true },
        })
        nextIssueId = localIssue?.id ?? null
      }

      const nextDueAt = draft.dueAt
        ? new Date(draft.dueAt)
        : existingItem.dueAt ?? (cand.dueAt ? new Date(cand.dueAt) : null)

      // A Jira ticket's reporter is not who is asking: the first person who writes in (email, Slack) is
      const onlyJiraBefore = existingItem.sources.every((src) => src.provider === 'jira')
      const requesterUpdate =
        onlyJiraBefore && msg.provider !== 'jira'
          ? { requesterName: cand.requesterName || msg.author, requesterAddress: msg.authorAddress }
          : {}

      const updated = await db.workItem.update({
        where: { id: matchedId },
        data: {
          ...requesterUpdate,
          title: draft.title || existingItem.title,
          ask: draft.ask || existingItem.ask,
          dueAt: nextDueAt,
          kind: draft.kind || existingItem.kind,
          criteria: mergedCriteria as any,
          decisions: draft.decisions as any,
          jiraKey: nextJiraKey,
          issueId: nextIssueId,
          events: {
            create: {
              type: 'merged',
              detail: {
                provider: msg.provider,
                externalId: msg.externalId,
                author: msg.author,
              },
            },
          },
        },
      })

      // Update in-memory openItems reference for subsequent messages in this batch
      const ref = openItems.find((o) => o.id === matchedId)
      if (ref) {
        ref.title = updated.title
        ref.ask = updated.ask
        ref.jiraKey = updated.jiraKey
        ref.updatedAt = updated.updatedAt
        if (!ref.threadRefs.includes(msg.threadRef)) {
          ref.threadRefs.push(msg.threadRef)
        }
      }

      merged++
    } else {
      // Create new WorkItem
      const draft = await briefFn([
        {
          author: msg.author,
          provider: msg.provider,
          sentAt: msg.sentAt,
          excerpt: safeExcerpt,
        },
      ])

      let issueId: string | null = null
      if (firstJiraKey) {
        const localIssue = await db.issue.findFirst({
          where: { externalKey: firstJiraKey },
          select: { id: true },
        })
        issueId = localIssue?.id ?? null
      }

      const dueDateStr = draft.dueAt ?? cand.dueAt
      const dueAt =
        dueDateStr && !Number.isNaN(Date.parse(dueDateStr)) ? new Date(dueDateStr) : null

      const criteria = toCriteria(draft)

      const item = await db.workItem.create({
        data: {
          userId,
          title: draft.title || cand.ask || msg.subject || 'Untitled request',
          ask: draft.ask || cand.ask,
          requesterName: cand.requesterName || msg.author,
          requesterAddress: msg.authorAddress,
          kind: draft.kind || cand.kind || 'other',
          status: 'new',
          dueAt,
          criteria: criteria as any,
          decisions: draft.decisions as any,
          jiraKey: firstJiraKey,
          issueId,
          sources: {
            create: {
              provider: msg.provider,
              externalId: msg.externalId,
              threadRef: msg.threadRef,
              author: msg.author,
              authorAddress: msg.authorAddress,
              sentAt: msg.sentAt,
              excerpt: safeExcerpt,
              url: msg.url ?? null,
            },
          },
          events: {
            create: [
              {
                type: 'caught',
                detail: { provider: msg.provider, externalId: msg.externalId },
              },
              {
                type: 'briefed',
                detail: { criteriaCount: criteria.length },
              },
            ],
          },
        },
      })

      openItems.unshift({
        id: item.id,
        title: item.title,
        ask: item.ask,
        requesterName: item.requesterName,
        requesterAddress: item.requesterAddress,
        jiraKey: item.jiraKey,
        threadRefs: [msg.threadRef],
        updatedAt: item.updatedAt,
      })

      created++
    }
  }

  return { created, merged, skipped }
}
