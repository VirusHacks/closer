export interface EditorConfigSnippets {
  vscode: string
  cursor: string
  claudeCode: string
}

export interface EditorConfigOptions {
  localPath?: string
}

/**
 * Generates copy-paste MCP configuration snippets for VS Code, Cursor and Claude Code.
 */
export function editorConfigs(
  baseUrl: string,
  token: string,
  options?: EditorConfigOptions,
): EditorConfigSnippets {
  const cleanUrl = baseUrl.replace(/\/+$/, '')
  const useLocal = Boolean(options?.localPath)
  const command = useLocal ? 'node' : 'npx'
  const args = useLocal ? [options!.localPath!] : ['-y', 'commando-ai-mcp']

  const env = {
    COMMANDO_URL: cleanUrl,
    COMMANDO_TOKEN: token,
  }

  const vscodeObj = {
    servers: {
      commando: {
        type: 'stdio',
        command,
        args,
        env,
      },
    },
  }

  const cursorObj = {
    mcpServers: {
      commando: {
        command,
        args,
        env,
      },
    },
  }

  const cmdTail = useLocal ? `node ${options!.localPath!}` : 'npx -y commando-ai-mcp'
  const claudeCode = `claude mcp add commando --env COMMANDO_URL=${cleanUrl} --env COMMANDO_TOKEN=${token} -- ${cmdTail}`

  return {
    vscode: JSON.stringify(vscodeObj, null, 2),
    cursor: JSON.stringify(cursorObj, null, 2),
    claudeCode,
  }
}
