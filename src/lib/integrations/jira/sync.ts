/**
 * Jira -> Commando sync.
 *
 * Mirrors one Jira project (or JQL filter) into one Commando project:
 *   - each Jira fixVersion becomes a sprint (released = completed, first unreleased = active)
 *   - each issue is upserted by its Jira key, with Jira's real timestamps
 *   - each issue's status history is rebuilt from Jira's changelog, so throughput,
 *     cycle time and the forecast use what really happened in Jira
 *   - issues that leave the filter, or are resolved as Won't Fix / Duplicate, are archived
 *
 * Two modes:
 *   live   - Jira as it is now (a real team using the product)
 *   replay - a past release rebuilt as if "today" were a point inside it, with every
 *            timestamp shifted by one constant offset (for demos and backtests)
 *
 * Re-running a sync is idempotent: unchanged issues are not written.
 * Local scope deferrals (approved in Commando's Agent network) are kept until Jira
 * itself shows the issue done or moved.
 */

import { randomBytes, createHash } from 'node:crypto';
import type {
  IssuePriority,
  IssueStatus,
  IssueType,
  Prisma,
  SprintStatus,
} from '@prisma/client';
import { db } from '@/lib/db';
import { withStatusChangeContext } from '@/lib/issue-status/transitions';
import { weeklyThroughput, WEEK_MS } from '@/lib/forecast/throughput';
import { openSecret, sealSecret } from '@/lib/crypto/secret-box';
import {
  JiraClient,
  type JiraAuth,
  type JiraVersion,
} from '@/lib/sources/jira/client';
import {
  completedAt,
  startedAt,
  statusAt,
  type CommandoStatus,
} from '@/lib/sources/jira/mapping';
import {
  fetchJiraSnapshot,
  type JiraIssueSnapshot,
  type JiraProjectSnapshot,
} from '@/lib/sources/jira/snapshot';

export const DEFER_SPRINT_NAME = 'Next release';
const ILLUSTRATIVE_TEAM = [
  { id: 'demo-dev-1', name: 'Asha (demo)', rate: 75 },
  { id: 'demo-dev-2', name: 'Marco (demo)', rate: 70 },
  { id: 'demo-dev-3', name: 'Lena (demo)', rate: 65 },
  { id: 'demo-dev-4', name: 'Ravi (demo)', rate: 60 },
];

export interface ReplayFacts {
  currentVersion: string;
  replayAt: string;
  shiftedTo: string;
  shiftDays: number;
  remainingAtReplay: number;
  weeklyHistory: number[];
  spreadsheetPromise: string;
  actualRelease: string | null;
  actualLastCompletion: string;
}

export interface SyncStats {
  fetched: number;
  created: number;
  updated: number;
  unchanged: number;
  archived: number;
  skipped: number;
  sprints: number;
  people: number;
  asOf: string;
  durationMs: number;
  /** True when anything that affects the forecast changed. */
  changed: boolean;
  replay?: ReplayFacts;
}


type ConnectionRow = {
  id: string;
  projectId: string;
  baseUrl: string;
  deployment: string;
  authType: string;
  email: string | null;
  tokenCiphertext: string | null;
  jiraProjectKey: string;
  jql: string;
  mode: string;
  replayAt: Date | null;
  replayShiftedTo: Date | null;
  currentVersion: string | null;
  deferVersionName: string;
  hourlyRate: number;
};

// ---------------------------------------------------------------------------
// Credentials
// ---------------------------------------------------------------------------

export function authFromInput(input: {
  authType?: string;
  email?: string | null;
  token?: string | null;
}): JiraAuth {
  const token = input.token?.trim();
  if (!token || input.authType === 'none') return { type: 'none' };
  if (input.authType === 'bearer' || !input.email?.trim())
    return { type: 'bearer', token };
  return { type: 'basic', email: input.email.trim(), token };
}

export function clientForConnection(
  conn: Pick<
    ConnectionRow,
    'baseUrl' | 'deployment' | 'authType' | 'email' | 'tokenCiphertext'
  >,
): JiraClient {
  const token = conn.tokenCiphertext ? openSecret(conn.tokenCiphertext) : null;
  return new JiraClient({
    baseUrl: conn.baseUrl,
    deployment: conn.deployment === 'cloud' ? 'cloud' : 'server',
    auth: authFromInput({ authType: conn.authType, email: conn.email, token }),
  });
}

