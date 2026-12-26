# Commando-AI MCP Server

Thin MCP client for Commando's **Request → Done** loop. Connects VS Code, Cursor, or Claude Code to your personal work briefs over Commando's token-authenticated `/api/v1` API — no direct database access required.

## Request → Done Tools

- `list_my_work` — List your open work briefs (title, requester, due, Done-when progress).
- `get_brief` — Read the full plain-text brief for a work item (the ask, quoted Done-when points, decisions, sources).
- `start_work` — Mark a brief `in_progress`, record the repo/branch, and optionally create/switch to a local git branch.
- `suggest_tests` — Suggest unit tests derived from the brief's Done-when points.
- `check_my_work` — Collect the local `git diff` (and optional test run) and verify each Done-when point with evidence.
- `close_the_loop` — Without `confirm: true`, returns drafts for the PR, Jira transition + comment, and threaded reply. With `confirm: true`, sends the chosen steps.

## Setup

1. In Commando, open **Settings → Connect your editor** (`/settings/editor`) and create a personal access token (`cmd_…`).
2. Copy one of the snippets below (the page generates ready-to-paste snippets with your token).

### VS Code (`.vscode/mcp.json`)
```json
{
  "servers": {
    "commando": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "commando-ai-mcp"],
      "env": {
        "COMMANDO_URL": "https://localhost:3000",
        "COMMANDO_TOKEN": "cmd_..."
      }
    }
  }
}
```

### Cursor (`~/.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "commando": {
      "command": "npx",
      "args": ["-y", "commando-ai-mcp"],
      "env": {
        "COMMANDO_URL": "https://localhost:3000",
        "COMMANDO_TOKEN": "cmd_..."
      }
    }
  }
}
```

### Claude Code
```bash
claude mcp add commando --env COMMANDO_URL=https://localhost:3000 --env COMMANDO_TOKEN=cmd_... -- npx -y commando-ai-mcp
```

## Local Development

```bash
cd mcp-server
npm install
npm run build
```

Point your editor config to `node /abs/path/to/commando-build/mcp-server/dist/index.js`.

## Legacy DB-direct tools

The older Prisma-based project/task/sprint tools remain available only when `COMMANDO_LEGACY_DB=1` is set in the environment.
