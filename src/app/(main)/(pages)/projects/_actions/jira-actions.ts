'use server'

import { revalidatePath } from 'next/cache'
import { auth } from '@clerk/nextjs/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { AccessError, requireProjectAccess, type ProjectAccess } from '@/lib/auth/project-access'
import { JiraApiError, JiraClient } from '@/lib/sources/jira/client'
import {
  authFromInput,
  createProjectFromJira,
  sealToken,
  syncJiraConnection,
  type SyncStats,
} from '@/lib/integrations/jira/sync'
import { runChain } from '@/lib/network'

type Result<T> = ({ success: true } & T) | { success: false; error: string }

const ConnectSchema = z.object({
  baseUrl: z.string().trim().min(4, 'Enter your Jira URL').max(300),
  projectKey: z
    .string()
    .trim()
    .min(1, 'Enter the Jira project key')
    .max(32)
    .regex(/^[A-Za-z][A-Za-z0-9_]*$/, 'Project keys are letters and numbers, like ABC'),
  jql: z.string().trim().max(2000).optional(),
  authType: z.enum(['none', 'basic', 'bearer']).default('none'),
  email: z.string().trim().max(200).optional(),
  token: z.string().trim().max(4000).optional(),
})

function fail(error: unknown, where: string): { success: false; error: string } {
  if (error instanceof AccessError || error instanceof JiraApiError) return { success: false, error: error.message }
  if (error instanceof z.ZodError) return { success: false, error: error.issues[0]?.message ?? 'Invalid input' }
  console.error(`[${where}]`, error instanceof Error ? error.message : error)
  return { success: false, error: error instanceof Error ? error.message : 'Something went wrong' }
}

function assertPm(access: ProjectAccess) {
  if (!(access.role === 'OWNER' || access.role === 'ADMIN' || access.departmentRole === 'PROJECT_MANAGER')) {
    throw new AccessError('Only a Project Manager, Admin, or Owner can change the Jira connection', 'FORBIDDEN')
  }
}

function revalidateProject(projectId: string) {
  for (const p of ['project-manager', 'project-manager/network', 'project-manager/delivery-engine', 'project-manager/settings/jira', 'developer', 'finance', 'sales', 'executives']) {
    revalidatePath(`/projects/${projectId}/${p}`)
  }
  revalidatePath('/projects')
}

export interface JiraPreview {
  deployment: 'server' | 'cloud'
  siteTitle: string | null
  baseUrl: string
  projectName: string
  signedInAs: string | null
  issueCount: number
  jql: string
  versions: Array<{ name: string; released: boolean; releaseDate: string | null }>
}

/** Checks the URL, credentials and project, and previews what would be imported. Stores nothing. */
export async function testJiraConnectionAction(input: z.input<typeof ConnectSchema>): Promise<Result<{ preview: JiraPreview }>> {
  try {
    const { userId } = auth()
    if (!userId) throw new AccessError('Sign in required', 'UNAUTHENTICATED')
    const data = ConnectSchema.parse(input)
    const client = new JiraClient({ baseUrl: data.baseUrl, auth: authFromInput(data) })
    const deployment = await client.detectDeployment()
    const [info, me, project, versions] = await Promise.all([
      client.serverInfo().catch(() => null),
      client.myself(),
      client.project(data.projectKey.toUpperCase()),
      client.versions(data.projectKey.toUpperCase()),
    ])
    const jql = data.jql || `project = "${project.key}" ORDER BY created ASC`
    const issueCount = await client.countIssues(jql)
    return {
      success: true,
      preview: {
        deployment,
        siteTitle: info?.serverTitle ?? null,
        baseUrl: client.baseUrl,
        projectName: project.name,
        signedInAs: me?.displayName ?? me?.emailAddress ?? null,
        issueCount,
        jql,
        versions: versions
          .filter((v) => !v.archived)
          .map((v) => ({ name: v.name, released: v.released, releaseDate: v.releaseDate ?? null }))
          .reverse()
          .slice(0, 60),
      },
    }
  } catch (error) {
    return fail(error, 'testJiraConnectionAction')
  }
}

const CreateSchema = ConnectSchema.extend({
  projectName: z.string().trim().max(120).optional(),
  mode: z.enum(['live', 'replay']).default('live'),
  currentVersion: z.string().trim().max(100).optional(),
  replayFraction: z.number().min(0.1).max(0.9).optional(),
  hourlyRate: z.number().int().min(1).max(1000).optional(),
  budget: z.number().min(0).max(1e10).nullable().optional(),
  writeBack: z.boolean().optional(),
})

/** Creates a project linked to Jira, imports it, and runs the first Agent network check. */
export async function createProjectFromJiraAction(input: z.input<typeof CreateSchema>): Promise<Result<{ projectId: string; stats: SyncStats }>> {
  try {
    const { userId } = auth()
    if (!userId) throw new AccessError('Sign in required', 'UNAUTHENTICATED')
    const data = CreateSchema.parse(input)
    const result = await createProjectFromJira({
      ownerId: userId,
      baseUrl: data.baseUrl,
      jiraProjectKey: data.projectKey.toUpperCase(),
      jql: data.jql,
      authType: data.authType,
      email: data.email,
      token: data.token,
      projectName: data.projectName,
      mode: data.mode,
      currentVersion: data.currentVersion || null,
      replayFraction: data.replayFraction,
      hourlyRate: data.hourlyRate,
      budget: data.budget ?? null,
      writeBack: data.writeBack,
    })
    await runChain(result.projectId, { trigger: 'source_sync', actorId: userId, bypassDebounce: true }).catch((e) =>
      console.error('[createProjectFromJiraAction] network check failed', e instanceof Error ? e.message : e),
    )
    revalidateProject(result.projectId)
    return { success: true, projectId: result.projectId, stats: result.stats }
  } catch (error) {
    return fail(error, 'createProjectFromJiraAction')
  }
}