export function sealToken(token: string | null | undefined): string | null {
  return token?.trim() ? sealSecret(token.trim()) : null;
}

export function newWebhookSecret(): string {
  return randomBytes(24).toString('base64url');
}

// ---------------------------------------------------------------------------
// Pure planning helpers
// ---------------------------------------------------------------------------

function releaseTime(v: { releaseDate?: string } | undefined): number {
  return v?.releaseDate ? Date.parse(v.releaseDate) : Number.POSITIVE_INFINITY;
}

/** The release an issue first shipped in: the earliest-dated of its fixVersions (unreleased last). */
export function primaryVersion(
  issue: JiraIssueSnapshot,
  versions: Map<string, JiraVersion>,
): { id: string; name: string } | null {
  if (issue.fixVersions.length === 0) return null;
  return [...issue.fixVersions].sort((a, b) => {
    const d = releaseTime(versions.get(a.id)) - releaseTime(versions.get(b.id));
    if (d !== 0) return d;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  })[0];
}

/** The version a live project is working towards: the configured one, else the first unreleased version with issues. */
export function currentVersionFor(
  snapshot: JiraProjectSnapshot,
  configured: string | null,
): JiraVersion | null {
  if (configured)
    return snapshot.versions.find((v) => v.name === configured) ?? null;
  const used = new Set(
    snapshot.issues.flatMap((i) => i.fixVersions.map((v) => v.id)),
  );
  return (
    snapshot.versions.find(
      (v) => !v.released && !v.archived && used.has(v.id),
    ) ?? null
  );
}

export interface ReplayPlan {
  current: JiraVersion;
  start: Date;
  end: Date;
  replayAt: Date;
}

/**
 * Replay point for a past release: `fraction` of the way from the previous release's
 * date to the current release's last real completion.
 */
export function planReplay(
  snapshot: JiraProjectSnapshot,
  currentVersion: string,
  fraction = 0.5,
): ReplayPlan {
  const versions = new Map(snapshot.versions.map((v) => [v.id, v]));
  const current = snapshot.versions.find((v) => v.name === currentVersion);
  if (!current)
    throw new Error(
      `Version ${currentVersion} not found in Jira project ${snapshot.projectKey}`,
    );
  const inCurrent = snapshot.issues.filter(
    (i) => primaryVersion(i, versions)?.id === current.id && !i.notDelivered,
  );
  const far = new Date('2999-01-01');
  const completions = inCurrent
    .map((i) => completedAt(i.timeline, far))
    .filter((d): d is Date => Boolean(d));
  if (completions.length === 0)
    throw new Error(`No completed issues in ${currentVersion} to replay`);
  // A released version ends when it shipped. Tickets resolved long after the release
  // (late housekeeping) must not stretch the window.
  const end =
    current.released && current.releaseDate
      ? new Date(current.releaseDate)
      : new Date(Math.max(...completions.map((d) => d.getTime())));
  // Start: the previous release that this import actually contains (patch releases of
  // other lines included), else the first completion in the current release.
  const usedIds = new Set(
    snapshot.issues
      .map((i) => primaryVersion(i, versions)?.id)
      .filter(Boolean) as string[],
  );
  const previousDates = snapshot.versions
    .filter((v) => v.id !== current.id && usedIds.has(v.id) && v.releaseDate)
    .map((v) => releaseTime(v))
    .filter((t) => t < end.getTime() - 14 * 86_400_000);
  const start = previousDates.length
    ? new Date(Math.max(...previousDates))
    : new Date(Math.min(...completions.map((d) => d.getTime())));
  return {
    current,
    start,
    end,
    replayAt: new Date(
      start.getTime() + fraction * (end.getTime() - start.getTime()),
    ),
  };
}

function shadowUserId(baseUrl: string, externalId: string): string {
  return `jira:${createHash('sha256').update(`${baseUrl}|${externalId}`).digest('hex').slice(0, 16)}`;
}

// ---------------------------------------------------------------------------
// Apply a snapshot to a project
// ---------------------------------------------------------------------------

export interface ApplyInput {
  projectId: string;
  ownerId: string;
  connection: ConnectionRow;
  snapshot: JiraProjectSnapshot;
  now?: Date;
  /** The snapshot only holds recently updated issues: do not archive the ones it lacks. */
  partial?: boolean;
}

