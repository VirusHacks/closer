import { describe, expect, it } from 'vitest'
import { editorConfigs } from './editor-config'

describe('editorConfigs', () => {
  const baseUrl = 'https://localhost:3000'
  const token = 'cmd_abcdefghijklmnopqrstuvwxyz0123456789ABCD'

  it('produces VS Code, Cursor, and Claude Code configs using npx by default', () => {
    const cfg = editorConfigs(baseUrl, token)

    const vscode = JSON.parse(cfg.vscode)
    expect(vscode.servers.commando).toEqual({
      type: 'stdio',
      command: 'npx',
      args: ['-y', 'commando-ai-mcp'],
      env: {
        COMMANDO_URL: baseUrl,
        COMMANDO_TOKEN: token,
      },
    })

    const cursor = JSON.parse(cfg.cursor)
    expect(cursor.mcpServers.commando).toEqual({
      command: 'npx',
      args: ['-y', 'commando-ai-mcp'],
      env: {
        COMMANDO_URL: baseUrl,
        COMMANDO_TOKEN: token,
      },
    })

    expect(cfg.claudeCode).toContain(`--env COMMANDO_URL=${baseUrl}`)
    expect(cfg.claudeCode).toContain(`--env COMMANDO_TOKEN=${token}`)
    expect(cfg.claudeCode).toContain('-- npx -y commando-ai-mcp')
  })

  it('uses node and the given localPath across all three configs when localPath is set', () => {
    const localPath = '/Users/dev/commando-build/mcp-server/dist/index.js'
    const cfg = editorConfigs(baseUrl, token, { localPath })

    const vscode = JSON.parse(cfg.vscode)
    expect(vscode.servers.commando.command).toBe('node')
    expect(vscode.servers.commando.args).toEqual([localPath])

    const cursor = JSON.parse(cfg.cursor)
    expect(cursor.mcpServers.commando.command).toBe('node')
    expect(cursor.mcpServers.commando.args).toEqual([localPath])

    expect(cfg.claudeCode).toContain(`-- node ${localPath}`)
  })
})
