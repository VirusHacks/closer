/**
 * Renders the real project pages from a real (throwaway) database, as each kind of person.
 * Only sign-in and Next's router are faked. Runs only when TEST_DATABASE_URL is set (scripts/test-db.sh).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const url = process.env.TEST_DATABASE_URL
const suite = url ? describe : describe.skip

const session = vi.hoisted(() => ({ userId: null as string | null }))
vi.mock('@clerk/nextjs/server', () => ({
  auth: () => ({ userId: session.userId }),
  currentUser: async () =>
    session.userId ? { id: session.userId, emailAddresses: [], firstName: session.userId } : null,
}))
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND')
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`)
  },
  useRouter: () => ({ push() {}, replace() {}, refresh() {} }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

const DAY = 24 * 60 * 60 * 1000
const PROJECT = 'pages-int-project'
const OTHER = 'pages-int-other'
const OWNER = 'pages-owner'
const DEV = 'pages-dev'
const VIEWER = 'pages-viewer'
const OUTSIDER = 'pages-outsider'

suite('project pages rendered as each person (PGlite)', () => {
  let db: any
  let issues: typeof import('../../app/(main)/(pages)/projects/[projectId]/project-manager/issues/_actions/issue-actions')
  let sprints: typeof import('../../app/(main)/(pages)/projects/[projectId]/project-manager/sprints/_actions/sprint-actions')
  let team: typeof import('../../app/(main)/(pages)/projects/[projectId]/project-manager/team/_actions/team-capacity-actions')
  let agents: typeof import('../../app/(main)/(pages)/projects/[projectId]/project-manager/agent-collaboration/_actions/agent-actions')
  let urgentId = ''
  let laterId = ''
  const now = Date.now()

  const as = (userId: string | null) => {
    session.userId = userId
  }
  /** What a person reads on the page: tags removed, entities decoded, spaces collapsed. */
  const text = (html: string) =>
    html
      .replace(/<style[\s\S]*?<\/style>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&#x27;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .replace(/ ([.,])/g, '$1')
  const renderHtml = async (Component: any, props: object) => renderToStaticMarkup(await Component(props))
  const page = async (mod: Promise<{ default: any }>, extra: object = {}) =>
    renderHtml((await mod).default, { params: { projectId: PROJECT, ...extra } })

  beforeAll(async () => {
    process.env.DATABASE_URL = url
    ;({ db } = await import('@/lib/db'))
    const network = await import('@/lib/network')
    issues = await import('../../app/(main)/(pages)/projects/[projectId]/project-manager/issues/_actions/issue-actions')
    sprints = await import('../../app/(main)/(pages)/projects/[projectId]/project-manager/sprints/_actions/sprint-actions')
    team = await import('../../app/(main)/(pages)/projects/[projectId]/project-manager/team/_actions/team-capacity-actions')
    agents = await import('../../app/(main)/(pages)/projects/[projectId]/project-manager/agent-collaboration/_actions/agent-actions')

    for (const id of [OWNER, DEV, VIEWER, OUTSIDER]) {
      await db.user.create({ data: { clerkId: id, email: `${id}@example.test`, name: id.replace('pages-', 'Person ') } })
    }
    await db.project.create({
      data: {
        id: PROJECT,
        name: 'Pages project',
        key: 'PAGE',
        ownerId: OWNER,
        createdAt: new Date(now - 90 * DAY),
        budgetStartDate: new Date(now - 60 * DAY),
        totalBudget: 180000,
        targetDate: new Date(now + 40 * DAY),
        issueCounter: 500,
        members: {
          create: [
            { userId: DEV, role: 'MEMBER', departmentRole: 'DEVELOPER' },
            { userId: VIEWER, role: 'VIEWER', departmentRole: 'EXECUTIVE' },
          ],
        },
      },
    })
    await db.project.create({ data: { id: OTHER, name: 'Other', key: 'OTH', ownerId: OUTSIDER } })
    await db.resourceAllocation.create({
      data: { projectId: PROJECT, userId: DEV, hourlyRate: 100, allocatedHours: 44, totalCapacityHours: 40 },
    })
    const base = { projectId: PROJECT, reporterId: OWNER }
    let number = 1
    for (let k = 0; k < 48; k++) {
      const done = new Date(now - (3 + k * 1.1) * DAY)
      await db.issue.create({
        data: { ...base, number: number++, title: `Finished ${k}`, status: 'DONE', createdAt: new Date(done.getTime() - 5 * DAY), completedAt: done },
      })
    }
    for (let k = 0; k < 24; k++) {
      await db.issue.create({
        data: { ...base, number: number++, title: `Open work ${k}`, type: k < 23 ? 'BUG' : 'TASK', assigneeId: k < 2 ? DEV : OWNER, status: k === 0 ? 'IN_REVIEW' : 'TODO', createdAt: new Date(now - 9 * DAY) },
      })
    }
    urgentId = (await db.issue.create({ data: { ...base, number: number++, title: 'Payment fails', priority: 'CRITICAL', createdAt: new Date(now - 2 * DAY) } })).id
    const next = await db.sprint.create({ data: { projectId: PROJECT, name: 'Next release', status: 'PLANNED' } })
    laterId = (await db.issue.create({ data: { ...base, number: number++, title: 'Moved out later', assigneeId: DEV, sprintId: next.id } })).id

    await network.runChain(PROJECT, { trigger: 'manual', enableLlmPhrasing: false, bypassDebounce: true, alwaysIncludeOptions: true })
  })

  afterAll(async () => {
    as(null)
    await db.project.deleteMany({ where: { id: { in: [PROJECT, OTHER] } } })
    await db.user.deleteMany({ where: { clerkId: { in: [OWNER, DEV, VIEWER, OUTSIDER] } } })
    await db.$disconnect()
  })

  const PAGES: Array<[string, () => Promise<{ default: any }>]> = [
    ['Home', () => import('../../app/(main)/(pages)/projects/[projectId]/project-manager/page')],
    ['Plan', () => import('../../app/(main)/(pages)/projects/[projectId]/project-manager/plan/page')],
    ['Team', () => import('../../app/(main)/(pages)/projects/[projectId]/project-manager/team/page')],
    ['Developer', () => import('../../app/(main)/(pages)/projects/[projectId]/developer/page')],
    ['QA', () => import('../../app/(main)/(pages)/projects/[projectId]/qa-tester/page')],
    ['Finance', () => import('../../app/(main)/(pages)/projects/[projectId]/finance/page')],
    ['Sales', () => import('../../app/(main)/(pages)/projects/[projectId]/sales/page')],
    ['Executive', () => import('../../app/(main)/(pages)/projects/[projectId]/executives/page')],
  ]

  it.each(PAGES)('%s opens for owner, developer and viewer, with one h1 and no broken values', async (_name, load) => {
    for (const who of [OWNER, DEV, VIEWER]) {
      as(who)
      const html = await page(load())
      expect(html.match(/<h1/g)).toHaveLength(1)
      expect(text(html)).not.toMatch(/\bNaN\b|undefined|\[object|Invalid Date|Infinity/)
      // A simulated chance is never a certainty
      expect(text(html)).not.toMatch(/(?<![\d.])(0|100)% (chance|→)/)
    }
  })

  it.each(PAGES)('%s is not found for someone outside the project', async (_name, load) => {
    as(OUTSIDER)
    await expect(page(load())).rejects.toThrow('NOT_FOUND')
  })

  it('answers each role in its first line, from the same data', async () => {
    as(DEV)
    const dev = text(await page(PAGES[3][1]()))
    expect(dev).toContain('You have 2 open tickets: 1 in review.')
    expect(dev).toContain('1 more is planned for the next release.')
    const qa = text(await page(PAGES[4][1]()))
    expect(qa).toContain('1 ticket is ready to test. 23 bugs are still open.')
    expect(qa).toContain('Showing the 20 most urgent of 24.')
    as(OWNER)
    expect(text(await page(PAGES[2][1]()))).toContain('1 of 3 people have more planned hours than capacity.')
    expect(text(await page(PAGES[5][1]()))).toMatch(/chance of going over the \$180/)
  })

  it('"Assign them" on Home opens exactly the unassigned critical tickets', async () => {
    as(OWNER)
    const home = await page(PAGES[0][1]())
    const href = home.match(/href="([^"]*assignee=unassigned[^"]*)"/)?.[1].replace(/&amp;/g, '&')
    expect(href).toBeTruthy()
    const { default: IssuesList } = await import('../../app/(main)/(pages)/projects/[projectId]/project-manager/issues/_components')
    const filters = Object.fromEntries(new URL(href!, 'http://x').searchParams)
    const list = text(await renderHtml(IssuesList, { projectId: PROJECT, filters }))
    expect(list).toContain('Payment fails')
    expect(list).toContain('1 of ')
    expect(list).not.toContain('Open work')
  })

  it('lets a developer work on tickets but not remove work or change the release', async () => {
    as(DEV)
    expect((await issues.getProjectIssues(PROJECT)).error).toBeNull()
    expect((await issues.changeIssueStatus(urgentId, 'IN_PROGRESS')).error).toBeNull()
    expect((await issues.assignIssue(urgentId, DEV)).error).toBeNull()
    expect((await issues.archiveIssue(urgentId)).error).toMatch(/Only the project owner/)
    expect((await sprints.removeIssueFromSprint(laterId)).error).toMatch(/Only the project owner/)
    expect((await issues.assignIssue(urgentId, OUTSIDER)).error).toMatch(/not on this project/)
    expect((await issues.getAssignablePeople(PROJECT)).map((p) => p.userId).sort()).toEqual([DEV, OWNER, VIEWER])
  })

  it('keeps viewers read-only and outsiders out', async () => {
    as(VIEWER)
    expect((await issues.getIssueById(urgentId)).error).toBeNull()
    expect((await issues.changeIssueStatus(urgentId, 'DONE')).error).toMatch(/Viewers/)
    as(OUTSIDER)
    expect((await issues.getIssueById(urgentId)).data).toBeNull()
    expect((await issues.updateIssue(urgentId, { title: 'Hacked' })).data).toBeNull()
    expect(await issues.getAssignablePeople(PROJECT)).toEqual([])
    await expect(agents.getAgentDashboardData(PROJECT)).rejects.toThrow(/access/)
    as(null)
    expect((await issues.getProjectIssues(PROJECT)).data).toBeNull()
    expect((await db.issue.findUnique({ where: { id: urgentId } })).title).toBe('Payment fails')
  })

  it('never lets the old agent page approve a plan', async () => {
    as(OWNER)
    const plan = await db.agentDecision.findFirst({ where: { projectId: PROJECT, status: 'PENDING_HUMAN' } })
    await expect(agents.handleDecisionReview(plan.id, true)).rejects.toThrow(/Plan page/)
    expect((await db.agentDecision.findUnique({ where: { id: plan.id } })).status).toBe('PENDING_HUMAN')
  })

  it('saves and clears an hourly rate, only for people on the project', async () => {
    as(OWNER)
    const hours = { projectId: PROJECT, allocatedHours: 32, totalCapacityHours: 40 }
    expect((await team.updateTeamMemberAllocationAction({ ...hours, userId: DEV, hourlyRate: null })).success).toBe(true)
    expect((await db.resourceAllocation.findFirst({ where: { projectId: PROJECT, userId: DEV } })).hourlyRate).toBe(0)
    expect((await team.updateTeamMemberAllocationAction({ ...hours, userId: OUTSIDER, hourlyRate: 50 })).success).toBe(false)
    as(DEV)
    expect((await team.updateTeamMemberAllocationAction({ ...hours, userId: DEV, hourlyRate: 500 })).success).toBe(false)
  })
})