export async function applyJiraSnapshot(input: ApplyInput): Promise<SyncStats> {
  const started = Date.now();
  const { projectId, ownerId, connection, snapshot } = input;
  const now = input.now ?? new Date();
  const replay = connection.mode === 'replay';
  const versions = new Map(snapshot.versions.map((v) => [v.id, v]));

  // Time frame: live = now; replay = a past instant, shifted to `replayShiftedTo`.
  let asOf = now;
  let shiftMs = 0;
  let current: JiraVersion | null;
  if (replay) {
    if (
      !connection.currentVersion ||
      !connection.replayAt ||
      !connection.replayShiftedTo
    ) {
      throw new Error(
        'Replay connections need a current version and replay point',
      );
    }
    asOf = connection.replayAt;
    shiftMs =
      connection.replayShiftedTo.getTime() - connection.replayAt.getTime();
    current =
      snapshot.versions.find((v) => v.name === connection.currentVersion) ??
      null;
    if (!current)
      throw new Error(`Version ${connection.currentVersion} not found`);
  } else {
    current = currentVersionFor(snapshot, connection.currentVersion);
    if (input.partial && !connection.currentVersion) {
      // A partial snapshot only holds changed issues; keep the release the last full sync chose.
      const active = await db.sprint.findFirst({
        where: { projectId, status: 'ACTIVE', externalId: { not: null } },
        select: { externalId: true },
      });
      current =
        (active && snapshot.versions.find((v) => v.id === active.externalId)) ||
        current;
    }
  }
  const shift = (d: Date) => new Date(d.getTime() + shiftMs);
  const currentRelease = current
    ? releaseTime(current)
    : Number.POSITIVE_INFINITY;

  // ---- Decide each issue's state at asOf ---------------------------------
  type Planned = {
    issue: JiraIssueSnapshot;
    versionId: string | null;
    status: CommandoStatus;
    createdAt: Date;
    startedAt: Date | null;
    completedAt: Date | null;
    archived: boolean;
  };
  const planned: Planned[] = [];
  let skipped = 0;
  for (const issue of snapshot.issues) {
    const version = primaryVersion(issue, versions);
    const isCurrent = Boolean(current && version?.id === current.id);
    if (
      replay &&
      version &&
      !isCurrent &&
      releaseTime(versions.get(version.id)) > currentRelease
    ) {
      skipped++; // later releases did not exist yet at the replay point
      continue;
    }
    let status = statusAt(issue.timeline, asOf);
    let createdAt = issue.timeline.createdAt;
    if (status === null) {
      if (!replay || !isCurrent) {
        skipped++;
        continue;
      }
      // The current release's final contents are its planned scope at the replay point.
      status = 'TODO';
      createdAt = asOf;
    }
    const done = status === 'DONE';
    planned.push({
      issue,
      versionId: version?.id ?? null,
      status,
      createdAt,
      startedAt: startedAt(issue.timeline, asOf),
      completedAt: done ? completedAt(issue.timeline, asOf) : null,
      archived: done && issue.notDelivered,
    });
  }

  // ---- People -------------------------------------------------------------
  const assigneeFor = new Map<string, string>(); // jira key -> clerkId
  let peopleCount = 0;
  if (replay) {
    const team = [
      {
        id: ownerId,
        name: null as string | null,
        rate: connection.hourlyRate + 20,
      },
      ...ILLUSTRATIVE_TEAM,
    ];
    for (const m of team.slice(1)) {
      await db.user.upsert({
        where: { clerkId: m.id },
        update: {},
        create: { clerkId: m.id, email: `${m.id}@example.test`, name: m.name },
      });
      await ensureMember(projectId, m.id, m.rate);
    }
    await ensureAllocation(projectId, ownerId, team[0].rate);
    // Tickets go to the illustrative developers; the owner (the PM) keeps a cost allocation but no tickets.
    planned.forEach((p, idx) =>
      assigneeFor.set(p.issue.key, ILLUSTRATIVE_TEAM[idx % ILLUSTRATIVE_TEAM.length].id),
    );
    peopleCount = team.length;
  } else {
    const activeSince = now.getTime() - 90 * 24 * 3600 * 1000;
    const people = new Map<
      string,
      { displayName: string; email: string | null; active: boolean }
    >();
    for (const p of planned) {
      const a = p.issue.assignee;
      if (!a) continue;
      const active =
        p.status !== 'DONE' ||
        (p.issue.updatedAt?.getTime() ?? 0) >= activeSince;
      const prev = people.get(a.externalId);
      people.set(a.externalId, {
        displayName: a.displayName,
        email: a.email,
        active: Boolean(prev?.active || active),
      });
    }
    for (const [externalId, person] of Array.from(people.entries())) {
      let clerkId: string | null = null;
      if (person.email) {
        const existing = await db.user.findUnique({
          where: { email: person.email },
          select: { clerkId: true },
        });
        clerkId = existing?.clerkId ?? null;
      }
      if (!clerkId) {
        clerkId = shadowUserId(connection.baseUrl, externalId);
        await db.user.upsert({
          where: { clerkId },
          update: { name: person.displayName },
          create: {
            clerkId,
            email: `${clerkId.replace(':', '-')}@jira.invalid`,
            name: person.displayName,
          },
        });
      }
      if (person.active && clerkId !== ownerId) {
        await ensureMember(projectId, clerkId, connection.hourlyRate);
        peopleCount++;
      }
      for (const p of planned)
        if (p.issue.assignee?.externalId === externalId)
          assigneeFor.set(p.issue.key, clerkId);
    }
    if (peopleCount === 0)
      await ensureAllocation(projectId, ownerId, connection.hourlyRate);
  }

  // ---- Sprints (one per fixVersion in use) ---------------------------------
  const usedVersionIds = Array.from(
    new Set(
      planned.map((p) => p.versionId).filter((v): v is string => Boolean(v)),
    ),
  );
  const sprintFor = new Map<string, string>();
  const existingSprints = await db.sprint.findMany({
    where: { projectId },
    select: { id: true, name: true, externalId: true, status: true },
  });
  const deferSprint =
    existingSprints.find(
      (s) => s.name === DEFER_SPRINT_NAME && s.status === 'PLANNED',
    ) ?? null;
  for (const versionId of usedVersionIds) {
    const v = versions.get(versionId)!;
    const items = planned.filter((p) => p.versionId === versionId);
    let status: SprintStatus;
    if (replay) {
      const allDone = items.every((p) => p.status === 'DONE');
      status =
        current && versionId === current.id
          ? 'ACTIVE'
          : allDone && releaseTime(v) <= asOf.getTime()
            ? 'COMPLETED'
            : 'ACTIVE';
    } else {
      status = v.released
        ? 'COMPLETED'
        : current && versionId === current.id
          ? 'ACTIVE'
          : 'PLANNED';
    }
    if (v.name === connection.deferVersionName && deferSprint) {
      // Jira's deferral version and Commando's "Next release" sprint are the same bucket.
      await db.sprint.update({
        where: { id: deferSprint.id },
        data: { externalId: v.id },
      });
      sprintFor.set(versionId, deferSprint.id);
      continue;
    }
    const startCandidates = items
      .map((p) => p.startedAt ?? p.createdAt)
      .map((d) => d.getTime());
    const startDate = v.startDate
      ? new Date(v.startDate)
      : new Date(Math.min(...startCandidates));
    const endDate =
      status === 'COMPLETED'
        ? v.releaseDate && !replay
          ? new Date(v.releaseDate)
          : new Date(
              Math.max(
                ...items.map((p) => (p.completedAt ?? p.createdAt).getTime()),
              ),
            )
        : null;
    const data = {
      name: v.name,
      status,
      startDate: shift(startDate),
      endDate: endDate ? shift(endDate) : null,
      externalId: v.id,
    };
    const existing = existingSprints.find((s) => s.externalId === v.id);
    if (existing && input.partial) {
      // Dates computed from a few changed issues would be wrong; only refresh the status.
      if (existing.status !== status)
        await db.sprint.update({
          where: { id: existing.id },
          data: { status },
        });
      sprintFor.set(versionId, existing.id);
      continue;
    }
    const sprint = existing
      ? await db.sprint.update({ where: { id: existing.id }, data })
      : await db.sprint.create({ data: { ...data, projectId } });
    sprintFor.set(versionId, sprint.id);
  }

  // ---- Issues ---------------------------------------------------------------
  const existingIssues = await db.issue.findMany({
    where: { projectId, externalSource: 'jira' },
    select: {
      id: true,
      externalKey: true,
      status: true,
      title: true,
      priority: true,
      type: true,
      sprintId: true,
      assigneeId: true,
      isArchived: true,
      completedAt: true,
    },
  });
  const byKey = new Map(existingIssues.map((i) => [i.externalKey!, i]));
  const maxNumber = await db.issue.aggregate({
    where: { projectId },
    _max: { number: true },
  });
  let nextNumber = (maxNumber._max.number ?? 0) + 1;
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  let changed = false;
  const seen = new Set<string>();

  await withStatusChangeContext({ source: 'JIRA' }, async () => {
    for (const p of planned) {
      seen.add(p.issue.key);
      const existing = byKey.get(p.issue.key);
      let sprintId = p.versionId ? (sprintFor.get(p.versionId) ?? null) : null;
      // Keep a local deferral (approved in Commando) unless Jira says the work is done.
      if (
        existing &&
        deferSprint &&
        existing.sprintId === deferSprint.id &&
        p.status !== 'DONE'
      )
        sprintId = deferSprint.id;
      const data = {
        title: p.issue.title,
        description: p.issue.description,
        type: p.issue.type as IssueType,
        priority: p.issue.priority as IssuePriority,
        status: p.status as IssueStatus,
        isArchived: p.archived,
        sprintId,
        assigneeId: assigneeFor.get(p.issue.key) ?? null,
        startedAt: p.startedAt ? shift(p.startedAt) : null,
        completedAt: p.completedAt ? shift(p.completedAt) : null,
        externalSource: 'jira',
        externalKey: p.issue.key,
        externalUrl: p.issue.url,
      };
      let issueId: string;
      if (!existing) {
        const row = await db.issue.create({
          data: {
            ...data,
            number: nextNumber++,
            projectId,
            reporterId: ownerId,
            createdAt: shift(p.createdAt),
          },
          select: { id: true },
        });
        issueId = row.id;
        created++;
        changed = true;
      } else {
        const same =
          existing.status === data.status &&
          existing.title === data.title &&
          existing.priority === data.priority &&
          existing.type === data.type &&
          existing.sprintId === data.sprintId &&
          existing.assigneeId === data.assigneeId &&
          existing.isArchived === data.isArchived &&
          (existing.completedAt?.getTime() ?? null) ===
            (data.completedAt?.getTime() ?? null);
        if (same) {
          unchanged++;
          continue;
        }
        if (
          existing.status !== data.status ||
          existing.isArchived !== data.isArchived ||
          existing.sprintId !== data.sprintId
        ) {
          changed = true;
        }
        await db.issue.update({ where: { id: existing.id }, data });
        issueId = existing.id;
        updated++;
      }
      await rebuildStatusLog(
        issueId,
        projectId,
        p.issue,
        p.createdAt,
        asOf,
        shift,
      );
    }
  });

  // Issues that left the filter are archived (never deleted).
  const gone = input.partial
    ? []
    : existingIssues
        .filter((i) => !seen.has(i.externalKey!) && !i.isArchived)
        .map((i) => i.id);
  if (gone.length) {
    await db.issue.updateMany({
      where: { id: { in: gone } },
      data: { isArchived: true },
    });
    changed = true;
  }

  // ---- Project dates and replay facts ---------------------------------------
  let replayFacts: ReplayFacts | undefined;
  const projectUpdate: Prisma.ProjectUpdateInput = {};
  if (replay && current) {
    const completions = planned
      .filter((p) => p.completedAt && !p.archived)
      .map((p) => p.completedAt!);
    const history = weeklyThroughput(completions, { asOf, weeks: 12 }).map(
      (b) => b.completed,
    );
    const mean =
      history.reduce((a, b) => a + b, 0) / Math.max(history.length, 1);
    const remaining = planned.filter(
      (p) => p.status !== 'DONE' && !p.archived,
    ).length;
    const promised = new Date(
      asOf.getTime() + (remaining / Math.max(mean, 0.1)) * WEEK_MS,
    );
    const far = new Date('2999-01-01');
    // Real finish: the last completion in this release up to a week after it shipped
    // (later resolutions are housekeeping, not delivery).
    const cap =
      current.released && current.releaseDate
        ? Date.parse(current.releaseDate) + 7 * 86_400_000
        : Infinity;
    const lastCompletion = new Date(
      Math.max(
        ...snapshot.issues
          .filter(
            (i) =>
              primaryVersion(i, versions)?.id === current!.id &&
              !i.notDelivered,
          )
          .map((i) => completedAt(i.timeline, far)?.getTime() ?? 0)
          .filter((t) => t <= cap),
      ),
    );
    const sp = shift(promised);
    projectUpdate.targetDate = new Date(
      Date.UTC(sp.getUTCFullYear(), sp.getUTCMonth(), sp.getUTCDate()),
    );
    replayFacts = {
      currentVersion: current.name,
      replayAt: asOf.toISOString(),
      shiftedTo: shift(asOf).toISOString(),
      shiftDays: Math.round(shiftMs / 86_400_000),
      remainingAtReplay: remaining,
      weeklyHistory: history,
      spreadsheetPromise: sp.toISOString(),
      actualRelease: current.releaseDate
        ? shift(new Date(current.releaseDate)).toISOString()
        : null,
      actualLastCompletion: shift(lastCompletion).toISOString(),
    };
  } else if (current?.releaseDate && !current.released) {
    const d = new Date(current.releaseDate);
    projectUpdate.targetDate = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
    );
  }
  if (Object.keys(projectUpdate).length)
    await db.project.update({ where: { id: projectId }, data: projectUpdate });

  return {
    fetched: snapshot.issues.length,
    created,
    updated,
    unchanged,
    archived: gone.length + planned.filter((p) => p.archived).length,
    skipped,
    sprints: sprintFor.size,
    people: peopleCount,
    asOf: shift(asOf).toISOString(),
    durationMs: Date.now() - started,
    changed,
    replay: replayFacts,
  };
}

