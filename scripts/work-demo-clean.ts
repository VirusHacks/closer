/**
 * Removes exactly what scripts/work-demo.ts created, using the IDs recorded in
 * .local/work-demo.json.
 *
 * Usage:
 *   npx tsx --env-file=.env.local scripts/work-demo-clean.ts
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

async function main() {
  if (!fs.existsSync(STATE_FILE)) {
    console.log('No .local/work-demo.json found — nothing to clean up.')
    return
  }

  const state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as DemoState

  // 1. Delete the inserted Gmail demo message (best effort)
  if (state.gmailMessageId) {
    try {
      const auth = await googleAuthFor(state.userId)
      const gmail = google.gmail({ version: 'v1', auth })
      await gmail.users.messages.trash({
        userId: 'me',
        id: state.gmailMessageId,
      })
      console.log(`Trashed demo Gmail message: ${state.gmailMessageId}`)
    } catch (err) {
      console.warn(
        `Could not trash Gmail message ${state.gmailMessageId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      )
    }
  }

  // 2. Delete WorkItems linked to the demo issue or demo externalIds
  const demoExternalIds = [state.jiraKey, state.gmailMessageId].filter(Boolean) as string[]
  const workItems = await db.workItem.findMany({
    where: {
      userId: state.userId,
      OR: [
        { issueId: state.issueId },
        { jiraKey: state.jiraKey },
        { sources: { some: { externalId: { in: demoExternalIds } } } },
      ],
    },
    select: { id: true },
  })

  if (workItems.length > 0) {
    await db.workItem.deleteMany({
      where: { id: { in: workItems.map((w) => w.id) } },
    })
    console.log(`Deleted ${workItems.length} demo WorkItem(s)`)
  }

  // 3. Delete the demo Issue and Project
  await db.issue.deleteMany({ where: { id: state.issueId } })
  await db.project.deleteMany({ where: { id: state.projectId } })
  console.log(`Deleted demo issue ${state.issueId} and project ${state.projectId}`)

  fs.unlinkSync(STATE_FILE)
  console.log('Removed .local/work-demo.json. Cleanup complete.')
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
