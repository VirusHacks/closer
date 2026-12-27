import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const PROJECT_PAGES_ROOT = path.resolve(
  process.cwd(),
  'src/app/(main)/(pages)/projects/[projectId]',
)

function walkSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full))
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      out.push(full)
    }
  }
  return out
}

describe('project pages guard against fake numbers and dead handlers', () => {
  const files = walkSourceFiles(PROJECT_PAGES_ROOT)

  it('finds project page source files to scan', () => {
    expect(files.length).toBeGreaterThan(20)
  })

  it('has no Math.random() calls in project pages or actions', () => {
    const hits: string[] = []
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      if (/\bMath\.random\s*\(/.test(content)) {
        hits.push(path.relative(process.cwd(), file))
      }
    }
    expect(hits).toEqual([])
  })

  it('has no empty onClick handlers or console.log inside onClick handlers', () => {
    const hits: string[] = []
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      if (/onClick=\{\s*\(\s*\)\s*=>\s*\{\s*\}\s*\}/.test(content)) {
        hits.push(`${path.relative(process.cwd(), file)}: empty onClick`)
      }
      if (/onClick=\{\s*\([^)]*\)\s*=>\s*\{[^}]{0,200}console\.log\s*\(/.test(content)) {
        hits.push(`${path.relative(process.cwd(), file)}: console.log in onClick`)
      }
    }
    expect(hits).toEqual([])
  })

  it('has no comments mentioning mock or hardcoded data', () => {
    const hits: string[] = []
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, idx) => {
        if (/(\/\/|\/\*).*\b(mock|hardcoded)\b/i.test(line)) {
          hits.push(`${path.relative(process.cwd(), file)}:${idx + 1}: ${line.trim()}`)
        }
      })
    }
    expect(hits).toEqual([])
  })

  it('does not read NEXT_PUBLIC_TAVUS_API_KEY in browser code', () => {
    const hits: string[] = []
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8')
      if (content.includes('NEXT_PUBLIC_TAVUS')) {
        hits.push(path.relative(process.cwd(), file))
      }
    }
    expect(hits).toEqual([])
  })
})