async function ensureMember(
  projectId: string,
  userId: string,
  hourlyRate: number,
) {
  const member = await db.projectMember.findFirst({
    where: { projectId, userId },
    select: { id: true },
  });
  if (!member)
    await db.projectMember.create({
      data: { projectId, userId, role: 'MEMBER' },
    });
  await ensureAllocation(projectId, userId, hourlyRate);
}

async function ensureAllocation(
  projectId: string,
  userId: string,
  hourlyRate: number,
) {
  const alloc = await db.resourceAllocation.findFirst({
    where: { projectId, userId },
    select: { id: true },
  });
  if (!alloc) {
    await db.resourceAllocation.create({
      data: {
        projectId,
        userId,
        hourlyRate,
        allocatedHours: 40,
        totalCapacityHours: 40,
        availableHours: 0,
      },
    });
  }
}

/** Replace an issue's imported status history with Jira's real transitions (app-made changes are kept). */
async function rebuildStatusLog(
  issueId: string,
  projectId: string,
  issue: JiraIssueSnapshot,
  createdAt: Date,
  asOf: Date,
  shift: (d: Date) => Date,
) {
  await db.issueStatusChange.deleteMany({
    where: { issueId, source: { in: ['JIRA', 'IMPORT'] } },
  });
  const rows: Prisma.IssueStatusChangeCreateManyInput[] = [
    {
      issueId,
      projectId,
      fromStatus: null,
      toStatus: (createdAt.getTime() >= asOf.getTime()
        ? 'TODO'
        : issue.timeline.initialStatus) as IssueStatus,
      changedAt: shift(createdAt),
      source: 'JIRA',
    },
  ];
  for (const t of issue.timeline.transitions) {
    if (
      t.changedAt.getTime() > asOf.getTime() ||
      t.changedAt.getTime() < createdAt.getTime()
    )
      continue;
    rows.push({
      issueId,
      projectId,
      fromStatus: (t.fromStatus ?? null) as IssueStatus | null,
      toStatus: t.toStatus as IssueStatus,
      changedAt: shift(t.changedAt),
      source: 'JIRA',
    });
  }
  // Issues created already done (no transition) still need a completion record.
  if (
    issue.timeline.transitions.length === 0 &&
    issue.timeline.currentStatus === 'DONE' &&
    issue.timeline.resolvedAt
  ) {
    const at = issue.timeline.resolvedAt;
    if (at.getTime() <= asOf.getTime()) {
      rows.push({
        issueId,
        projectId,
        fromStatus: 'TODO',
        toStatus: 'DONE',
        changedAt: shift(at),
        source: 'JIRA',
      });
    }
  }
  await db.issueStatusChange.createMany({ data: rows });
}

