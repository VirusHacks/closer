import { exec, execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const execAsync = promisify(exec)

const MAX_TEST_OUTPUT = 20_000

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    maxBuffer: 20 * 1024 * 1024,
  })
  return stdout
}

export async function resolveBase(cwd: string, base?: string): Promise<string> {
  if (base && base.trim()) return base.trim()
  try {
    const mergeBase = (await git(cwd, ['merge-base', 'HEAD', 'origin/HEAD'])).trim()
    if (mergeBase) return mergeBase
  } catch {
    // No origin/HEAD
  }
  try {
    await git(cwd, ['rev-parse', '--verify', 'HEAD~1'])
    return 'HEAD~1'
  } catch {
    return 'HEAD'
  }
}

export async function collectDiff(
  cwd: string,
  base?: string,
): Promise<{ diff: string; base: string }> {
  const resolvedBase = await resolveBase(cwd, base)
  const diff = await git(cwd, ['diff', resolvedBase])
  return { diff, base: resolvedBase }
}

export async function switchOrCreateBranch(cwd: string, branch: string): Promise<void> {
  try {
    await git(cwd, ['rev-parse', '--verify', `refs/heads/${branch}`])
    await git(cwd, ['switch', branch])
  } catch {
    await git(cwd, ['switch', '-c', branch])
  }
}

export async function currentBranch(cwd: string): Promise<string | undefined> {
  try {
    const b = (await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'])).trim()
    return b && b !== 'HEAD' ? b : undefined
  } catch {
    return undefined
  }
}

export async function detectRepoFullName(cwd: string): Promise<string | undefined> {
  try {
    const remote = (await git(cwd, ['remote', 'get-url', 'origin'])).trim()
    const match = remote.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/i)
    return match ? match[1] : undefined
  } catch {
    return undefined
  }
}

export async function runTests(
  cwd: string,
  command: string,
  timeoutMs = 180_000,
): Promise<string> {
  try {
    const { stdout, stderr } = await execAsync(command, {
      cwd,
      timeout: timeoutMs,
      maxBuffer: 10 * 1024 * 1024,
    })
    const combined = [stdout, stderr].filter(Boolean).join('\n')
    const trimmed =
      combined.length > MAX_TEST_OUTPUT
        ? combined.slice(combined.length - MAX_TEST_OUTPUT)
        : combined
    return `${trimmed.trimEnd()}\nexit code 0`
  } catch (err: any) {
    const stdout = typeof err?.stdout === 'string' ? err.stdout : ''
    const stderr = typeof err?.stderr === 'string' ? err.stderr : ''
    const code = typeof err?.code === 'number' ? err.code : 1
    const combined = [stdout, stderr].filter(Boolean).join('\n') || String(err?.message ?? err)
    const trimmed =
      combined.length > MAX_TEST_OUTPUT
        ? combined.slice(combined.length - MAX_TEST_OUTPUT)
        : combined
    return `${trimmed.trimEnd()}\nexit code ${code}`
  }
}