export interface JiraConnectionView {
  baseUrl: string
  deployment: string
  jiraProjectKey: string
  jql: string
  mode: string
  authType: string
  email: string | null
  hasToken: boolean
  currentVersion: string | null
  deferVersionName: string
  writeBack: boolean
  lastSyncedAt: string | null
  lastSyncStatus: string | null
  lastSyncError: string | null
  lastSyncStats: SyncStats | null
  webhookUrl: string
}

function webhookUrl(connectionId: string, secret: string): string {
  const base = process.env.NEXT_PUBLIC_URL || 'http://localhost:3010'
  return `${base.replace(/\/$/, '')}/api/integrations/jira/webhook?connection=${connectionId}&secret=${secret}`
}

export async function getJiraConnectionAction(projectId: string): Promise<Result<{ connection: JiraConnectionView | null; canEdit: boolean }>> {
  try {
    const access = await requireProjectAccess(z.string().min(1).parse(projectId))
    const canEdit = access.role === 'OWNER' || access.role === 'ADMIN' || access.departmentRole === 'PROJECT_MANAGER'
    const c = await db.jiraConnection.findUnique({ where: { projectId } })
    if (!c) return { success: true, connection: null, canEdit }
    return {
      success: true,
      canEdit,
      connection: {
        baseUrl: c.baseUrl,
        deployment: c.deployment,
        jiraProjectKey: c.jiraProjectKey,
        jql: c.jql,
        mode: c.mode,
        authType: c.authType,
        email: c.email,
        hasToken: Boolean(c.tokenCiphertext),
        currentVersion: c.currentVersion,
        deferVersionName: c.deferVersionName,
        writeBack: c.writeBack,
        lastSyncedAt: c.lastSyncedAt?.toISOString() ?? null,
        lastSyncStatus: c.lastSyncStatus,
        lastSyncError: c.lastSyncError,
        lastSyncStats: (c.lastSyncStats as unknown as SyncStats) ?? null,
        // Only people who can edit the connection see the webhook secret.
        webhookUrl: canEdit ? webhookUrl(c.id, c.webhookSecret) : '',
      },
    }
  } catch (error) {
    return fail(error, 'getJiraConnectionAction')
  }
}

export async function syncJiraNowAction(projectId: string): Promise<Result<{ stats: SyncStats }>> {
  try {
    const access = await requireProjectAccess(z.string().min(1).parse(projectId))
    assertPm(access)
    const c = await db.jiraConnection.findUnique({ where: { projectId }, select: { id: true } })
    if (!c) throw new Error('This project is not connected to Jira')
    const stats = await syncJiraConnection(c.id, {
      afterSync: async (pid) => {
        await runChain(pid, { trigger: 'source_sync', actorId: access.userId, bypassDebounce: true })
      },
    })
    revalidateProject(projectId)
    return { success: true, stats }
  } catch (error) {
    return fail(error, 'syncJiraNowAction')
  }
}

const SettingsSchema = z.object({
  writeBack: z.boolean().optional(),
  currentVersion: z.string().trim().max(100).nullable().optional(),
  deferVersionName: z.string().trim().min(1).max(100).optional(),
  jql: z.string().trim().min(1).max(2000).optional(),
  email: z.string().trim().max(200).optional(),
  token: z.string().trim().max(4000).optional(),
})

export async function updateJiraSettingsAction(projectId: string, input: z.input<typeof SettingsSchema>): Promise<Result<object>> {
  try {
    const access = await requireProjectAccess(z.string().min(1).parse(projectId))
    assertPm(access)
    const data = SettingsSchema.parse(input)
    const c = await db.jiraConnection.findUniqueOrThrow({ where: { projectId } })
    const tokenUpdate = data.token
      ? { tokenCiphertext: sealToken(data.token), authType: data.email || c.email ? 'basic' : 'bearer', email: data.email || c.email }
      : {}
    const hasCreds = Boolean(data.token || c.tokenCiphertext)
    if (data.writeBack && !hasCreds) throw new Error('Writing back to Jira needs an API token with edit rights')
    if (data.writeBack && c.mode === 'replay') throw new Error('Replays of past releases are read-only')
    await db.jiraConnection.update({
      where: { projectId },
      data: {
        ...(data.writeBack !== undefined ? { writeBack: data.writeBack } : {}),
        ...(data.currentVersion !== undefined && c.mode === 'live' ? { currentVersion: data.currentVersion || null } : {}),
        ...(data.deferVersionName ? { deferVersionName: data.deferVersionName } : {}),
        ...(data.jql && c.mode === 'live' ? { jql: data.jql } : {}),
        ...tokenUpdate,
      },
    })
    revalidateProject(projectId)
    return { success: true }
  } catch (error) {
    return fail(error, 'updateJiraSettingsAction')
  }
}

/** Removes the link. Imported issues stay in the project; nothing changes in Jira. */
export async function disconnectJiraAction(projectId: string): Promise<Result<object>> {
  try {
    const access = await requireProjectAccess(z.string().min(1).parse(projectId))
    assertPm(access)
    await db.jiraConnection.deleteMany({ where: { projectId } })
    revalidateProject(projectId)
    return { success: true }
  } catch (error) {
    return fail(error, 'disconnectJiraAction')
  }
}