// ---------------------------------------------------------------------------
// Orchestration
// ---------------------------------------------------------------------------

/** Narrows a JQL filter to issues updated in the last `minutes` (relative, so time zones do not matter). */
export function incrementalJql(jql: string, minutes: number): string {
  const base = jql.replace(/\s+ORDER\s+BY\s+[\s\S]*$/i, '').trim();
  return `(${base}) AND updated >= -${Math.max(1, Math.round(minutes))}m ORDER BY updated ASC`;
}

export interface SyncDeps {
  /** For tests: supply a snapshot instead of calling Jira. */
  fetchSnapshot?: (conn: ConnectionRow) => Promise<JiraProjectSnapshot>;
  /** Called after a sync that changed something (the app re-runs the Agent network here). */
  afterSync?: (projectId: string, stats: SyncStats) => Promise<void>;
}

const inFlight = new Map<string, Promise<SyncStats>>();

/** Pull from Jira and apply. Concurrent calls for the same connection share one run. */
export function syncJiraConnection(
  connectionId: string,
  deps: SyncDeps = {},
): Promise<SyncStats> {
  const existing = inFlight.get(connectionId);
  if (existing) return existing;
  const work = runSync(connectionId, deps).finally(() =>
    inFlight.delete(connectionId),
  );
  inFlight.set(connectionId, work);
  return work;
}

