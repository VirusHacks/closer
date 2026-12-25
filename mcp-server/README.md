# Closer MCP server

Gives the AI in your editor (Claude Code, VS Code, Cursor) your Closer work briefs. It runs locally over stdio and talks to Closer's token-authenticated `/api/v1/work` API; it never touches the database. Git commands for `start_work` and `check_my_work` run in your local repository.

## Build

```bash
npm install
npm run build          # dist/index.js
```

## Configure

| Variable | Value |
|---|---|
| `COMMANDO_URL` | Your Closer address, for example `https://localhost:3000` |
| `COMMANDO_TOKEN` | A personal token (`cmd_…`) from **Settings → Connect your editor** |

```bash
claude mcp add commando --env COMMANDO_URL=https://localhost:3000 --env COMMANDO_TOKEN=cmd_xxx \
  -- node /absolute/path/to/closer/mcp-server/dist/index.js
```

VS Code and Cursor snippets: [docs/editor-setup.md](../docs/editor-setup.md). The variable and server names still say `commando` and will change with the npm release.

## Tools

| Tool | What it does |
|---|---|
| `list_my_work` | Your open briefs with Done-when progress |
| `get_brief` | The full brief by item id: the ask, quoted Done-when points, decisions, sources |
| `start_work` | Mark in progress, record repo and branch, create the local branch if needed |
| `suggest_tests` | Unit tests suggested from the Done-when points |
| `check_my_work` | Send the local `git diff` (and optional test output) to be checked; ticks need evidence |
| `close_the_loop` | Drafts the PR, Jira update and threaded reply; sends only with `confirm: true` |

## Develop

```bash
npm run dev            # tsx watch
npx vitest run         # git helper tests
```

`dist/` is committed so editors can run the server without a build step; rebuild it after changing `src/`.
