/**
 * Seeds the "Priya scenario" demo data for the local Request -> Done flow:
 *   1. Inserts a demo email from priya@northwind.example directly into Gmail
 *      using users.messages.insert (nothing is sent over SMTP).
 *   2. Creates a demo project and Jira-sourced Issue NW-42 assigned to the user.
 *   3. Saves created IDs to .local/work-demo.json for exact cleanup via scripts/work-demo-clean.ts.
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/work-demo.ts [--user <clerkId>]
 */
import fs from 'node:fs'
import path from 'node:path'
import { google } from 'googleapis'
import { db } from '../src/lib/db'
import { googleAuthFor } from '../src/lib/workflow/live-steps'

const STATE_FILE = path.resolve(process.cwd(), '.local/work-demo.json')

interface DemoState {
  userId: string
  projectId: string
  issueId: string
  jiraKey: string
  gmailMessageId?: string
  gmailThreadId?: string
  createdAt: string
}

function parseUserArg(): string | undefined {
  const idx = process.argv.indexOf('--user')
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1]
  return process.env.DEMO_USER_ID
}

async function resolveUser() {
  const explicit = parseUserArg()
  if (explicit) {
    const user = await db.user.findFirst({
      where: { OR: [{ clerkId: explicit }, { email: explicit }] },
    })
    if (!user) throw new Error(`User not found: ${explicit}`)
    return user
  }

  const users = await db.user.findMany({
    orderBy: { createdAt: 'asc' },
    take: 20,
  })
  const real =
    users.find((u) => !u.email.endsWith('.test') && !u.clerkId.startsWith('demo-')) ??
    users[0]
  if (!real) {
    throw new Error('No users found in the local database. Sign in to the app first.')
  }
  return real
}

function buildDemoEmailRaw(toEmail: string): string {
  const dateHeader = new Date().toUTCString()
  const messageId = `<demo-priya-${Date.now()}@northwind.example>`
  const lines = [
    `From: Priya Sharma <priya@northwind.example>`,
    `To: ${toEmail}`,
    `Date: ${dateHeader}`,
    `Message-ID: ${messageId}`,
    `Subject: Can we move the website launch to Jan 9?`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    'Hi,',
    '',
    'Can we move the Northwind website launch from Jan 2 to Jan 9?',
    'Please update the launch date config, update the homepage banner to say Jan 9, and confirm before our 1:30 call.',
    '',
    'Thanks,',
    'Priya',
  ]
  return Buffer.from(lines.join('\r\n'), 'utf8').toString('base64url')
}

async function main() {
  if (fs.existsSync(STATE_FILE)) {
    console.log(`Demo state already exists at ${STATE_FILE}. Run scripts/work-demo-clean.ts first.`)
    process.exit(1)
  }

  const user = await resolveUser()
  console.log(`Seeding Priya demo for user: ${user.name ?? user.email} (${user.clerkId})`)

  const projectKey = 'NWDEMO'
  const jiraKey = 'NW-42'

  const project = await db.project.upsert({
    where: { key: projectKey },
    update: {},
    create: {
      name: 'Northwind Website (Demo)',
      key: projectKey,
      description: 'Temporary demo project created by scripts/work-demo.ts',
      ownerId: user.clerkId,
    },
  })

  const issue = await db.issue.upsert({
    where: { projectId_number: { projectId: project.id, number: 42 } },
    update: {
      title: 'Make launch date configurable',
      description:
        'Move the Northwind website launch from Jan 2 to Jan 9 by making the launch date configurable in site config and updating the homepage banner.',
      status: 'TODO',
      assigneeId: user.clerkId,
      isArchived: false,
      externalSource: 'jira',
      externalKey: jiraKey,
      externalUrl: `https://northwind.example/browse/${jiraKey}`,
    },
    create: {
      projectId: project.id,
      number: 42,
      title: 'Make launch date configurable',
      description:
        'Move the Northwind website launch from Jan 2 to Jan 9 by making the launch date configurable in site config and updating the homepage banner.',
      status: 'TODO',
      reporterId: user.clerkId,
      assigneeId: user.clerkId,
      externalSource: 'jira',
      externalKey: jiraKey,
      externalUrl: `https://northwind.example/browse/${jiraKey}`,
    },
  })

  let gmailMessageId: string | undefined
  let gmailThreadId: string | undefined

  try {
    const auth = await googleAuthFor(user.clerkId)
    const gmail = google.gmail({ version: 'v1', auth })
    const profile = await gmail.users.getProfile({ userId: 'me' })
    const toEmail = profile.data.emailAddress || user.email
    const raw = buildDemoEmailRaw(toEmail)

    const inserted = await gmail.users.messages.insert({
      userId: 'me',
      requestBody: {
        raw,
        labelIds: ['INBOX', 'UNREAD'],
      },
    })
    gmailMessageId = inserted.data.id ?? undefined
    gmailThreadId = inserted.data.threadId ?? undefined
    console.log(`Inserted demo Gmail message into INBOX: ${gmailMessageId}`)
  } catch (err) {
    console.warn(
      `Skipped Gmail insert (${err instanceof Error ? err.message : String(err)}). Connect Google on /connections to include Gmail in the demo.`,
    )
  }

  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true })
  const state: DemoState = {
    userId: user.clerkId,
    projectId: project.id,
    issueId: issue.id,
    jiraKey,
    gmailMessageId,
    gmailThreadId,
    createdAt: new Date().toISOString(),
  }
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2))

  console.log('\nDemo seeded! State saved to .local/work-demo.json')
  console.log('\nNext steps:')
  console.log('1. From a second test Slack account, send yourself this DM:')
  console.log('   "Quick follow-up on NW-42: please make sure the homepage banner says Jan 9 too."')
  console.log('2. Open https://localhost:3000/work and click "Catch now".')
  console.log('3. Open the merged brief, verify all 3 sources and quoted "Done when" points.')
  console.log('4. When done, clean up with: npx tsx --env-file=.env.local scripts/work-demo-clean.ts')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