async function runSync(
  connectionId: string,
  deps: SyncDeps,
): Promise<SyncStats> {
  const conn = await db.jiraConnection.findUniqueOrThrow({
    where: { id: connectionId },
    include: { project: { select: { ownerId: true } } },
  });
  await db.jiraConnection.update({
    where: { id: conn.id },
    data: { lastSyncStatus: 'running', lastSyncError: null },
  });
  try {
    // Live connections pull only what changed since the last good sync, with a full
    // pass every 6 hours (which also archives issues that left the filter).
    const sinceMs =
      conn.lastSyncedAt && conn.lastSyncStatus !== 'error'
        ? Date.now() - conn.lastSyncedAt.getTime()
        : Infinity;
    const partial =
      !deps.fetchSnapshot && conn.mode === 'live' && sinceMs < 6 * 3600_000;
    const jql = partial
      ? incrementalJql(conn.jql, Math.ceil(sinceMs / 60_000) + 10)
      : conn.jql;
    const snapshot = deps.fetchSnapshot
      ? await deps.fetchSnapshot(conn)
      : await fetchJiraSnapshot(clientForConnection(conn), {
          projectKey: conn.jiraProjectKey,
          jql,
        });
    const stats = await applyJiraSnapshot({
      projectId: conn.projectId,
      ownerId: conn.project.ownerId,
      connection: conn,
      snapshot,
      partial,
    });
    await db.jiraConnection.update({
      where: { id: conn.id },
      data: {
        lastSyncedAt: new Date(),
        lastSyncStatus: 'ok',
        lastSyncError: null,
        lastSyncStats: stats as unknown as Prisma.InputJsonValue,
      },
    });
    if (stats.changed && deps.afterSync)
      await deps.afterSync(conn.projectId, stats);
    return stats;
  } catch (error) {
    await db.jiraConnection.update({
      where: { id: conn.id },
      data: {
        lastSyncStatus: 'error',
        lastSyncError:
          error instanceof Error ? error.message.slice(0, 500) : 'Sync failed',
      },
    });
    throw error;
  }
}

