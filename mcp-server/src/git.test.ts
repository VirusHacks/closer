import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { collectDiff, runTests } from './git'

const tempDirs: string[] = []

function makeTempRepo(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'commando-mcp-git-'))
  tempDirs.push(dir)
  execFileSync('git', ['init'], { cwd: dir })
  execFileSync('git', ['config', 'user.email', 'test@example.test'], { cwd: dir })
  execFileSync('git', ['config', 'user.name', 'Test'], { cwd: dir })
  fs.writeFileSync(path.join(dir, 'config.ts'), 'export const LAUNCH_DATE = "2027-01-02"\n')
  execFileSync('git', ['add', '.'], { cwd: dir })
  execFileSync('git', ['commit', '-m', 'initial'], { cwd: dir })
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('mcp-server git helpers', () => {
  it('collectDiff returns a diff containing uncommitted working-tree changes', async () => {
    const dir = makeTempRepo()
    fs.writeFileSync(path.join(dir, 'config.ts'), 'export const LAUNCH_DATE = "2027-01-09"\n')

    const { diff } = await collectDiff(dir)
    expect(diff).toContain('config.ts')
    expect(diff).toContain('2027-01-09')
  })

  it('runTests captures output and appends the exit code line on failure', async () => {
    const dir = makeTempRepo()
    const output = await runTests(dir, 'node -e "console.log(\'boom\'); process.exit(1)"')
    expect(output).toContain('boom')
    expect(output.trimEnd().endsWith('exit code 1')).toBe(true)
  })
})