export interface CreateFromJiraInput {
  ownerId: string;
  baseUrl: string;
  jiraProjectKey: string;
  jql?: string;
  authType?: 'none' | 'basic' | 'bearer';
  email?: string | null;
  token?: string | null;
  projectName?: string;
  mode?: 'live' | 'replay';
  currentVersion?: string | null;
  replayFraction?: number;
  hourlyRate?: number;
  budget?: number | null;
  internal?: boolean;
  writeBack?: boolean;
  /** For tests. */
  snapshot?: JiraProjectSnapshot;
}

/** Creates a Commando project linked to a Jira project and runs the first sync. */
export async function createProjectFromJira(
  input: CreateFromJiraInput,
  deps: SyncDeps = {},
) {
  const auth = authFromInput({
    authType: input.authType,
    email: input.email,
    token: input.token,
  });
  const client = new JiraClient({ baseUrl: input.baseUrl, auth });
  const deployment = await (input.snapshot
    ? Promise.resolve(input.snapshot.deployment)
    : client.detectDeployment());
  const jql =
    input.jql?.trim() ||
    `project = "${input.jiraProjectKey}" ORDER BY created ASC`;
  const snapshot =
    input.snapshot ??
    (await fetchJiraSnapshot(client, {
      projectKey: input.jiraProjectKey,
      jql,
    }));
  if (snapshot.issues.length === 0)
    throw new Error('That Jira filter returned no issues.');

  const mode = input.mode ?? 'live';
  let replayAt: Date | null = null;
  let replayShiftedTo: Date | null = null;
  let budget: number | null = input.budget ?? null;
  let startedAtGuess = new Date(
    Math.min(...snapshot.issues.map((i) => i.timeline.createdAt.getTime())),
  );
  if (mode === 'replay') {
    if (!input.currentVersion) throw new Error('Choose the release to replay');
    const plan = planReplay(
      snapshot,
      input.currentVersion,
      input.replayFraction ?? 0.5,
    );
    replayAt = plan.replayAt;
    replayShiftedTo = new Date();
    startedAtGuess = plan.start;
  }
  const shiftMs =
    replayAt && replayShiftedTo
      ? replayShiftedTo.getTime() - replayAt.getTime()
      : 0;

  const project = await db.project.create({
    data: {
      name: input.projectName?.trim() || `${input.jiraProjectKey} (Jira)`,
      key: `${input.jiraProjectKey
        .replace(/[^A-Z0-9]/gi, '')
        .slice(0, 6)
        .toUpperCase()}${String(Date.now()).slice(-4)}`,
      description:
        mode === 'replay'
          ? `Replay of ${input.jiraProjectKey} ${input.currentVersion} from ${snapshot.baseUrl}. Issues, statuses and every status change are real Jira history, shifted so that ${Math.round((input.replayFraction ?? 0.5) * 100)}% through ${input.currentVersion} is today. Team rates, budget and the promised date (work left divided by average pace) are illustrative.`
          : `Synced from Jira (${snapshot.baseUrl}, ${input.jiraProjectKey}). Jira stays the source of truth; Commando reads it and forecasts on top.`,
      ownerId: input.ownerId,
      createdAt: new Date(startedAtGuess.getTime() + shiftMs),
      contractType: input.internal === false ? 'FIXED_PRICE' : 'INTERNAL',
      totalBudget: budget,
      budgetStartDate: new Date(startedAtGuess.getTime() + shiftMs),
    },
  });

  try {
    const connection = await db.jiraConnection.create({
      data: {
        projectId: project.id,
        createdById: input.ownerId,
        baseUrl: snapshot.baseUrl,
        deployment,
        authType: auth.type,
        email: auth.type === 'basic' ? auth.email : null,
        tokenCiphertext: auth.type === 'none' ? null : sealToken(auth.token),
        jiraProjectKey: input.jiraProjectKey,
        jql,
        mode,
        replayAt,
        replayShiftedTo,
        currentVersion: input.currentVersion ?? null,
        writeBack: Boolean(input.writeBack) && auth.type !== 'none',
        hourlyRate: input.hourlyRate ?? 75,
        webhookSecret: newWebhookSecret(),
      },
    });

    const stats = await syncJiraConnection(connection.id, {
      ...deps,
      fetchSnapshot: async () => snapshot,
    });

    // Replay demos get an illustrative budget sized to the spreadsheet plan, like the GitHub replay.
    if (mode === 'replay' && budget == null && stats.replay) {
      const allocations = await db.resourceAllocation.findMany({
        where: { projectId: project.id },
        select: { hourlyRate: true, allocatedHours: true },
      });
      const weekly = allocations.reduce(
        (s, a) => s + (a.hourlyRate ?? 0) * (a.allocatedHours ?? 40),
        0,
      );
      const weeks =
        (Date.parse(stats.replay.spreadsheetPromise) -
          (startedAtGuess.getTime() + shiftMs)) /
        WEEK_MS;
      budget = Math.round((weekly * weeks) / 1000) * 1000;
      await db.project.update({
        where: { id: project.id },
        data: { totalBudget: budget },
      });
    }
    return { projectId: project.id, connectionId: connection.id, stats };
  } catch (error) {
    // Never leave a half-imported project behind.
    await db.project.delete({ where: { id: project.id } }).catch(() => {});
    throw error;
  }
}
